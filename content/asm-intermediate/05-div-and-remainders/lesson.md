---
title: div, idiv and Remainders
summary: One division instruction gives both quotient and remainder in fixed registers. Learn rdx:rax, cqo, and how signed remainders differ from mathematical ones.
minutes: 40
difficulty: medium
tags: arithmetic, instructions, signed-unsigned
id: asm-intermediate/div-and-remainders
mode: harness
---
Addition, subtraction and even multiplication let you pick your registers. Division doesn't: `div` and `idiv` have their inputs and outputs wired to fixed registers. Once you know why, the rules stop feeling arbitrary.

## Why rdx:rax

Multiplying two 64-bit numbers can produce a 128-bit result, and the one-operand `mul` puts it in two registers: the high half in `rdx`, the low half in `rax`. This pair is written **`rdx:rax`**. Division is the inverse of that operation, so it takes a **128-bit dividend** in `rdx:rax` and divides it by a 64-bit divisor:

```asm
div rsi         # unsigned: (rdx:rax) / rsi
idiv rsi        # signed:   (rdx:rax) / rsi
```

Afterwards:

- the **quotient** is in `rax`,
- the **remainder** is in `rdx`.

So `n / d` and `n % d` come from **one** instruction. A C compiler that sees both `n / d` and `n % d` in the same function emits a single `div` and uses both results.

The same scheme exists at every width, all inherited from the 8086:

| Operand size | Dividend | Quotient | Remainder |
|---|---|---|---|
| 8-bit (`div cl`) | `ax` | `al` | `ah` |
| 16-bit (`div cx`) | `dx:ax` | `ax` | `dx` |
| 32-bit (`div ecx`) | `edx:eax` | `eax` | `edx` |
| 64-bit (`div rcx`) | `rdx:rax` | `rax` | `rdx` |

The divisor is a register or memory operand, **never an immediate**: `div 10` doesn't assemble. Put 10 in a spare register first. After `div` and `idiv` all the arithmetic flags are **undefined**, so test the results with `test` or `cmp` rather than trusting leftover flags.

## The divide error

The CPU raises a **divide error** (exception #DE) in two cases:

1. the divisor is 0,
2. the quotient doesn't fit in the destination (`rax`).

On Linux, #DE arrives as the signal **SIGFPE**, and the shell prints "Floating point exception" even though no floating point is involved. The second case is the surprising one. It happens when the high half `rdx` is too big: if `rdx >= divisor`, then `rdx:rax / divisor` is at least 2^64 and can't fit.

The classic signed example is `LONG_MIN / -1`. The true answer is 2^63, one more than `LONG_MAX`, so `idiv` faults. C calls it undefined behaviour for the same reason.

## Unsigned: zero the high half

For an ordinary 64-bit `n / d` the dividend is just `n`, so the high half must be 0:

```asm
mov rax, rdi            # low half = n
xor edx, edx            # high half = 0
div rsi                 # rax = n / d, rdx = n % d
```

Forgetting `xor edx, edx` is the most common division bug, and its symptoms vary. `rdx` still holds whatever it held before, often the third argument. If that value is at least `d`, you get SIGFPE. If it is smaller, you get a silently wrong answer: dividing 100 by 10 with a leftover `rdx = 3` really divides 3·2^64 + 100 and returns 5534023222112865494.

## Signed: sign-extend with cqo

For `idiv` the 128-bit dividend must have the same *signed* value as the 64-bit `a`. By the rule from [the sign-extension lesson](/learn/asm-intermediate/sign-and-zero-extend), that means `rdx` is all copies of the sign bit of `rax`: zeros if `a >= 0`, all ones if `a < 0`. The instruction `cqo` ("convert quad to oct") does exactly that:

```asm
mov rax, rdi
cqo                     # rdx = (rax < 0) ? -1 : 0
idiv rsi
```

The 32-bit version is `cdq` (fills `edx` from `eax`).

Using `xor edx, edx` before `idiv` turns a negative dividend into a large positive 128-bit number: `-7 / 2` comes out as 9223372036854775804. Using `cqo` before an unsigned `div` is just as wrong: a dividend with its top bit set gets `rdx = -1`, which is larger than any divisor, so you get SIGFPE.

## Truncation, and where remainders get their sign

`idiv` **truncates toward zero**, exactly like C. The remainder always satisfies `a == q*b + r`, so it takes the **sign of the dividend**. Measured:

| `a, b` | `idiv`: q | `idiv`: r | floor: q | floor: r |
|---|---|---|---|---|
| `7, 2` | 3 | 1 | 3 | 1 |
| `-7, 2` | -3 | -1 | **-4** | **1** |
| `7, -2` | -3 | 1 | **-4** | **-1** |
| `-7, -2` | 3 | -1 | 3 | -1 |

**Floor division** rounds toward negative infinity instead. It is what Python's `//` and `%` do, and what you want for things like "which bucket does `x` fall in?", where `-1` should be in bucket `-1`, not `0`. With floor division the remainder takes the **sign of the divisor**.

Look at the bold cells. Truncation and floor differ exactly when:

1. the division isn't exact (`r != 0`), **and**
2. `r` and `b` have opposite signs.

In those cases floor's quotient is one less, and floor's remainder is `r + b`. Check it on `-7, 2`: `r = -1` and `b = 2` have opposite signs, so the quotient becomes -3 - 1 = -4 and the remainder becomes -1 + 2 = 1.

### Testing "opposite signs" in one instruction

Two numbers have opposite signs exactly when their **sign bits differ**, and `xor` sets a bit where its inputs differ. So `xor rdx, rsi` produces a value whose top bit is 1 exactly when `rdx` and `rsi` have opposite signs, and `xor` sets SF from that top bit. `js` ("jump if sign") or `jns` then branches on it. It destroys `rdx`, so do it only when you no longer need the remainder (or on a copy).

### Always non-negative: the mathematician's modulo

For `m > 0`, "`a` modulo `m` in `[0, m)`" is the floor remainder. `idiv` gives a remainder in `(-m, m)` with the sign of `a`, so the only fix needed is for a negative remainder: add `m` once. This is the version you need for array indices that wrap around (a ring buffer with a negative offset, for example).

## A worked example: rounding up

Here is unsigned division rounded **up**, with no risk of overflow. The usual trick `(n + d - 1) / d` overflows when `n` is close to the maximum:

```asm
# uint64_t ceil_div_u(uint64_t n, uint64_t d)
ceil_div_u:
    mov rax, rdi
    xor edx, edx            # unsigned: high half = 0
    div rsi                 # rax = n / d, rdx = n % d
    xor ecx, ecx
    test rdx, rdx           # was there a remainder?
    setnz cl
    add rax, rcx            # if so, one more
    ret
```

`ceil_div_u(10, 5)` is 2, `ceil_div_u(11, 5)` is 3, and `ceil_div_u(~0, 2)` is 2^63 with no overflow along the way.

## Registers that division destroys

`div` writes both `rax` and `rdx`, and `rdx` is the **third argument register**. A function like `divmod(n, d, *rem)` receives the pointer in `rdx`, and the division overwrites it. Copy it to a free register (`r8`, say) before you zero `rdx`.

## Division is slow, so compilers avoid it

A 64-bit `div` takes tens of cycles on many CPUs, compared with 1 cycle for an add. When the divisor is a **constant**, compilers replace the division with a multiplication by a precomputed reciprocal. `gcc -O2` compiles `x / 10` for an unsigned `x` to:

```asm
    movabs rax, -3689348814741910323    # 0xCCCCCCCCCCCCCCCD, about 2^67 / 10
    mul rdi                             # rdx:rax = x * that
    mov rax, rdx
    shr rax, 3                          # (x * M) >> 67
    ret
```

If you see a strange large constant followed by `mul` and a shift, it is usually a division by a constant. A variable divisor, as in `long f(long a, long b) { return a / b; }`, compiles to the `mov` / `cqo` / `idiv` sequence from above.

## Common mistakes

- **No `xor edx, edx` before `div`.** You get SIGFPE or a huge wrong quotient. In this lesson `rdx` holds the `rem` pointer, so expect a crash.
- **`xor` where `cqo` belongs, or the reverse.** The negative test cases (`floor_div(-7, 2) = -4`) or the unsigned one (`values above 2^63 are unsigned`) will fail.
- **Clobbering the pointer.** Storing the remainder through `[rdx]` after `div` writes to an address that *is* the remainder: a segmentation fault.
- **Adjusting the floor quotient when `r == 0`.** `exact negative division` (`-8 / 2`) checks this.
- **Trusting flags after `idiv`.** They are undefined. Test `rdx` explicitly.

## Your task

`divmod_u` is an unsigned division that delivers both results, one through a pointer. `floor_div` is a signed division followed by the two-condition adjustment above. `mod_pos` is the always-non-negative remainder. Before writing each one, decide whether it needs `xor edx, edx` or `cqo`, and which register to rescue from `rdx` first.
