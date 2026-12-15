---
related: kernel, entry-point, port-i-o, linker, compiler
---
Freestanding C is C written to run without an operating system or the standard library underneath it. There's no `printf`, no `malloc`, no files and no `main` called by a C runtime: just the language itself, a handful of headers, and whatever you build. Kernels, bootloaders and firmware are written this way.

## Hosted versus freestanding

The C standard defines two environments:

- **Hosted:** the usual one. A C library is available, programs start at `main`, and an OS provides processes, files and memory.
- **Freestanding:** only a minimal set of headers is guaranteed, the ones that need no run-time support: `<stdint.h>`, `<stddef.h>`, `<stdbool.h>`, `<stdarg.h>`, `<limits.h>`, `<float.h>` and a few more. The entry point and everything else are up to the implementation.

You ask for it with `gcc -ffreestanding -nostdlib`, which also stops the compiler from assuming library functions behave as usual.

## What you have to provide yourself

In the OS course's kernel, things you normally take for granted must be written or supplied:

- **Output:** there's no terminal. You write characters to the serial port with `outb`, or straight into VGA memory at `0xB8000`.
- **Memory:** no `malloc`; you manage physical pages and build your own allocator.
- **`memcpy`, `memset`, `memcmp`:** GCC may emit calls to these even if you never write them (for struct copies or zeroing arrays), so the runtime provides weak versions.
- **Start-up:** a boot stub sets up the stack and page tables, then calls your `kmain`.
- **Error handling:** there is no process to kill. A bad memory access is a CPU exception your kernel must handle.

## Things to avoid

- **Floating point and SIMD:** the kernel must set up and save these registers itself, so kernels usually compile with `-mno-sse -mno-red-zone`.
- **The red zone:** the System V ABI lets functions use 128 bytes below `rsp` without moving it. An interrupt would overwrite it in kernel mode, so kernels disable it.
- **Large stack frames:** kernel stacks are small and there is no guard page by default.

Rust has the same split: `#![no_std]` drops the standard library but keeps `core`.

## Common mistakes

- **Including `<stdio.h>`.** It won't link; there's nothing behind it.
- **Assuming zero-initialised memory.** Only `.bss` is cleared, and only if your boot code clears it.
- **Recursion and big locals** on a small kernel stack.

## Where you'll meet it

Every lesson in the OS courses, the kernel runtime and boot stub you link with, and `no_std` in the Rust bridge course.
