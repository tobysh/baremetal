---
title: Spinlocks and Interrupt State
summary: Protect a critical section with an atomic lock and restore the caller’s interrupt state.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/spinlocks
mode: harness
---
Once the kernel can be interrupted (the timer from the preemption lesson fires at any moment) and can run on more than one CPU, two pieces of code can reach the same data at the same time. A **lock** makes the shared update happen one at a time. In a kernel the cheapest lock is a **spinlock**: if it is taken, you loop until it is free instead of going to sleep.

## Why one lock needs two protections

There are two different ways to be interrupted in the middle of a critical section, and they need different cures.

**Another CPU.** CPU 1 holds the lock; CPU 2 wants it. CPU 2 spins until CPU 1 releases it. This needs an **atomic** operation, because "read the lock, see it free, then write it as taken" is a race when two CPUs do it together: both could see it free.

**An interrupt on the same CPU.** The CPU holds the lock, a timer interrupt arrives, and the handler wants the same lock. The handler spins, but the code that would release the lock is the very code it interrupted, which cannot run until the handler returns. The CPU is **deadlocked with itself**. The cure is to disable local interrupts (`cli`) before taking the lock.

Neither cure replaces the other: `cli` does nothing about other CPUs, and the atomic does nothing about interrupts on the same CPU.

## Taking and releasing the lock

The lock word is `held`, 0 for free and 1 for taken. Acquire is an atomic exchange that writes 1 and returns the **old** value:

```c
while (__atomic_exchange_n(&l->held, 1, __ATOMIC_ACQUIRE)) pause;
```

If the old value was 0 you took the lock; if it was 1 someone else has it, so try again. The `pause` instruction tells the CPU this is a spin loop, which saves power and helps hyperthreaded cores. Release is a plain atomic store of 0 with release ordering.

**Memory ordering.** CPUs and compilers may reorder memory accesses. *Acquire* ordering keeps the critical section's reads and writes from moving **before** the lock is taken; *release* ordering keeps them from moving **after** it is dropped. Together they guarantee the next CPU to take the lock sees everything the previous one wrote.

## Saving the interrupt state

A critical section may itself be entered from a place where interrupts were already off (an interrupt handler, or another locked region). If unlock always executed `sti`, it would wrongly turn interrupts back on there. So the pair works like this:

```
flags = lock_irqsave(l);     // save RFLAGS, cli, then take the lock
...                          // critical section
unlock_irqrestore(l, flags); // drop the lock, then sti only if IF was set in flags
```

Bit 9 of RFLAGS (`0x200`) is the interrupt-enable flag, IF. Because each call restores what it saved, the pairs **nest** correctly:

| caller's IF on entry | after unlock |
|---|---|
| 1 (enabled) | 1: interrupts back on |
| 0 (disabled) | 0: still off |

Two ordering rules follow. On the way in, disable interrupts **before** trying the lock. On the way out, release the lock **before** restoring interrupts; the other order lets an interrupt arrive while the lock is still held, which is the deadlock again.

## Limits of the design

Keep critical sections short and never sleep while holding a spinlock, since a sleeping holder makes every waiter burn CPU. This lock is unfair: whichever CPU wins the exchange gets it, so one CPU can starve another, and real kernels use ticket or queue locks for that. The caller never takes the same lock twice, because a spinlock is not recursive and would deadlock on itself.

## Your turn

Implement `lock_irqsave` and `unlock_irqrestore` with the supplied helpers `irq_save` and `irq_restore`. The tests read the real interrupt flag before and after, and the uncontended path avoids timing.
