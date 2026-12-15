---
related: interrupt, idt, pit, port-i-o, uart
---
The PIC, or Programmable Interrupt Controller (the Intel 8259A), is the chip that collects interrupt requests from hardware devices and passes them to the CPU one at a time. Every PC has had one, or an emulation of one, since the original IBM PC. Modern systems use the APIC instead, but the legacy PIC is still present and is the simplest way to get hardware interrupts working in a small kernel.

## Two chips, fifteen lines

A PC has two PICs chained together. Each has 8 input lines (IRQs):

| IRQ | Device |
|---|---|
| 0 | PIT timer |
| 1 | keyboard |
| 2 | cascade: the second PIC is connected here |
| 3, 4 | serial ports COM2, COM1 |
| 8 | real-time clock |
| 12 | PS/2 mouse |
| 14, 15 | ATA disks |

The primary (master) PIC handles IRQs 0–7 and the secondary (slave) handles 8–15 through IRQ 2, giving 15 usable lines.

## Why you must remap it

At power-on the primary PIC delivers IRQs 0–7 as interrupt vectors 8–15. In protected and long mode those vectors are CPU exceptions: IRQ 0, the timer, would arrive looking like exception 8, a double fault. So every kernel's first job with the PIC is to reprogram it, sending four initialisation words to each chip:

```c
outb(0x20, 0x11); outb(0xA0, 0x11);   // ICW1: start initialisation
outb(0x21, 0x20); outb(0xA1, 0x28);   // ICW2: vector offsets 32 and 40
outb(0x21, 0x04); outb(0xA1, 0x02);   // ICW3: wiring of the cascade
outb(0x21, 0x01); outb(0xA1, 0x01);   // ICW4: 8086 mode
```

After this, IRQ 0 arrives as vector 32 and IRQ 8 as vector 40.

## Masking and acknowledging

- **Masks:** writing to the data ports (`0x21`, `0xA1`) sets the *interrupt mask register*; a 1 bit disables that IRQ. Kernels unmask only the devices they have handlers for.
- **End of interrupt:** when a handler is done, it sends `0x20` to the command port (`0x20`). For IRQs 8–15 it must also send it to the secondary (`0xA0`). Until it does, the PIC won't deliver that IRQ or any lower-priority one again.

## Spurious interrupts

The PIC can raise IRQ 7 (or 15) when a request vanishes before it's acknowledged. A careful handler reads the *in-service register* to check that the IRQ is real before sending an EOI.

## Common mistakes

- **Enabling interrupts before remapping.** The first timer tick is taken as a double fault.
- **Forgetting the secondary's EOI** for IRQs 8–15.
- **Leaving every IRQ unmasked** with no handlers installed.

## Where you'll meet it

The PIC remapping and interrupt lessons in the OS course, which test the actual mask and vector state of QEMU's emulated PIC, and the timer lessons that build on it.
