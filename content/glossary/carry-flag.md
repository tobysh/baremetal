---
related: register, integer-overflow, two-s-complement, unsigned, flags
---
The carry flag (CF) is a bit in the CPU's flags register that is set when an unsigned arithmetic result doesn't fit: an addition carried out of the top bit, or a subtraction needed to borrow. It's how assembly code detects unsigned overflow, and how the CPU compares unsigned numbers.

## When it is set

```nasm
mov al, 200
add al, 100      ; 300 doesn't fit in 8 bits: al = 44, CF = 1
mov al, 5
sub al, 10       ; needs a borrow: al = 251, CF = 1
mov al, 10
sub al, 5        ; no borrow: al = 5, CF = 0
```

## Carry versus overflow

The CPU sets two different flags after every add and subtract, because it doesn't know whether you meant the numbers as signed or unsigned:

| Flag | Meaning | Detects |
|---|---|---|
| CF (carry) | result wrong if the operands were **unsigned** | unsigned overflow |
| OF (overflow) | result wrong if the operands were **signed** | signed overflow |

Adding `0x7F + 1` in 8 bits gives `0x80`: CF = 0 (127 + 1 = 128 fits unsigned), OF = 1 (127 + 1 doesn't fit in a signed byte, which tops out at 127).

## Using it

**Branching on overflow:**

```nasm
add rax, rbx
jc  overflowed      ; jump if carry: unsigned overflow
```

**Unsigned comparisons** use the carry flag too. `cmp a, b` computes `a - b` and sets flags: `jb` (jump if below) is `jc`, `jae` is `jnc`. Signed comparisons use `jl`/`jg`, which read the sign and overflow flags instead. Choosing `jl` for unsigned values is a classic bug.

**Multi-word arithmetic:** `adc` (add with carry) adds the carry from the previous step, which is how you add 128-bit numbers with 64-bit registers:

```nasm
add rax, rcx   ; low halves
adc rdx, rbx   ; high halves plus the carry
```

## In higher-level languages

C has no direct access, but compilers turn `__builtin_add_overflow` into an add followed by a check of CF or OF. Rust's `overflowing_add` returns the carry as a `bool`.

## Common mistakes

- **Checking CF for signed values.** Use OF (`jo`).
- **Instructions that leave CF alone.** `inc` and `dec` don't change the carry flag; `add rax, 1` does.
- **Reading flags too late.** Almost every arithmetic instruction overwrites them; test immediately.

## Where you'll meet it

Overflow detection in intermediate assembly, conditional jumps and comparisons throughout the assembly courses, and multi-precision arithmetic exercises.
