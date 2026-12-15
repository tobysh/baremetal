---
related: process, zombie, interrupt, syscall, thread
---
A signal is a small asynchronous notification the operating system delivers to a process: "you divided by zero", "the user pressed Ctrl+C", "your child exited", "please terminate". Each signal is just a number, and the process either handles it with a function, ignores it, or lets the default action happen, which is often termination.

## Common signals

| Signal | Number | Sent when | Default |
|---|---|---|---|
| `SIGINT` | 2 | Ctrl+C in the terminal | terminate |
| `SIGTERM` | 15 | polite request to stop (`kill pid`) | terminate |
| `SIGKILL` | 9 | forced stop (`kill -9`) | terminate, can't be caught |
| `SIGSEGV` | 11 | invalid memory access | terminate, core dump |
| `SIGFPE` | 8 | arithmetic error, such as integer division by zero | terminate, core dump |
| `SIGCHLD` | 17 | a child process stopped or exited | ignore |
| `SIGPIPE` | 13 | write to a pipe with no reader | terminate |
| `SIGSTOP` / `SIGCONT` | 19 / 18 | pause and resume (Ctrl+Z sends `SIGTSTP`) | stop / continue |

## Handling one

```c
#include <signal.h>

static volatile sig_atomic_t stop = 0;
static void on_int(int sig) { (void)sig; stop = 1; }

int main(void) {
    struct sigaction sa = { .sa_handler = on_int };
    sigemptyset(&sa.sa_mask);
    sigaction(SIGINT, &sa, NULL);
    while (!stop) do_work();
    puts("shutting down cleanly");
}
```

The handler only sets a flag; the main loop notices it and cleans up.

## Why handlers must be tiny

A signal can arrive between any two instructions, including in the middle of `malloc` or `printf`. If the handler calls `printf` too, it may re-enter code that's in an inconsistent state and deadlock or corrupt memory. Only *async-signal-safe* functions (such as `write`, `_exit` and setting a `volatile sig_atomic_t`) may be called from a handler. The usual pattern is to set a flag, or write a byte to a pipe that the main loop watches.

## Signals as a user-space interrupt

Signals are the user-space counterpart of hardware interrupts: asynchronous, handled by a registered function, with execution resuming afterwards. `SIGSEGV` and `SIGFPE` are how the kernel passes CPU exceptions (page fault, divide error) back to the process that caused them.

## Common mistakes

- **Calling unsafe functions in a handler** (`printf`, `malloc`).
- **Using `signal()` instead of `sigaction()`.** `signal`'s behaviour varies between systems.
- **Ignoring `EINTR`.** A signal can interrupt a blocking system call, which then fails with `EINTR` and should usually be retried.
- **Trying to catch `SIGKILL`.** It can't be caught or ignored.

## Where you'll meet it

Signal handling in Linux internals, job control and Ctrl+C in the shell course, `SIGCHLD` and zombies, and `os/signal` for graceful shutdown in Go services.
