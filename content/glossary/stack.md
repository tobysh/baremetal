---
related: stack-frame, heap, register, buffer-overflow, recursion
---
The stack is the region of memory where a program keeps function calls and their local variables. Each time a function is called, space is reserved at the top of the stack; when the function returns, that space is released again. Because the most recent call is always the first to finish, last-in first-out works perfectly, and allocation costs almost nothing.

## How it grows

On x86-64 the stack grows **downwards**, towards lower addresses. The `rsp` register (stack pointer) always holds the address of the top item:

- `push rax` subtracts 8 from `rsp` and stores `rax` there.
- `pop rax` loads from `[rsp]` and adds 8.
- `call f` pushes the return address and jumps; `ret` pops it and jumps back.

Reserving space for locals is just `sub rsp, 32`; freeing it is `add rsp, 32`. Nothing is cleared, which is why uninitialised local variables contain leftovers.

## What lives there

For each active call, the stack holds a *stack frame*: the return address, saved registers, local variables and sometimes arguments. Here's a call chain `main → parse → read_byte` at its deepest point:

```
higher addresses
 ┌─────────────────────┐
 │ main's frame        │
 ├─────────────────────┤
 │ parse's frame       │
 ├─────────────────────┤
 │ read_byte's frame   │ ← rsp
 └─────────────────────┘
lower addresses
```

## Limits

The stack is small: 8 MiB by default for a Linux process's main thread, often less for other threads. Deep recursion or a large local array (`char buf[10000000];`) exhausts it, and the program crashes with a stack overflow (a segmentation fault when it hits the guard page below the stack).

## The stack and security

The return address sits right next to local buffers. If a function writes past the end of a local array, it can overwrite that return address and redirect execution when the function returns. This is the classic stack buffer overflow, and the reason for defences such as stack canaries, non-executable stacks and ASLR.

## Common mistakes

- **Returning a pointer to a local.** The memory is reused by the next call. Return a value, or allocate on the heap.
- **Big arrays as locals.** Anything over a few hundred kilobytes belongs on the heap.
- **Misaligning `rsp` in assembly.** The System V ABI requires `rsp` to be 16-byte aligned at each `call`; breaking it crashes functions that use SSE instructions.

## Where you'll meet it

The memory concepts lesson, stack frames and calling conventions in the assembly courses, recursion lessons, stack overflows in the C security course, and the OS course, where you set up the kernel's stack and switch stacks between tasks.
