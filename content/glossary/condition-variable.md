---
related: mutex, semaphore, thread, deadlock, data-race
---
A condition variable lets a thread sleep until some condition about shared data becomes true, without wasting CPU checking over and over. It always works together with a mutex: the mutex protects the data, and the condition variable is the waiting room for threads that need that data to change.

## The pattern

Waiting:

```c
pthread_mutex_lock(&m);
while (queue_is_empty(&q))          // always a loop, never an if
    pthread_cond_wait(&not_empty, &m);
item = queue_pop(&q);
pthread_mutex_unlock(&m);
```

Signalling:

```c
pthread_mutex_lock(&m);
queue_push(&q, item);
pthread_cond_signal(&not_empty);    // wake one waiter
pthread_mutex_unlock(&m);
```

`pthread_cond_wait` does something clever: it **releases the mutex and goes to sleep in one atomic step**, then re-acquires the mutex before returning. Releasing atomically closes the gap where the signal could arrive after you checked the condition but before you slept, which would otherwise be missed forever.

## Why the `while` loop

When `pthread_cond_wait` returns, the condition may *still* be false:

- **Spurious wake-ups:** the standard allows a waiter to wake without any signal.
- **Stolen wake-ups:** another thread may have grabbed the item between the signal and this thread re-acquiring the mutex.

Re-checking the condition in a loop handles both. Using `if` is one of the most common concurrency bugs.

## signal versus broadcast

- `pthread_cond_signal` wakes at least one waiter. Use it when any single waiter can make progress, such as one new item for one consumer.
- `pthread_cond_broadcast` wakes all of them. Use it when the change might matter to every waiter, or when waiters wait for different conditions on the same variable.

## In Rust and Go

Rust's `std::sync::Condvar` works with a `Mutex` guard: `cvar.wait_while(guard, |q| q.is_empty())` includes the loop for you. Go has `sync.Cond`, though channels usually express the same idea more simply.

## Common mistakes

- **`if` instead of `while`.**
- **Changing the condition without holding the mutex**, so a waiter misses the change.
- **Signalling before the state change**, or never signalling on some code path.
- **Using one condition variable with two different mutexes.**

## Where you'll meet it

The condition variable and producer-consumer lessons in C concurrency, `Condvar` in Rust concurrency, and `sync.Cond` in Go.
