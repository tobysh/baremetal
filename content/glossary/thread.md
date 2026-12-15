---
related: process, mutex, data-race, context-switch, goroutine
---
A thread is one independent flow of execution inside a process. Every process starts with one thread; it can create more, and they all run the same program, sharing the same memory and open files, while each has its own registers, its own stack and its own place in the code.

## Shared and private

| Shared by all threads in a process | Private to each thread |
|---|---|
| heap and global variables | registers, including `rip` and `rsp` |
| code | stack (local variables) |
| open file descriptors | thread-local storage |
| current directory, user identity | signal mask |

Sharing memory makes threads cheap to create and fast to communicate: one thread writes a value, another reads it. It also makes them dangerous: two threads touching the same data without coordination produce data races.

## Creating them

```c
#include <pthread.h>

void *worker(void *arg) {
    int id = *(int *)arg;
    printf("thread %d\n", id);
    return NULL;
}

pthread_t t[4];
int ids[4];
for (int i = 0; i < 4; i++) {
    ids[i] = i;
    pthread_create(&t[i], NULL, worker, &ids[i]);
}
for (int i = 0; i < 4; i++) pthread_join(t[i], NULL);  // wait for each
```

Rust uses `std::thread::spawn`, with the compiler checking that data shared between threads is safe to share. Go rarely uses threads directly: it runs goroutines on a pool of threads.

## Why use threads

- **Parallelism:** use several CPU cores for one job, such as processing chunks of a large file.
- **Concurrency:** keep a program responsive while one thread waits on I/O.

On a single core, threads still interleave (the scheduler switches between them), so concurrency bugs appear even without multiple cores.

## Common mistakes

- **Passing a pointer to a loop variable** that changes before the thread reads it. Give each thread its own copy, as above.
- **Not joining threads** before `main` returns: returning from `main` ends the whole process.
- **Sharing data without synchronisation:** use a mutex, atomics or channels.
- **Too many threads:** each has a stack (8 MiB reserved by default on Linux) and switching costs time. Use a pool for many small tasks.

## Where you'll meet it

The C concurrency course (pthreads, mutexes, condition variables), Rust concurrency with `Send` and `Sync`, Go's goroutines, and context switching in the OS course.
