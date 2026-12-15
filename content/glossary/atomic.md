---
related: memory-ordering, data-race, spinlock, mutex, thread
---
An atomic operation happens as one indivisible step: no other thread can ever see it half-done or slip in between its parts. Atomic operations on single variables let threads share counters, flags and pointers safely without a lock, and they are the building blocks from which locks themselves are made.

## Why ordinary operations aren't atomic

`count++` compiles to a load, an add and a store. Two threads can interleave those steps and lose an update. An atomic increment does all three as one operation, which on x86 is a single instruction with a `lock` prefix:

```nasm
lock xadd [count], eax   ; atomically: tmp = [count]; [count] += eax; eax = tmp
```

The CPU locks the cache line for the duration, so no other core can touch it in between.

## The basic operations

| Operation | What it does |
|---|---|
| load / store | read or write the whole value at once (never torn) |
| fetch-add, fetch-sub | add and return the old value |
| exchange (swap) | write a new value, return the old one |
| compare-and-swap (CAS) | "if the value is still X, set it to Y", reporting whether it succeeded |
| fetch-and, -or, -xor | bitwise updates |

## Using them

```c
#include <stdatomic.h>
atomic_long hits = 0;
atomic_fetch_add(&hits, 1);              // safe from any thread
```

```rust
use std::sync::atomic::{AtomicU64, Ordering};
static HITS: AtomicU64 = AtomicU64::new(0);
HITS.fetch_add(1, Ordering::Relaxed);
```

```go
var hits atomic.Int64
hits.Add(1)
```

## Compare-and-swap loops

CAS lets you build any read-modify-write update without a lock: read the value, compute the new one, and try to swap it in only if nobody changed it in the meantime. Retry if they did:

```c
long old = atomic_load(&max_seen);
while (v > old && !atomic_compare_exchange_weak(&max_seen, &old, v)) {
    // old was refreshed with the current value; loop and try again
}
```

## Atomic is not the same as correct

Each atomic operation is safe on its own, but a sequence of them isn't atomic as a whole. Checking `if (atomic_load(&n) > 0)` and then `atomic_fetch_sub(&n, 1)` can still race: another thread may decrement in between. When an update involves several variables or steps, use a mutex. Atomics also need the right *memory ordering* if they guard other data.

## Common mistakes

- **Mixing atomic and non-atomic access** to the same variable.
- **Assuming a sequence of atomics is atomic.**
- **Using `volatile` for thread safety in C.** `volatile` doesn't make operations atomic or ordered between threads.

## Where you'll meet it

The atomics lessons in C and Rust concurrency, `sync/atomic` in Go, building spinlocks, and memory ordering.
