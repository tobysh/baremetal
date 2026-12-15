---
title: Registers and Instructions
summary: Meet the sixteen x86-64 registers, their smaller views, how instructions and operands read in Intel syntax, and where a function finds its arguments.
minutes: 12
difficulty: easy
tags: registers, instructions, calling-convention
id: asm-first-steps/registers-and-instructions
kind: theory
---
Assembly is machine code written as text, one instruction per line. Before writing any, you need three ideas: where values live (registers), how instructions name them (operands), and how a function receives its inputs (the calling convention). The next lesson puts all three to work.

## Registers

A **register** is a 64-bit storage slot inside the CPU, far faster than memory. x86-64 has sixteen general-purpose ones: `rax`, `rbx`, `rcx`, `rdx`, `rsi`, `rdi`, `rbp`, `rsp`, and `r8` to `r15`.

Each can be used at several sizes, by name:

| 64-bit | 32-bit | 16-bit | 8-bit (low) |
|---|---|---|---|
| `rax` | `eax` | `ax` | `al` |
| `rsi` | `esi` | `si` | `sil` |
| `r10` | `r10d` | `r10w` | `r10b` |

These are views of one register, not separate ones. `eax` is the low 32 bits of `rax`.

There is an asymmetry worth memorising. Writing a **32-bit** register **zero-extends**: the upper 32 bits become 0. Writing a 16-bit or 8-bit register leaves the other bits unchanged.

```
rax = 0xFFFFFFFFFFFFFFFF
mov eax, 5     ->  rax = 0x0000000000000005
```
but with `mov ax, 5` on the same starting value, `rax` would be `0xFFFFFFFFFFFF0005`. An 8-bit add wraps inside the low 8 bits; the carry goes to the carry flag, not into the next byte.

<!-- check -->

## Instructions and operands

An instruction is a name plus **operands**. In Intel syntax the **destination comes first**:

```asm
mov rax, 5        # rax = 5
add rax, rbx      # rax = rax + rbx
sub rax, 1        # rax = rax - 1
```

Operands can be a register, an **immediate** (a constant written in the instruction), or memory. A memory operand is written in square brackets and means "the value at this address":

```asm
mov rax, [rdi]        # load 8 bytes from the address held in rdi
mov [rdi + 8], rax    # store rax 8 bytes further on
```

Without brackets, `rdi` is the register's value. With them, it is a *pointer* to follow. This is the same difference as `p` and `*p` in C. Instructions can use at most one memory operand, so you cannot copy memory to memory in one `mov`.

<!-- check -->

## Flags

Besides registers, the CPU has a **flags** register. Arithmetic instructions update single-bit flags as a side effect, for example the **zero flag** (`ZF`, set when the result was 0) and the **carry flag** (`CF`, set when an unsigned result did not fit). A `cmp a, b` does a subtraction purely to set flags and throws the result away. Later instructions, such as conditional jumps, read the flags to make decisions. That is how every `if` and loop becomes machine code.

<!-- check -->

## Calling convention

When C calls a function, the caller and callee must agree where the arguments go. On x86-64 Linux the **System V calling convention** says that integer and pointer arguments go, in order, in `rdi`, `rsi`, `rdx`, `rcx`, `r8` and `r9`, and the return value comes back in `rax`.

So for `long add(long a, long b)`, the function finds `a` in `rdi` and `b` in `rsi`, and leaves the answer in `rax`:

```asm
add:
    mov rax, rdi
    add rax, rsi
    ret
```

<!-- check -->

## Summary

- Sixteen 64-bit general-purpose registers, each with 32, 16 and 8-bit names (`rax`, `eax`, `ax`, `al`).
- Writing a 32-bit register zeroes the upper half. Writing 16 or 8 bits leaves the rest alone.
- Intel syntax: destination first. Brackets mean "the memory at this address".
- Arithmetic sets flags, and later instructions use them to decide.
- Arguments: `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9`. Result: `rax`.
