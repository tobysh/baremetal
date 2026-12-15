---
title: Why Concurrency Is Hard
summary: Threads share memory, so their steps can interleave in surprising ways, which causes data races and deadlock.
minutes: 15
difficulty: medium
tags: threads, data-race, deadlock
id: c-concurrency/why-concurrency-is-hard
kind: theory
---
A single-threaded program does one step at a time, so you can read it top to bottom and know what happens. Add a second **thread** and that stops being true. Both threads share the same memory, and the system may run them in parallel or switch between them at almost any moment. The bugs this causes are rare, depend on timing, and often vanish when you add a `printf`. This lesson explains why, before you start writing threads.

## Interleavings

If thread A runs steps `A1, A2` and thread B runs `B1, B2`, the machine may execute them as `A1 A2 B1 B2`, or `A1 B1 A2 B2`, or any other mix that keeps each thread's own order. Each possible mix is an **interleaving**. You do not choose which one happens, and it can change from run to run.

A program is correct only if **every** interleaving gives an acceptable answer. Testing sees just a few of them, so a program can pass a thousand runs and still be wrong.

<!-- check -->

## A data race on counter++

Two threads both execute `counter++` on a shared `int`. It looks like one step, but the CPU may do three separate steps (even a single add-to-memory instruction is not atomic across cores without a `lock` prefix):

```text
1. load   counter into a register
2. add 1  to the register
3. store  the register back into counter
```

If both threads load the same old value, both add one to it, and both store the same result, one increment is lost:

```text
counter = 5
A: load  (reads 5)
B: load  (reads 5)
A: add, store   -> counter = 6
B: add, store   -> counter = 6    (should be 7)
```

This is a **data race**: two threads access the same variable, at least one writes, and nothing orders them. In C it is undefined behaviour, not just a wrong number.

<!-- check -->

## Atomicity and critical sections

An operation is **atomic** if no other thread can observe it half-done. `counter++` on a plain `int` is not atomic. Misconception: "it is one line of C, so it is one step". A line of C can compile to many instructions.

The usual fix is **mutual exclusion**. Put the code that touches shared data in a **critical section**, and allow only one thread inside at a time, using a lock (a **mutex**):

```c
lock(&m);
counter++;        // critical section
unlock(&m);
```

Keep critical sections short. While one thread holds the lock, the others wait, so a long section removes the benefit of having threads at all.

<!-- check -->

## Deadlock

Locks fix races but add a new failure. In **deadlock**, threads wait for each other forever. Thread A holds lock 1 and waits for lock 2, while thread B holds lock 2 and waits for lock 1. Nothing ever finishes, and there is no error message.

Deadlock needs all four **Coffman conditions** at once:

- **Mutual exclusion**: a lock is held by at most one thread.
- **Hold and wait**: a thread holds one lock while waiting for another.
- **No pre-emption**: a lock cannot be taken away from its holder.
- **Circular wait**: a ring of threads each waits for the next one's lock.

Breaking any one prevents deadlock. The easiest to break is circular wait.

A `trylock` call tries to take a lock and returns at once with a failure result instead of waiting.

<!-- check -->

## Lock ordering

Give every lock a fixed rank and always acquire locks in increasing rank. Then no ring can form, because a thread holding a high-ranked lock never waits for a lower one.

```c
// every thread, always:
lock(&m1);   // rank 1
lock(&m2);   // rank 2
```

If two threads lock `m1` then `m2` they cannot deadlock on those two locks, even though they still take turns. Later lessons show how to do this with real accounts, histograms and condition variables.

<!-- check -->

## Summary

- Threads share memory and their steps interleave unpredictably, so correctness must hold for every interleaving.
- `counter++` is load, add, store, so concurrent increments can be lost. That is a data race and is undefined behaviour.
- Atomic operations cannot be seen half-done. A mutex gives mutual exclusion around a critical section.
- Deadlock needs mutual exclusion, hold and wait, no pre-emption and circular wait.
- Acquire locks in one global order to prevent circular wait.
