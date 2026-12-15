---
related: context-switch, pit, thread, process, goroutine
---
The scheduler is the part of a kernel (or a language runtime) that decides which task runs next on each CPU, and for how long. With far more runnable tasks than CPU cores, it is constantly choosing, and its choices decide whether a system feels responsive, fair and efficient.

## What it balances

- **Fairness:** every task gets a reasonable share of CPU time.
- **Responsiveness:** interactive tasks (typing, UI) react quickly.
- **Throughput:** as much useful work as possible gets done.
- **Priorities and deadlines:** important or real-time tasks go first.

These goals conflict, so every scheduler is a compromise.

## Task states

A scheduler keeps every task in one of a few states:

```
         create          scheduled
  new ──────────▶ ready ──────────▶ running
                    ▲  ◀──────────     │
                    │    preempted     │ waits for I/O, a lock, sleep
                    │                  ▼
                    └──────────── blocked
                       event happens
```

Only *ready* tasks are candidates. A task blocked on the disk or a lock isn't considered until the event it's waiting for wakes it.

## Common algorithms

- **Round robin:** ready tasks sit in a queue; each runs for a fixed time slice, then goes to the back. Simple and fair, and the one you'll build first in the OS course.
- **Priority scheduling:** always run the highest-priority ready task. Low-priority tasks can starve unless priorities age over time.
- **Multilevel feedback queues:** tasks that use their whole slice drop to lower-priority queues; tasks that block quickly (interactive ones) stay high.
- **Completely Fair Scheduler and EEVDF (Linux):** track how much CPU time each task has had (its *virtual runtime*) and run the one that's had least.

## Round robin in a few lines

```c
void schedule(void) {
    struct task *prev = current;
    do {
        current = current->next;          // circular list of tasks
    } while (current->state != READY);
    if (current != prev) switch_to(&prev->rsp, current->rsp);
}
```

The timer interrupt calls `schedule` every few ticks for preemption; a task that blocks calls it directly.

## Schedulers outside the kernel

Go's runtime schedules goroutines onto OS threads itself, using per-thread run queues and *work stealing*: an idle thread takes work from a busy one. Async runtimes in Rust schedule tasks in a similar way.

## Common mistakes

- **Busy-waiting**, which burns a whole time slice doing nothing. Block instead.
- **Forgetting the idle case.** If no task is ready, the scheduler needs an idle task that halts the CPU until the next interrupt.
- **Modifying the run queue from an interrupt** without disabling interrupts elsewhere.

## Where you'll meet it

The scheduler and context switch lessons in the OS course, thread behaviour in C concurrency, and goroutines in Go concurrency.
