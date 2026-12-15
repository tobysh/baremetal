---
related: heap, double-free, arena, ownership, process
---
A memory leak is heap memory that a program allocated but never frees after it stops needing it. The memory stays reserved, unusable by anything else, until the process exits. One small leak is harmless; a leak inside a loop or in a long-running server grows without limit until the machine runs out of memory.

## How it happens

The pointer to the block is lost before `free` is called:

```c
char *line = NULL;
for (;;) {
    line = malloc(1024);        // the previous block's address is overwritten
    if (!fgets(line, 1024, f)) break;
    process(line);
}                               // only the last block could still be freed
```

Other frequent causes:

- returning early on an error path without freeing what was allocated so far
- `p = realloc(p, n)` failing: the original block is lost because `p` is now `NULL`
- data structures where removing an entry forgets to free it
- caches that only ever grow

## When it matters

The operating system reclaims all memory when a process exits, so a short command-line tool that leaks a few kilobytes does no lasting harm. A web server, a database, a game or an OS kernel runs for a long time, and there even a small leak per request eventually exhausts memory. In a kernel there is no "exit" to clean up at all.

## Finding leaks

- **Valgrind:** `valgrind --leak-check=full ./prog` lists every block still allocated at exit with the stack trace of the `malloc` that created it.
- **LeakSanitizer**, part of AddressSanitizer (`-fsanitize=address`), does the same at much lower cost.
- Watching a process's resident memory over time shows whether it keeps growing.

## Leaks in other languages

Rust frees memory when its owner goes out of scope, and Go's garbage collector frees unreachable memory, so the classic forgotten `free` disappears. Leaks remain possible: a Rust `Rc` cycle never reaches a count of zero, and a Go program that keeps a reference in a global map (or leaves a goroutine blocked forever) keeps that memory alive.

## Common mistakes

- **Freeing the container but not its contents**, such as freeing an array of string pointers without freeing each string.
- **Error paths.** Use a single `goto cleanup` exit so every path frees the same things.
- **Assuming leaks don't matter in tests.** Leak checkers in CI catch them before they reach a server.

## Where you'll meet it

Memory bug lessons in C memory, Valgrind and sanitizers in the debugging course, allocators and arenas (which avoid leaks by freeing everything at once), and goroutine leaks in Go concurrency.
