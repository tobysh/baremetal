---
related: callee-saved, stack, carry-flag, simd, context-switch
---
A register is a tiny, extremely fast storage slot built into the CPU itself. Arithmetic, comparisons and memory addresses all pass through registers: an x86-64 CPU can't add two numbers in memory directly; it loads at least one into a register, operates on it there, and stores the result back.

## The general-purpose registers

x86-64 has sixteen 64-bit general-purpose registers. Each can also be used at smaller widths:

| 64-bit | 32-bit | 16-bit | 8-bit | Conventional use (System V ABI) |
|---|---|---|---|---|
| `rax` | `eax` | `ax` | `al` | return value |
| `rdi` | `edi` | `di` | `dil` | 1st argument |
| `rsi` | `esi` | `si` | `sil` | 2nd argument |
| `rdx` | `edx` | `dx` | `dl` | 3rd argument |
| `rcx` | `ecx` | `cx` | `cl` | 4th argument |
| `r8`, `r9` | `r8d`, `r9d` | | | 5th and 6th arguments |
| `rbx`, `rbp`, `r12`–`r15` | | | | callee-saved |
| `rsp` | | | | stack pointer |

Writing a 32-bit register (`mov eax, 1`) zeroes the upper 32 bits of the 64-bit register. Writing an 8- or 16-bit register leaves the rest unchanged.

## Special registers

- `rip`: the instruction pointer, the address of the next instruction. You change it with jumps, calls and returns, not with `mov`.
- `rflags`: status flags such as zero, carry, sign and overflow, set by arithmetic and read by conditional jumps.
- `xmm0`–`xmm15` (and wider `ymm`/`zmm`): vector registers for floating point and SIMD.
- In kernel mode: control registers such as `cr0` and `cr3` (the page table base), and segment and descriptor-table registers.

## Why it matters

Registers are many times faster than memory, and there are very few of them, so compilers work hard to keep hot values in registers (*register allocation*). In assembly you make those choices yourself.

```nasm
; long add3(long a, long b, long c) { return a + b + c; }
add3:
    lea rax, [rdi + rsi]   ; rax = a + b
    add rax, rdx           ; rax += c
    ret                    ; result is in rax
```

## Common mistakes

- **Expecting registers to survive a call.** Only callee-saved registers do; `rax`, `rcx`, `rdx`, `rsi`, `rdi` and `r8`–`r11` may be overwritten.
- **Forgetting the upper-bits rule.** `mov al, 5` leaves the rest of `rax` as it was.
- **Using `rsp` as scratch.** It is the stack pointer; corrupting it breaks every push, call and return.

## Where you'll meet it

Every assembly course, from the first `mov` onwards, calling conventions in assembly and FFI, and the OS course, where you save and restore every register during interrupts and context switches.
