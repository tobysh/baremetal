---
related: stack, register, callee-saved, buffer-overflow, context-switch
---
A stack frame is the block of stack memory that belongs to one function call. It holds everything that call needs to keep until it returns: where to return to, registers it promised to preserve, and its local variables. Each new call pushes a frame; each return pops one.

## Anatomy of a frame on x86-64

A conventional frame built with a frame pointer looks like this (addresses decrease downwards):

```
        ┌──────────────────────┐
        │ caller's frame       │
        ├──────────────────────┤
rbp+8   │ return address       │  pushed by call
rbp     │ saved rbp            │  pushed by the prologue
rbp-8   │ local variable 1     │
rbp-16  │ local variable 2     │
        │ ...                  │
rsp     │ (top of the stack)   │
        └──────────────────────┘
```

## Prologue and epilogue

The compiler wraps each function body in a few standard instructions:

```nasm
my_function:
    push rbp          ; save the caller's frame pointer
    mov  rbp, rsp     ; our frame starts here
    sub  rsp, 32      ; room for locals (keep rsp 16-byte aligned)
    ; ... body: locals are at [rbp-8], [rbp-16], ...
    mov  rsp, rbp     ; drop the locals
    pop  rbp          ; restore the caller's frame pointer
    ret               ; pop the return address and jump to it
```

`leave` is shorthand for the two lines before `ret`. With optimisation, compilers often omit `rbp` and address locals relative to `rsp`, which frees one more register.

## Why frames matter

- **Debuggers** walk the chain of saved `rbp` values (or unwind tables) to show a backtrace: which function called which.
- **Recursion** works because each call gets a fresh frame with its own locals.
- **Security**: a local buffer sits a fixed distance below the saved `rbp` and return address. Overflowing it overwrites them, which is how stack smashing hijacks control flow. Compilers insert a *canary* value between the locals and the return address and check it before `ret`.

## Common mistakes

- **Unbalanced pushes and pops.** If the body pushes more than it pops, `ret` jumps to whatever value is on top instead of the return address.
- **Forgetting alignment.** At a `call`, `rsp` must be a multiple of 16. After the `push rbp` in the prologue the frame is aligned again, so reserve locals in multiples of 16.
- **Using locals after `ret`.** The frame's memory is immediately reused by the next call.

## Where you'll meet it

The stack frame and calling convention lessons in assembly, debugging lessons where you read backtraces, stack-smashing bugs in the C security course, and context switching in the OS course, where each task has its own stack of frames.
