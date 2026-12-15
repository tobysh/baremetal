---
related: mutex, condition-variable, semaphore, channel, spinlock
---
A deadlock is a state in which two or more tasks are each waiting for something another one holds, so none of them can ever continue. The program doesn't crash; it simply stops making progress, often with no error message at all.

## The classic example

```c
// thread 1                     // thread 2
lock(&accounts_a);              lock(&accounts_b);
lock(&accounts_b);   // waits   lock(&accounts_a);   // waits
```

Thread 1 holds A and waits for B; thread 2 holds B and waits for A. Neither will ever let go.

## Four conditions

A deadlock needs all four of these at once (the *Coffman conditions*):

1. **Mutual exclusion:** a resource can be held by only one task.
2. **Hold and wait:** a task holds one resource while waiting for another.
3. **No preemption:** resources can't be taken away; only the holder releases them.
4. **Circular wait:** there's a cycle of tasks, each waiting for the next.

Break any one and deadlock is impossible.

## Preventing it

- **Lock ordering** (breaks circular wait): decide a global order, such as by account ID or memory address, and always acquire locks in that order.
  ```c
  void transfer(struct account *x, struct account *y) {
      struct account *first = x->id < y->id ? x : y;
      struct account *second = x->id < y->id ? y : x;
      lock(&first->m); lock(&second->m);
      ...
  }
  ```
- **Hold one lock at a time**, or acquire everything you need in one step.
- **Try-locks with back-off** (`pthread_mutex_trylock`): if you can't get the second lock, release the first and retry.
- **Timeouts**, so a stuck task eventually gives up and reports an error.

## Deadlocks without locks

- **Channels:** a Go goroutine sending on an unbuffered channel that nobody will receive from. If every goroutine is blocked, the runtime reports `fatal error: all goroutines are asleep - deadlock!`.
- **Pipes:** a parent writes to a child's full input pipe while the child waits for the parent to read its full output pipe.
- **Self-deadlock:** a thread locking a non-recursive mutex it already holds.
- **Joining:** two threads each waiting for the other to exit.

## Livelock

A relative of deadlock: tasks keep changing state in response to each other (like two people stepping aside in a corridor in the same direction) without progressing. Random back-off fixes it.

## Common mistakes

- **Calling unknown code while holding a lock**, such as a callback that takes another lock.
- **Inconsistent order in rarely used paths**, such as error handling.

## Where you'll meet it

The deadlock lessons in C concurrency, channel deadlocks in Go concurrency, the model-checking course, which finds deadlocks by exploring every interleaving, and distributed systems, where they span machines.
