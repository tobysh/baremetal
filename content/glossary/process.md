---
related: thread, virtual-memory, file-descriptor, signal, zombie
---
A process is a running instance of a program: the program's code, plus everything the operating system tracks to run it. That includes its own address space, open files, current directory, user identity, environment and one or more threads of execution. Run the same program twice and you get two independent processes.

## What a process owns

- **An address space:** its own virtual memory, holding code, data, heap, stack and mapped libraries.
- **A process ID (PID)** and a **parent PID**.
- **A file descriptor table:** stdin, stdout, stderr and every file, pipe and socket it has open.
- **Credentials:** the user and group it runs as, which decide what it may access.
- **Threads:** at least one, each with its own registers and stack.
- **Other state:** current directory, environment variables, signal handlers, resource limits.

`ps aux` lists processes; `/proc/<pid>/` exposes each one's details on Linux.

## Creating processes on Unix

Unix splits creation into two steps:

```c
pid_t pid = fork();            // duplicate this process
if (pid == 0) {
    // child: replace our program with another one
    execlp("ls", "ls", "-l", (char *)NULL);
    _exit(127);                // only reached if exec failed
}
int status;
waitpid(pid, &status, 0);      // parent waits for the child to finish
```

`fork` creates a near-identical copy (sharing pages copy-on-write until either writes). `exec` replaces the copy's program with a new one while keeping its PID and open files. The gap between them is where a shell sets up redirection and pipes. `waitpid` collects the child's exit status.

## Processes versus threads

Processes are isolated from each other: separate memory, and communication only through pipes, sockets, files, signals or shared memory set up on purpose. Threads inside one process share memory, which makes communication easy and mistakes easy too.

## Lifecycle

A process is created, runs (switching between running, ready and blocked as the scheduler decides), exits with a status code, and briefly remains as a *zombie* until its parent collects that status. If the parent dies first, the child is *re-parented* to `init` (PID 1), which collects it.

## Common mistakes

- **Not checking `fork`'s three outcomes:** −1 (failure), 0 (child), positive (parent with the child's PID).
- **Using `exit` instead of `_exit` in a failed child**, which flushes the parent's copied stdio buffers twice.
- **Never calling `wait`**, leaving zombies behind.

## Where you'll meet it

The process lessons in the C shell and Linux internals courses, `fork` and `exec` when building a shell, process-related techniques in malware analysis, and task structures in the OS course.
