---
related: data-race, deadlock, spinlock, condition-variable, thread
---
A mutex (short for *mutual exclusion*) is a lock that lets only one thread at a time into a section of code. A thread *locks* the mutex before touching shared data and *unlocks* it afterwards. Any other thread that tries to lock it meanwhile waits until it's released. The code between lock and unlock is called the *critical section*.

## Why you need one

```c
long counter = 0;
void *worker(void *arg) {
    for (int i = 0; i < 1000000; i++) counter++;   // NOT safe
    return NULL;
}
```

Run that on two threads and the total comes out well below 2,000,000. `counter++` is really three steps: load, add, store. Two threads can both load the same value and both store the same result, losing an increment. A mutex makes the three steps happen as one, from every other thread's point of view:

```c
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
void *worker(void *arg) {
    for (int i = 0; i < 1000000; i++) {
        pthread_mutex_lock(&lock);
        counter++;
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}
```

## In Rust and Go

Rust puts the data *inside* the mutex, so it's impossible to touch it without locking:

```rust
let counter = Arc::new(Mutex::new(0));
*counter.lock().unwrap() += 1;   // the guard unlocks when it goes out of scope
```

Go has `sync.Mutex`, conventionally next to the fields it protects, with `defer mu.Unlock()` right after `mu.Lock()`.

## What a mutex does when contended

Unlike a spinlock, a mutex puts a waiting thread to sleep, so it uses no CPU while it waits. On Linux, pthread mutexes are built on *futexes*: the uncontended lock and unlock are a single atomic instruction in user space, and only a contended lock makes a system call to sleep.

## Good habits

- **Keep critical sections short.** Never do slow I/O while holding a lock.
- **Protect data, not code.** Decide which mutex guards which fields, and write it down.
- **Lock in a consistent order** when holding several, or you'll deadlock.
- **Always unlock on every path**, including errors. Rust's guards and Go's `defer` make this automatic.

## Common mistakes

- **Locking for writes but not reads.** Readers can see half-updated data too.
- **Copying a mutex** (a Go struct copied by value takes its mutex with it, unlocked).
- **Locking twice from the same thread.** A normal mutex deadlocks on itself.
- **Forgetting to unlock** on an early return.

## Where you'll meet it

The mutex lessons in C concurrency, `Mutex` and `Arc` in Rust concurrency, `sync.Mutex` in Go concurrency, and kernel locking in the OS course.
