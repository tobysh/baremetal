---
title: Sleep and Wake Queues
summary: Block tasks on a wait queue and wake them in FIFO order.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/sleep-wake
mode: harness
---
A task that needs something that is not ready yet (a keypress, a disk block, a byte in a pipe) has two choices. It can **poll**, looping until the thing appears, which burns CPU that another task could use. Or it can **sleep**: mark itself blocked, hand the CPU to the scheduler, and be made runnable again when the event happens. The kernel keeps blocked tasks on a **wait queue**, one per thing being waited on.

This lesson builds only the queue and the state change. The context switch from the [preemption](/learn/osdev-2/preemption) lesson is not involved, so the logic is easy to test.

## Two operations

- `sleep_on(q, task)`: add the task to the **back** of the queue and mark it `BLOCKED`.
- `wake_one(q)`: remove the task at the **front**, mark it `READY`, and return it. The scheduler then picks it up like any other ready task.

First in, first out is a fairness rule: whoever has waited longest is served first. An empty queue is harmless: `wake_one` returns `NULL`. A task can be on **at most one** queue, because it is blocked on one thing at a time; the `READY` check enforces that, since a sleeping task is already `BLOCKED`.

## A bounded circular queue

Capacity is 8, stored in an array `items[8]` with two numbers: `head` (index of the oldest) and `count`. New tasks go at `(head + count) % 8`, and waking advances `head` to `(head + 1) % 8` and decrements `count`. The `%` makes the array wrap around, so the queue never shifts its contents.

Trace: eight tasks 0 to 7 sleep; a ninth sleep fails with -1 and changes nothing (full). Three wakes return tasks 0, 1, 2 in that order, and `head` moves to 3. Now two more tasks (8, 9) sleep: they land at `(3 + 5) % 8 = 0` and `1`, so the array is `[8, 9, 2, 3, 4, 5, 6, 7]` with `head = 3` and `count = 7`. Slot 2 is a leftover pointer to task 2, which is not in the queue any more; only `count` entries starting at `head` are live. Always trust `head` and `count`, not the array contents.

Rejecting a task that is not `READY`, or a full queue, must leave everything unchanged: no half-added entry, no state change.

## Why the lock matters: the lost wakeup

The one rule in the lesson text deserves a concrete picture. A task checks a condition ("is there data?") and, finding none, goes to sleep. Suppose the check and the sleep are separate steps with no lock:

```
task:      checks "data ready?"  -> no
interrupt:                           data arrives, wake_one() on an EMPTY queue (nothing to wake)
task:      sleep_on(q)            -> sleeps forever; the wakeup already happened
```

The wakeup found nobody and was lost. The fix is that the condition check and `sleep_on` happen under the same lock that `wake_one` takes, and the sleeper releases that lock atomically as it switches away. Here the caller holds the scheduler lock, so you can ignore it, but it is the reason this structure exists.

## Other choices

`wake_one` wakes a single waiter. Some designs wake **all** waiters (a "thundering herd" that all compete for one resource), and priority schedulers may not use FIFO at all. FIFO is the simplest policy that does not starve anyone.

## Your turn

Implement `wait_init`, `sleep_on` and `wake_one` for the 8-slot circular queue.
