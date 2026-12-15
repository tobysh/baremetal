---
related: mutex, atomic, memory-ordering, interrupt, deadlock
---
A spinlock is a lock that waits by checking over and over in a tight loop ("spinning") instead of going to sleep. It's the simplest possible lock, a single atomic flag, and it's the right choice only where waits are very short or where sleeping isn't possible, as inside an operating system kernel.

## A minimal spinlock

```c
#include <stdatomic.h>

typedef struct { atomic_flag held; } spinlock;

void spin_lock(spinlock *l) {
    while (atomic_flag_test_and_set_explicit(&l->held, memory_order_acquire))
        __builtin_ia32_pause();     // hint to the CPU that we're spinning
}
void spin_unlock(spinlock *l) {
    atomic_flag_clear_explicit(&l->held, memory_order_release);
}
```

`test_and_set` atomically sets the flag and returns its old value. If the old value was clear, we've taken the lock; otherwise someone else holds it and we try again. The acquire and release orderings make the protected data visible correctly.

## Spin or sleep?

| | Spinlock | Mutex |
|---|---|---|
| while waiting | burns CPU | sleeps, uses no CPU |
| hand-over cost | very low | a system call and a context switch when contended |
| suitable for | critical sections of a few hundred instructions | anything, including long waits |
| usable where you can't sleep | yes (interrupt handlers, scheduler code) | no |

In user programs spinlocks are usually a mistake: if the lock holder is preempted, every waiter spins uselessly through its entire time slice. Good mutexes spin briefly before sleeping, which gets most of the benefit.

## Spinlocks in kernels

A kernel uses spinlocks to protect data shared between CPUs, or between normal code and interrupt handlers. That creates an extra hazard on a single CPU: if code holding a spinlock is interrupted, and the interrupt handler tries to take the same lock, it spins forever, because the holder can't run until the handler returns. So kernels disable interrupts while holding such locks (Linux's `spin_lock_irqsave`).

## Making it faster

- **Test before test-and-set:** spin on an ordinary load until the lock looks free, and only then try the atomic operation. That keeps waiting cores from fighting over the cache line.
- **`pause`:** reduces power use and helps the other hyper-thread on the same core.
- **Ticket locks:** give waiters a number and serve them in order, so no one starves.

## Common mistakes

- **Holding a spinlock across anything slow** (I/O, sleeping, allocation that may block).
- **Taking it in an interrupt handler without disabling interrupts elsewhere.**
- **Using a plain `bool`** instead of an atomic, which is a data race and isn't a lock at all.

## Where you'll meet it

Building a spinlock in the Rust and C concurrency courses, atomics and memory ordering lessons, and kernel locking in the OS course.
