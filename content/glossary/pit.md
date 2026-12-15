---
related: interrupt, pic, scheduler, port-i-o, context-switch
---
The PIT, or Programmable Interval Timer (the Intel 8253/8254), is a chip that counts down from a value you choose and raises an interrupt each time it reaches zero. Programmed to fire at a steady rate, it gives a kernel a regular *tick*: the heartbeat used for timekeeping, sleeping and preemptive scheduling.

## How it counts

The PIT runs from a fixed input clock of 1,193,182 Hz (a legacy of the original PC's crystal). Each channel holds a 16-bit counter. In *rate generator* mode, channel 0 counts down from a *divisor* and raises IRQ 0 every time it wraps:

```
frequency = 1193182 / divisor
```

A divisor of 11932 gives about 100 Hz, a tick every 10 ms. The largest divisor, 65536 (written as 0), gives the slowest rate, about 18.2 Hz, which was the PC's original default.

## Programming it

The PIT has a command port (`0x43`) and one data port per channel (`0x40` for channel 0):

```c
void pit_init(uint32_t hz) {
    uint16_t divisor = (uint16_t)(1193182 / hz);
    outb(0x43, 0x36);                 // channel 0, low then high byte, mode 3
    outb(0x40, divisor & 0xFF);       // low byte
    outb(0x40, divisor >> 8);         // high byte
}
```

The command byte `0x36` selects channel 0, "access low byte then high byte", and mode 3 (square wave). Once IRQ 0 is unmasked in the PIC and interrupts are enabled, your handler at vector 32 runs on every tick.

## What the tick is for

- **Timekeeping:** count ticks to measure uptime, or to implement `sleep(ms)`.
- **Preemptive scheduling:** on every tick (or every few), the scheduler checks whether the current task has used up its time slice and switches if so. Without a timer interrupt, a task that never yields would hold the CPU forever.
- **Timeouts:** waiting for a device with a deadline.

## Its limits

The PIT is slow to access and coarse. Modern kernels prefer the local APIC timer, the HPET, or the CPU's time-stamp counter, and often stop the tick entirely when idle (*tickless* kernels). For a small kernel the PIT remains the simplest reliable timer.

In an emulator, timing is approximate: QEMU without hardware acceleration can deliver ticks late or in bursts, which is why the course's timing tests allow generous margins.

## Common mistakes

- **Divisor too small or zero by accident.** A tiny divisor means an interrupt storm; 0 means 65536.
- **Sending only one byte** of the divisor when the command says low-then-high.
- **Forgetting the PIC EOI** in the handler, so only the first tick ever arrives.

## Where you'll meet it

The PIT and timer lessons in the OS course, sleeping and tick counting, and the scheduler lessons that use the tick for preemption.
