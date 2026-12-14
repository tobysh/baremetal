---
title: Detecting Overflow
summary: The overflow flag marks signed wraparound, the carry flag unsigned wraparound. Use jo, jc and mul to write arithmetic that refuses to wrap.
minutes: 40
difficulty: medium
tags: flags, arithmetic, signed-unsigned
id: asm-intermediate/overflow-detection
mode: harness
---
Integer overflow is behind a long list of real security bugs: a size calculation wraps around to a small number, a buffer that small gets allocated, and the copy that follows writes far past its end. C makes it hard to catch, because signed overflow is undefined behaviour and unsigned overflow silently wraps. The CPU, on the other hand, reports both kinds after every addition, and checking costs a single jump.

## One adder, two interpretations

The CPU has one adder. It doesn't know whether the bits it adds are meant as signed or unsigned, and it doesn't need to: two's complement makes the result bits identical either way. What differs is **whether the result is correct** in each interpretation, so the CPU reports both:

- **CF**, the carry flag: the **unsigned** result didn't fit. For `add`, there was a carry out of the top bit. For `sub`/`cmp`, there was a borrow (the unsigned subtrahend was larger).
- **OF**, the overflow flag: the **signed** result didn't fit. The true result was above the maximum or below the minimum.

Here are 8-bit additions, measured on real hardware:

| `al + bl` | Bits | Unsigned view | Signed view | CF | OF |
|---|---|---|---|---|---|
| 127 + 1 | `0x7F + 0x01 = 0x80` | 128, fits | 127 + 1 = -128? wrong | 0 | 1 |
| 255 + 1 | `0xFF + 0x01 = 0x00` | 256 wraps to 0 | -1 + 1 = 0, fine | 1 | 0 |
| 128 + 128 | `0x80 + 0x80 = 0x00` | 256 wraps to 0 | -128 + -128 = 0? wrong | 1 | 1 |
| 127 + 128 | `0x7F + 0x80 = 0xFF` | 255, fits | 127 + -128 = -1, fine | 0 | 0 |
| 100 + 100 | `0x64 + 0x64 = 0xC8` | 200, fits | 200 > 127, wrong | 0 | 1 |

### How the CPU decides OF

Signed addition can overflow only when **both operands have the same sign**. A positive and a negative number always produce something between them, which always fits. And when it does overflow, the result comes out with the **wrong sign**: two positives giving a negative, or two negatives giving a positive (or zero). So for `add`:

> OF = 1 exactly when both operands have the same sign and the result has the other sign.

The hardware computes this as "the carry into the top bit differs from the carry out of it", which is the same condition. For `sub a, b` the rule flips: overflow is possible only when `a` and `b` have **different** signs, and it shows as a result whose sign differs from `a`.

At 64 bits nothing changes except the size: `LONG_MAX + 1` sets OF and not CF, `0xFFFF...FFFF + 1` sets CF and not OF.

## Checking an addition

`jo` / `jno` jump on OF, `jc` / `jnc` (also spelled `jb` / `jae`) on CF. Choose by the type:

| C type | Flag to check |
|---|---|
| `long`, `int` (signed) | OF: `jo` |
| `unsigned long`, `size_t`, pointers | CF: `jc` |

Here is a signed **subtraction** that refuses to wrap:

```asm
# int sub_checked(long a, long b, long *out)
sub_checked:
    mov rax, rdi
    sub rax, rsi            # OF = 1 if a - b does not fit in a long
    jo .Lfail
    mov [rdx], rax          # store only after the check
    mov eax, 1
    ret
.Lfail:
    xor eax, eax            # *out is left untouched
    ret
```

Measured results: `sub_checked(5, 7)` stores -2. `sub_checked(LONG_MIN, 1)` and `sub_checked(0, LONG_MIN)` both fail (the true answers are one below the minimum and one above the maximum). `sub_checked(-1, LONG_MIN)` succeeds with `LONG_MAX`. The last two show why you can't negate `b` and reuse an add check: `-LONG_MIN` doesn't exist.

GCC exposes the same check to C as `__builtin_add_overflow`, and `gcc -O2` compiles a checked add almost exactly like the hand-written version:

```asm
    add rdi, rsi
    jo .L24
    mov qword ptr [rdx], rdi
    mov eax, 1
    ret
.L24:
    xor eax, eax
    ret
```

## Multiplication: mul and imul set the flags differently

The one-operand `mul src` computes the full unsigned 128-bit product of `rax` and `src` into `rdx:rax`. It sets **CF and OF together**, to 1 if the high half `rdx` is non-zero and to 0 otherwise. That is exactly "the unsigned product doesn't fit in 64 bits", so either `jc` or `jo` works after it. (ZF and SF are undefined after `mul`, so don't test those.)

The signed `imul` comes in several forms. `imul rax, rsi` and `imul rax, rsi, 10` keep only the low 64 bits, and they set CF and OF when the **signed** product didn't fit. The same inputs can give different answers:

| Inputs | `mul`: CF/OF | `imul`: CF/OF | Why |
|---|---|---|---|
| 2^62 × 2 | 0 | 1 | 2^63 fits unsigned, but is above `LONG_MAX` |
| 2^32 × 2^32 | 1 | 1 | 2^64 fits neither |
| `0xFFFF...` × `0xFFFF...` | 1 | 0 | unsigned it's huge; signed it is (-1) × (-1) = 1 |

So use `mul` to check an unsigned product and `imul` for a signed one. Remember that `mul` takes no immediate and overwrites `rdx`, so rescue anything that arrived in `rdx`.

## Checking every step of a loop

For a product of many factors, like `n!`, you must check **after every multiplication**, not once at the end. After a wraparound the low 64 bits are just leftover bits. They don't record that something went wrong, and later multiplications can turn them into a perfectly ordinary-looking number. Real values:

| | High half (`rdx`) | Low half (`rax`) |
|---|---|---|
| 20! | 0 | 2432902008176640000 |
| 21! = 20! × 21 | 2 | 14197454024290336768 |

20! is the largest factorial that fits in 64 bits. Multiplying it by 21 sets CF and OF (because `rdx = 2`). The low half on its own, 14197454024290336768, looks like a plausible number but is wrong. As soon as one step overflows, stop and fail.

## Two calling-convention details

- **Unsigned 32-bit arguments.** `n` in `fact_checked(unsigned n, ...)` arrives in `edi`. The ABI doesn't promise anything about the upper 32 bits of `rdi`, so read `edi`. `mov ecx, edi` copies it and zero-extends it into `rcx` in one go.
- **Writing only on success.** The contract says `*out` is untouched on failure. The test sets `*out` to a marker such as 777 and checks that it's still there. So the store has to come *after* the last check, on the success path only.

## Common mistakes

- **The wrong flag.** `jc` after a signed `add` misses `LONG_MAX + 1` (CF = 0). `jo` after an unsigned operation misses `0xFFFF... + 1`. The tests `positive overflow detected` and `negative overflow detected` check both directions.
- **Storing first, checking after.** The marker test reports `*out` with a changed value.
- **`imul` for an unsigned check.** 2^62 × 2 is reported as an overflow, and `0xFFFF... × 0xFFFF...` is not.
- **Losing the pointer to `mul`.** `mul` writes `rdx`. Storing through `[rdx]` afterwards writes to the high half of the product used as an address, which crashes.
- **A factorial that tests only at the end**, or that starts its product at 0. `0! = 1! = 1` are both tested.

## Your task

`add_checked` is the signed addition version of `sub_checked`. `mul_checked_u` is a single `mul` with the right check and a rescued pointer. `fact_checked` multiplies `2, 3, ..., n` into an accumulator that starts at 1, checking every step, and writes `*out` only if the whole product fits.
