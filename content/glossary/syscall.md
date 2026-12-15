---
related: kernel, ring-3, file-descriptor, process, interrupt
---
A system call, or syscall, is how a program asks the operating system kernel to do something it isn't allowed to do itself: open a file, read from the network, create a process, allocate memory, or exit. It is the one controlled doorway between user mode and kernel mode.

## Why programs need them

User programs run in ring 3, where they can't touch hardware, other processes' memory or kernel data. Anything involving the outside world must go through the kernel, which checks that the request is allowed and carries it out. Even `printf` ends in a system call: the C library formats your text, then calls `write(1, buf, len)`.

## How one works on x86-64 Linux

1. Put the system call number in `rax` and up to six arguments in `rdi`, `rsi`, `rdx`, `r10`, `r8` and `r9`.
2. Execute `syscall`. The CPU switches to ring 0 and jumps to the kernel's entry point.
3. The kernel saves registers, looks up the number in its system call table, checks the arguments and does the work.
4. It returns with `sysret`. The result is in `rax`; a value between −4095 and −1 is a negated error code.

```nasm
; write(1, msg, 14); exit(0)
mov rax, 1          ; SYS_write
mov rdi, 1          ; fd 1 = stdout
lea rsi, [rel msg]
mov rdx, 14
syscall
mov rax, 60         ; SYS_exit
xor edi, edi
syscall
msg: db "Hello, kernel!", 10
```

Note `r10` instead of `rcx` for the fourth argument: `syscall` overwrites `rcx` (and `r11`) with the return address and flags.

## Wrappers

You rarely write `syscall` yourself. The C library provides a function for each (`read`, `write`, `open`, `fork`), turning a negative return into −1 and setting `errno`:

```c
ssize_t n = write(fd, buf, len);
if (n < 0) perror("write");
```

Go's `syscall` and `golang.org/x/sys/unix` packages and Rust's `libc` crate expose the same calls.

## Watching them

`strace ./prog` prints every system call a program makes, with arguments and results. It's one of the best tools for understanding what a program actually does, and a staple of malware analysis.

## The cost

A system call is much more expensive than a function call: the switch to kernel mode and back, plus mitigations for CPU vulnerabilities, cost hundreds of nanoseconds. That's why I/O is buffered: many small writes are combined into one system call.

## Common mistakes

- **Ignoring return values.** Every system call can fail; `read` and `write` can also do less than asked.
- **Checking `errno` without a failure.** It's only meaningful after a call returned an error.
- **Assuming numbers are portable.** They differ between architectures and operating systems.

## Where you'll meet it

The Linux internals course, raw system calls in the assembly courses, the shell lessons (`fork`, `execve`, `pipe`), and the OS course, where you implement system calls from user mode yourself.
