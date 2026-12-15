---
related: executable, elf, section, process, kernel
---
The entry point is the address where a program starts running. The executable's header records it, and after loading the file the operating system (or, in the OS course, the bootloader) jumps there. It is *not* `main`: a lot happens before your `main` function is called.

## From entry point to `main`

In a C program on Linux the entry point is usually `_start`, provided by the C runtime (`crt1.o`):

1. The kernel loads the executable, builds the stack with `argc`, `argv`, the environment and the auxiliary vector, and jumps to the entry point.
2. `_start` aligns the stack and calls `__libc_start_main`.
3. The C library initialises itself: stdio, thread-local storage, and constructors (`__attribute__((constructor))`).
4. It calls `main(argc, argv, envp)`.
5. When `main` returns, it calls `exit` with the return value, which runs `atexit` handlers and flushes stdio.

`readelf -h prog | grep Entry` shows the entry address; it matches the address of `_start` in `nm prog`.

## Writing your own

In assembly without the C library, you provide `_start` yourself and must end the process with a system call, because there is nothing to return to:

```nasm
global _start
section .text
_start:
    mov edi, 42        ; exit status
    mov eax, 60        ; exit syscall
    syscall
```

In the OS course, the boot stub is the entry point. It switches the CPU into 64-bit mode, sets up a stack and page tables, and only then calls `kmain`.

## Why analysts check it

In a normal executable the entry point lies inside the code section. If it points into an unusual section, the last section, or a region with very high entropy, the file is probably packed: a small unpacking stub runs first, restores the real code in memory and then jumps to the *original* entry point (OEP). Finding the OEP is a key step in unpacking.

## Common mistakes

- **Returning from `_start`.** There is no return address; the program crashes. End with the `exit` system call.
- **Using libc without its startup code.** If you write your own `_start`, `printf` and friends may not be initialised.
- **Assuming the stack is aligned at entry.** Align `rsp` before calling C functions.

## Where you'll meet it

The program files concepts lesson, `_start` in the assembly courses, the boot stub and `kmain` in the OS course, and entry-point checks in malware analysis.
