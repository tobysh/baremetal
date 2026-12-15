---
related: process, signal, syscall, memory-leak, file-descriptor
---
A zombie is a process that has finished running but whose parent hasn't yet collected its exit status. Its memory and files are already released; only a small entry in the kernel's process table remains, holding the PID and exit status until the parent asks for them. `ps` shows it with state `Z` and the label `<defunct>`.

## Why zombies exist

When a process exits, the kernel can't throw everything away immediately, because the parent may want to know how its child ended: the exit code, or which signal killed it. So it keeps that information until the parent calls `wait` or `waitpid`. That call *reaps* the child and the zombie disappears.

```c
pid_t pid = fork();
if (pid == 0) _exit(3);               // child exits with status 3

int status;
waitpid(pid, &status, 0);             // reaps the child
if (WIFEXITED(status))
    printf("exit code %d\n", WEXITSTATUS(status));   // 3
```

## When they become a problem

A zombie uses almost no resources, but it does use a PID, and PIDs are limited. A long-running parent that keeps starting children and never waits for them, like a careless server or shell, accumulates zombies until `fork` fails with `EAGAIN`.

## Ways to reap

- **Wait synchronously** with `waitpid(pid, ...)` when the parent needs the result.
- **Reap in a loop** whenever `SIGCHLD` arrives, collecting every finished child without blocking:
  ```c
  while (waitpid(-1, &status, WNOHANG) > 0) { /* record status */ }
  ```
  Signals don't queue, so one `SIGCHLD` may stand for several exited children; the loop collects them all.
- **Opt out:** setting `SIGCHLD` to `SIG_IGN` tells Linux to reap children automatically (you then can't get their status).
- **Double fork:** a daemon forks, the child forks again and exits, and the grandchild is adopted by `init`, which always reaps.

## Orphans are different

An *orphan* is a child whose parent died first. It isn't a zombie: it keeps running and is re-parented to PID 1 (or a designated *subreaper*), which reaps it when it exits. You can't kill a zombie, since it is already dead; you remove it by getting its parent to reap it, or by killing the parent so `init` inherits and reaps it.

## Common mistakes

- **Forgetting background jobs.** A shell that runs `sleep 10 &` must reap it later, not only foreground jobs.
- **Calling `waitpid` once per `SIGCHLD`** instead of looping.
- **Trying `kill -9` on a zombie.** It has nothing left to kill.

## Where you'll meet it

The process and shell lessons, where background jobs must be reaped, and `SIGCHLD` handling in Linux internals.
