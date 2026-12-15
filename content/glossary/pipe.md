---
related: file-descriptor, process, stdin, stdout, backpressure
---
A pipe is a one-way channel that carries a stream of bytes from one end to the other. Whatever is written into the write end can be read from the read end, in the same order. Pipes are how Unix connects programs together: in `grep error log.txt | sort | uniq -c`, each `|` is a pipe joining one program's stdout to the next one's stdin.

## Creating one

```c
int fds[2];
pipe(fds);        // fds[0] = read end, fds[1] = write end
```

On its own a pipe within one process isn't very useful. Its power comes from `fork`: both processes inherit both ends, and each closes the end it doesn't need.

## How a shell builds `ls | wc -l`

```c
int fds[2];
pipe(fds);
if (fork() == 0) {                 // first child: ls
    dup2(fds[1], STDOUT_FILENO);   // stdout → pipe's write end
    close(fds[0]); close(fds[1]);
    execlp("ls", "ls", (char *)NULL);
    _exit(127);
}
if (fork() == 0) {                 // second child: wc -l
    dup2(fds[0], STDIN_FILENO);    // stdin ← pipe's read end
    close(fds[0]); close(fds[1]);
    execlp("wc", "wc", "-l", (char *)NULL);
    _exit(127);
}
close(fds[0]); close(fds[1]);      // the parent uses neither end
while (wait(NULL) > 0) { }
```

Neither program knows it's talking to a pipe; they just use stdin and stdout.

## Blocking and buffering

A pipe has a kernel buffer, 64 KiB by default on Linux. A writer blocks when it's full until the reader catches up; a reader blocks when it's empty until data arrives. This is natural *backpressure*: a fast producer is automatically slowed to the consumer's pace.

## End of file and broken pipes

- `read` returns 0 (end of file) only when **every** write end is closed. If any process still holds a write end, including by accident, the reader waits forever.
- Writing to a pipe whose read ends are all closed raises `SIGPIPE`, which by default kills the writer. That's why `yes | head -1` stops: `head` exits, and `yes` gets `SIGPIPE`.

## Named pipes

`mkfifo name` creates a pipe with a path in the file system, so unrelated processes can open it by name.

## Common mistakes

- **Not closing unused ends.** The most common pipe bug: the reader never sees end of file because some process (often the parent) still has the write end open.
- **Writing and reading both directions on one pipe.** Pipes are one-way; use two.
- **Deadlock**: a parent writes a lot into a child's stdin while the child's output pipe fills up and nobody reads it.

## Where you'll meet it

The pipe and redirection lessons in the C shell course, Linux internals, Go's `io.Pipe` and `os/exec`, and channels, which are the in-process equivalent.
