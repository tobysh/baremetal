---
title: The Carry Flag and Multi-Word Arithmetic
summary: add sets the carry flag when the result does not fit; adc feeds it into the next addition. Chain them to add numbers wider than 64 bits.
minutes: 45
difficulty: medium
tags: flags, arithmetic, loops
id: asm-intermediate/carry-and-multiword
mode: harness
---
A register holds 64 bits. Cryptography works with 256-, 2048- and 4096-bit numbers. Arbitrary-precision libraries like GMP (used by Python's `int`) handle numbers of any size, and C compilers offer `unsigned __int128`. All of them are built from one idea you already know from school: **long addition with carries**. This lesson shows the hardware support for it.

## Schoolbook addition, in base 2^64

Adding 487 + 356 by hand, you add the digits column by column from the right, and each column can produce a carry into the next:

```
  carry:  1 1
          4 8 7
        + 3 5 6
        -------
          8 4 3
```

A big number in a computer is the same thing with much bigger "digits". Each digit is a 64-bit word, called a **limb**, so the number is written in base 2^64. A 128-bit number is two limbs, a 256-bit number four. Adding two limbs can produce a carry of at most 1, exactly as adding two decimal digits can.

Limbs are stored **least significant first**: `a[0]` is the low 64 bits, `a[1]` the next 64. This matches the little-endian layout of the bytes inside each word, and it is how `unsigned __int128` lies in memory on x86-64: the low 8 bytes at the lower address.

## The carry flag and adc

When `add` produces a result that doesn't fit in 64 bits, the 65th bit isn't lost: it lands in the **carry flag, CF**. You used CF for unsigned comparisons; here it acts as the carry digit of the column.

`adc dst, src` ("add with carry") computes `dst + src + CF` and sets CF again from *that* addition. So a 128-bit add is:

```asm
add rax, rcx        # low limbs:  CF = carry out of the low half
adc rdx, rbx        # high limbs: plus that carry, CF = carry out of 128 bits
```

Subtraction has the mirror pair: `sub` sets CF when it **borrows** (the unsigned result went below zero), and `sbb dst, src` ("subtract with borrow") computes `dst - src - CF`. Here is a 128-bit subtraction with the limbs in memory:

```asm
# void sub128(const uint64_t *a, const uint64_t *b, uint64_t *out)
sub128:
    mov rax, [rdi]
    sub rax, [rsi]          # low limbs, CF = borrow
    mov rcx, [rdi + 8]      # mov leaves CF alone
    sbb rcx, [rsi + 8]      # high limbs minus the borrow
    mov [rdx], rax
    mov [rdx + 8], rcx
    ret
```

With `a = 2^64` (limbs `{0, 1}`) and `b = 1` (`{1, 0}`) the result is `{0xFFFFFFFFFFFFFFFF, 0}`: the low limb borrowed from the high one, just like 100 - 1 = 99 in decimal.

Notice that **both inputs are loaded before anything is stored**. If `out` is the same pointer as `a` or `b`, storing early could overwrite an input you still need. With exactly equal pointers this particular order happens not to matter, because each limb is read before it is written. Loading first is still the habit that keeps you safe.

## Which instructions touch CF

Between the first `add` and the last `adc`, CF carries information. Anything that writes CF in between destroys it. This table is worth memorising:

| Instruction | Effect on CF |
|---|---|
| `mov`, `lea`, `movzx`, `jcc`, `setcc`, `cmovcc`, `push`, `pop` | unchanged |
| `inc`, `dec` | **unchanged** (they set ZF, SF, OF, PF and AF, but not CF) |
| `add`, `sub`, `adc`, `sbb`, `cmp` | carry or borrow out |
| `neg` | 1 unless the operand was 0 |
| `and`, `or`, `xor`, `test` | cleared to 0 |
| shifts | the last bit shifted out |
| `clc` / `stc` / `cmc` | clear / set / flip |

`inc` and `dec` leaving CF alone is deliberate, and it is what makes multi-limb loops possible: the loop needs to count, and these are the counting instructions that don't destroy the carry. (The old `loop` instruction doesn't touch any flags either, but it is slow on most modern CPUs.)

## A loop that keeps CF alive

A loop that chains carries across `n` limbs can't use the usual `cmp rcx, rsi` / `jb` test, or `add r8, 1`. Both overwrite CF. Instead:

- advance the index with `lea r8, [r8 + 1]` (no flags),
- count down with `dec rcx` (no CF), and
- branch on `jnz`, which reads only ZF, set by `dec`.

Here is that loop for **subtraction** across `n >= 1` limbs, returning the final borrow:

```asm
# unsigned sub_n(const uint64_t *a, const uint64_t *b, uint64_t *out, size_t n)
# (assumes n >= 1)
sub_n:
    xor r8d, r8d            # index = 0, and xor clears CF: no borrow yet
.Lloop:
    mov rax, [rdi + r8*8]
    sbb rax, [rsi + r8*8]   # a[i] - b[i] - borrow
    mov [rdx + r8*8], rax
    lea r8, [r8 + 1]        # flags untouched
    dec rcx                 # CF untouched; ZF = (rcx == 0)
    jnz .Lloop
    mov eax, 0              # mov, not xor: xor would clear CF
    adc eax, 0              # eax = 0 + 0 + CF
    ret
```

### Tracing the borrow

`a = {0, 0, 5}` minus `b = {1, 0, 0}`, which is (5·2^128) - 1:

| Pass | `a[i]` | `b[i]` | CF in | `out[i]` | CF out |
|---|---|---|---|---|---|
| 0 | 0 | 1 | 0 | `0xFFFF...FFFF` | 1 |
| 1 | 0 | 0 | 1 | `0xFFFF...FFFF` | 1 |
| 2 | 5 | 0 | 1 | 4 | 0 |

The result is `{~0, ~0, 4}` and the final borrow is 0. This was run on real hardware, along with `{0, 0} - {0, 1}`, which returns a borrow of 1.

### What `n = 0` would do

The loop above runs its body *before* testing the count. With `n = 0`, `dec rcx` makes `rcx` equal to `0xFFFF...FFFF` and the loop runs until it walks off the end of memory and crashes. Any version that allows `n = 0` must check for it first. `test rcx, rcx` / `jz` is fine there, because CF is about to be cleared anyway (and `test` itself clears it).

### Turning CF into a number

Three common ways to get a final carry into `eax` as 0 or 1:

| Code | How it works |
|---|---|
| `setc al` / `movzx eax, al` | the direct way |
| `mov eax, 0` / `adc eax, 0` | 0 + 0 + CF. It must be `mov`: `xor eax, eax` would clear CF first. |
| `sbb eax, eax` / `neg eax` | `eax - eax - CF` is 0 or -1, and `neg` makes that 0 or 1 |

## The other half of a multiplication

`mul src` (one operand, unsigned) multiplies `rax` by `src` and writes the full **128-bit product** to `rdx:rax`. The low half is what C's `a * b` gives. The high half, the part C throws away, is in `rdx`. In C you can only reach it through a 128-bit type, and `gcc -O2` compiles

```c
uint64_t hi(uint64_t a, uint64_t b) { return (unsigned __int128)a * b >> 64; }
```

to exactly `mov rax, rdi` / `mul rsi` / `mov rax, rdx` / `ret`. The high half is used in hashing, in division by constants (the `0xCCCC...CD` trick from the division lesson), and in multi-limb multiplication. `mul` takes a register or memory operand, never an immediate, and it always overwrites `rdx`, so any pointer that arrived in `rdx` must be moved out first. Its signed sibling is the one-operand `imul src`.

## Common mistakes

- **Breaking the carry chain.** An `add r8, 1`, `inc` on the wrong register, `cmp` or `test` inside the loop. The test `add_n random lengths` reports "is CF preserved inside the loop?".
- **Starting with a stale CF.** The first `adc` adds whatever CF was left by the previous instruction. Clear it with `clc` (or make sure the last flag-writing instruction was a `xor`/`test`).
- **`xor eax, eax` after the loop.** It clears CF before you read it.
- **No `n = 0` check** in a bottom-tested loop: a crash, or the test `n = 0 returns 0 and writes nothing` fails.
- **Storing a limb before loading the inputs**, when `out` may alias `a` or `b`.

## Your task

`add128` is the two-limb version of `sub128` above with addition. `mulhi` is one multiplication, keeping the half C throws away. `add_n` is the `n`-limb loop with `adc`, handling `n = 0` and returning the final carry. The tests check carries rippling through every limb and outputs that alias inputs.
