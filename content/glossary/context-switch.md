---
related: scheduler, register, stack-frame, interrupt, thread
---
A context switch is the act of saving the CPU state of one running task and loading the saved state of another, so the second task continues exactly where it left off. It's how a single CPU core appears to run many programs and threads at once.

## What the "context" is

Everything the task needs to resume as if nothing happened:

- the general-purpose registers, including `rsp` (its stack) and `rip` (where it was executing)
- `rflags`
- floating point and SIMD registers (`xmm`, `ymm`), which are large and often saved lazily
- for a different *process*, its address space: the page table base in `cr3`
- the kernel stack pointer for that task (`rsp0` in the TSS)

## The core trick

In a kernel, every task has its own kernel stack. Switching tasks is then mostly switching stacks. A minimal switch saves the callee-saved registers on the current stack, stores `rsp` in the old task's structure, loads the new task's `rsp`, and pops its registers:

```nasm
; void switch_to(uint64_t *old_rsp, uint64_t new_rsp)
switch_to:
    push rbp
    push rbx
    push r12
    push r13
    push r14
    push r15
    mov  [rdi], rsp      ; save where the old task's stack is
    mov  rsp, rsi        ; switch to the new task's stack
    pop  r15
    pop  r14
    pop  r13
    pop  r12
    pop  rbx
    pop  rbp
    ret                  ; returns into the new task
```

Only callee-saved registers need saving here, because `switch_to` is called like an ordinary function and the caller already assumes the others may change. The `ret` pops the return address from the *new* stack, so execution continues wherever that task last called `switch_to`. A brand-new task is started by building a stack that looks as if it had called `switch_to`, with its entry function as the return address.

## Voluntary and preemptive

- **Cooperative (voluntary):** a task calls `yield()` or blocks on I/O, and the scheduler switches.
- **Preemptive:** the timer interrupt fires, the handler decides the task's time slice is over, and it switches, even if the task never cooperates.

## The cost

A switch itself takes from hundreds of nanoseconds to a few microseconds, but the hidden cost is larger: the new task finds the caches and TLB full of the old task's data. That's why switching between threads of one process (same address space) is cheaper than between processes.

## Common mistakes

- **Not saving every register the interrupted code expected to keep.**
- **Forgetting to update `rsp0`** for the new task's kernel stack.
- **Switching with interrupts enabled** in the middle of updating the run queue.

## Where you'll meet it

The context switch and scheduler lessons in the OS course, threads in the C concurrency course, and goroutine scheduling in Go.
