---
related: mutex, atomic, memory-ordering, thread, undefined-behaviour
---
A data race happens when two threads access the same memory location at the same time, at least one of them writes, and nothing orders the accesses (no lock, no atomic operation). The result depends on the exact timing of the threads, so the program can work a thousand times and then fail on the next run. In C, C++ and Rust, a data race is undefined behaviour; in Go it can corrupt memory and is always a bug.

## Data race versus race condition

The terms are related but not the same:

- A **data race** is a specific low-level fault: unsynchronised concurrent access to one memory location.
- A **race condition** is any bug where the outcome depends on timing. It can happen even with every access properly locked, for example two threads both checking "is the seat free?" under a lock, releasing it, and both booking the seat.

Fixing data races is necessary but doesn't prove the logic is correct.

## Why it's worse than it looks

You might expect an unsynchronised counter to just lose a few increments. In reality:

- the compiler may keep the value in a register and never write it back inside a loop, so other threads never see changes
- the CPU may reorder reads and writes, so another thread sees a flag set before the data it guards is written
- a 64-bit or larger value may be read half-updated ("torn")

```c
int ready = 0, data = 0;
// thread 1               // thread 2
data = 42;                while (!ready) { }   // may spin forever: the read can be hoisted out
ready = 1;                printf("%d\n", data);  // may print 0
```

## Fixing them

- **Protect shared data with a mutex.**
- **Use atomics** for single variables such as counters and flags, with appropriate memory ordering.
- **Don't share:** give each thread its own data and combine results at the end, or pass ownership through channels.
- **Make it immutable:** data that nobody writes after it's shared can't race.

## Finding them

- **ThreadSanitizer:** `gcc -fsanitize=thread` or `clang -fsanitize=thread` reports races with both stack traces.
- **Go's race detector:** `go test -race` or `go run -race`.
- **Rust** prevents data races in safe code at compile time: only types that are `Send` and `Sync` can cross threads, and `&mut` guarantees exclusive access.

## Common mistakes

- **"It's just a bool flag, it's fine."** It isn't; use an atomic.
- **Testing only on a fast machine.** Races hide under particular timings. Run race detectors in CI.

## Where you'll meet it

The C concurrency course, the race detector in Go concurrency, `Send` and `Sync` in Rust concurrency, and the model-checking course, which explores every interleaving to find them.
