---
related: register, stack-frame, stack, context-switch, ffi
---
Callee-saved registers are the registers a function must leave exactly as it found them. If the function (the *callee*) wants to use one, it saves the old value first, usually by pushing it on the stack, and restores it before returning. The caller can then rely on those registers keeping their values across the call.

## The split on x86-64 Linux

The System V ABI divides the general-purpose registers into two groups:

| Callee-saved (preserved) | Caller-saved (may be overwritten) |
|---|---|
| `rbx`, `rbp`, `r12`, `r13`, `r14`, `r15`, and `rsp` | `rax`, `rcx`, `rdx`, `rsi`, `rdi`, `r8`–`r11` |

Caller-saved registers, also called *volatile* or *scratch* registers, are free for any function to use. If the caller needs a value in one of them after a call, it must save it itself.

## Why have two groups?

It's a trade-off. Scratch registers are cheap for short leaf functions that don't need to save anything. Preserved registers are cheap for long-lived values in callers, such as a loop counter that survives many calls. Splitting the set gives both kinds of code somewhere convenient to work.

## Doing it right in assembly

```nasm
; long sum_twice(long x) { return f(x) + f(x); }
sum_twice:
    push rbx            ; we need rbx: save the caller's value
    push r12            ; and r12 (two pushes also keep rsp 16-byte aligned)
    mov  rbx, rdi       ; keep x in a register that f must preserve
    call f
    mov  r12, rax       ; first result, safe across the next call
    mov  rdi, rbx
    call f
    add  rax, r12
    pop  r12            ; restore in reverse order
    pop  rbx
    ret
```

## Other conventions

Windows x64 uses a different split: `rsi`, `rdi` and `xmm6`–`xmm15` are also callee-saved there. When assembly is called from C, or Rust calls C through FFI, both sides must agree on the convention, which is what `extern "C"` declares.

## Common mistakes

- **Clobbering `rbx` or `r12`–`r15` without saving them.** The caller's values are silently corrupted, and the crash happens later in the caller.
- **Restoring in the wrong order.** Pops must mirror pushes in reverse.
- **Breaking stack alignment** with an odd number of pushes before a `call`.

## Where you'll meet it

Calling-convention lessons in the assembly courses, the hidden C test harnesses that check your assembly preserves these registers, Rust FFI boundaries, and the OS course, where interrupt handlers and context switches must save everything.
