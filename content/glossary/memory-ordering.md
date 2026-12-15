---
related: atomic, data-race, spinlock, mutex, thread
---
Memory ordering is the set of rules for when one thread's memory writes become visible to other threads, and in what order. Both compilers and CPUs reorder memory operations to go faster; memory ordering constraints tell them which reorderings are not allowed, so that data published by one thread is seen correctly by another.

## The problem

```c
// thread 1                  // thread 2
data = 42;                   if (ready) {
ready = 1;                       use(data);   // might see 0!
                             }
```

Nothing stops the compiler or CPU from making `ready = 1` visible before `data = 42`, or thread 2 from reading `data` before `ready`. On weakly ordered CPUs such as ARM this happens for real. x86 is stronger (it keeps stores in order and loads in order), but the compiler can still reorder.

## Release and acquire

The standard fix is a pair of orderings on the flag:

```c
atomic_store_explicit(&ready, 1, memory_order_release);   // thread 1
if (atomic_load_explicit(&ready, memory_order_acquire))   // thread 2
    use(data);   // guaranteed to see 42
```

- A **release** store makes all writes *before* it visible to anyone who reads that value.
- An **acquire** load makes all reads *after* it see what the releasing thread wrote before its release.

Together they create a *happens-before* relationship: the write of `data` happens before its read. Every mutex is built on this: unlock is a release and lock is an acquire, which is why data protected by a lock is always seen up to date.

## The orderings (C11, C++, Rust)

| Ordering | Guarantees | Typical use |
|---|---|---|
| `relaxed` | the operation itself is atomic; no ordering of other memory | counters, statistics |
| `acquire` | later reads and writes can't move before this load | reading a flag or pointer that publishes data |
| `release` | earlier reads and writes can't move after this store | publishing data |
| `acq_rel` | both, for read-modify-write operations | lock-free updates |
| `seq_cst` | a single total order everyone agrees on | the default; easiest to reason about |

Go's `sync/atomic` operations are all sequentially consistent, which keeps things simple.

## Practical advice

Start with sequentially consistent atomics, or better, a mutex or channel. Use weaker orderings only where profiling shows it matters, and test with tools that explore orderings, such as ThreadSanitizer, `loom` for Rust, or a model checker.

## Common mistakes

- **Relaxed ordering on a flag that publishes data.**
- **Assuming x86 behaviour is portable.** Code that works on x86 can fail on ARM.
- **Treating `volatile` as a memory barrier.** It isn't one.

## Where you'll meet it

The memory ordering lessons in Rust and C concurrency, lock-free structures, the model-checking course, and kernel code in the OS course, where interrupt handlers and the main code share data.
