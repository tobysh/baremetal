---
related: syscall, stdin, stdout, pipe, socket
---
A file descriptor is a small non-negative integer that a Unix process uses to refer to an open file or other I/O resource. When you open something, the kernel returns a number such as 3; from then on you pass that number to `read`, `write` and `close`. The same mechanism covers regular files, pipes, sockets, terminals and devices: "everything is a file".

## The table behind the numbers

Each process has a file descriptor table maintained by the kernel. The number is just an index into it, and each slot points to a kernel *open file description* holding the current position, the access mode and a reference to the file itself.

| fd | refers to |
|---|---|
| 0 | stdin |
| 1 | stdout |
| 2 | stderr |
| 3 | whatever you opened first |

`open` always returns the *lowest* free number. `ls -l /proc/self/fd` shows a process's table.

## Using them

```c
int fd = open("data.bin", O_RDONLY);
if (fd < 0) { perror("open"); return 1; }

char buf[4096];
ssize_t n;
while ((n = read(fd, buf, sizeof buf)) > 0)
    write(STDOUT_FILENO, buf, (size_t)n);   // real code also handles short writes

close(fd);
```

`read` returns the number of bytes read, 0 at end of file, or −1 on error. C's `FILE *` (`fopen`, `fgets`) is a buffered wrapper around a descriptor; `fileno(f)` gives the number underneath.

## Duplicating and inheriting

- `dup2(fd, 1)` makes descriptor 1 refer to the same file as `fd`. That's how a shell implements `prog > out.txt`: open the file, `dup2` it onto 1, then `exec` the program.
- Descriptors are **inherited** across `fork` and kept across `exec`, so a child starts with its parent's open files, including pipes. Open with `O_CLOEXEC` (or set `FD_CLOEXEC`) for descriptors a new program shouldn't get.

## Limits and leaks

A process has a limit on open descriptors (`ulimit -n`, often 1024). A server that forgets to `close` sockets eventually fails with `EMFILE: Too many open files`, which is a resource leak just like a memory leak.

## Common mistakes

- **Treating 0 as failure.** 0 is a valid descriptor (stdin); failure is −1.
- **Forgetting to close**, especially on error paths and in long-running loops.
- **Leaking descriptors into children**, which can keep pipes open so readers never see end of file.
- **Assuming one `read` gets everything.** Loop.

## Where you'll meet it

The Linux internals and shell courses (redirection, pipes, `dup2`), sockets in C networking, `os.File` and `Fd()` in Go, and descriptor leaks in the debugging lessons.
