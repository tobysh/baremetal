---
related: mutex, condition-variable, backpressure, deadlock, thread
---
A semaphore is a counter used to control access to a limited number of resources. Tasks *wait* on it, which decrements the counter, or block if it's already zero; and *post* (signal) it, which increments the counter and wakes a waiter. Invented by Edsger Dijkstra in the 1960s, it's one of the oldest synchronisation tools.

## The two operations

| Operation | Also called | Effect |
|---|---|---|
| wait | P, down, acquire | if count > 0, decrement and continue; otherwise block until it is |
| post | V, up, signal, release | increment, waking one blocked waiter if there is one |

Both happen atomically.

## Two common uses

**Limiting concurrency.** Initialise the count to *N* and at most *N* tasks can be inside at once: no more than 4 simultaneous downloads, or 10 database connections:

```c
#include <semaphore.h>

sem_t slots;
sem_init(&slots, 0, 4);    // 4 permits

void download(const char *url) {
    sem_wait(&slots);      // take a permit (blocks if all 4 are in use)
    fetch(url);
    sem_post(&slots);      // give it back
}
```

**Signalling between threads.** Initialise to 0; one thread waits until another posts, for example "an item is ready". The classic *bounded buffer* uses two semaphores: `empty` counts free slots and `full` counts filled ones, so producers block when the buffer is full and consumers when it's empty.

## Semaphore versus mutex

A semaphore with a count of 1 (a *binary semaphore*) looks like a mutex, but there's a key difference: a mutex has an **owner**, and only the thread that locked it may unlock it. A semaphore has no owner; any thread may post. That makes semaphores right for signalling and counting, and mutexes right for protecting data, where ownership catches mistakes and allows features such as priority inheritance.

## In Go and Rust

Go often uses a buffered channel as a semaphore:

```go
sem := make(chan struct{}, 4)
sem <- struct{}{}        // acquire
defer func() { <-sem }() // release
```

The `golang.org/x/sync/semaphore` package offers a weighted one. Tokio provides `tokio::sync::Semaphore` for async Rust.

## Common mistakes

- **Forgetting to post on an error path**, which permanently loses a permit until everything blocks.
- **Posting more than you waited**, which silently raises the limit.
- **Using one where a mutex fits.** Without ownership, bugs that a mutex would catch go unnoticed.

## Where you'll meet it

The semaphore and producer-consumer lessons in C concurrency, worker pools in Go concurrency, and rate-limiting in the Go services course.
