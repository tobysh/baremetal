---
related: idt, pic, pit, context-switch, kernel
---
An interrupt is a signal that makes the CPU stop what it's doing, run a special piece of code called a handler, and then carry on where it left off. Interrupts are how hardware gets the CPU's attention (a key was pressed, a timer fired, a packet arrived) without the CPU having to keep checking.

## Three kinds

| Kind | Caused by | Examples |
|---|---|---|
| **Hardware interrupts (IRQs)** | a device, asynchronously | timer tick, keyboard, disk, network |
| **Exceptions** | the instruction being executed | divide by zero (#0), invalid opcode (#6), general protection fault (#13), page fault (#14) |
| **Software interrupts** | the `int n` instruction | `int 0x80`, the old Linux system call entry |

On x86 all three share one table, the IDT, with 256 vectors. Vectors 0–31 are reserved for CPU exceptions, so hardware IRQs are remapped above them (the OS course puts them at 32–47).

## What happens when one fires

1. The CPU finishes the current instruction (for an exception, it stops at the faulting one).
2. It looks up the vector in the IDT to find the handler's address.
3. If coming from user mode, it switches to the kernel stack named in the TSS.
4. It pushes an *interrupt frame*: the old `rip`, `cs`, `rflags`, `rsp` and `ss`, plus an error code for some exceptions.
5. It jumps to the handler, with further interrupts disabled if the gate says so.
6. The handler saves the registers it uses, does its work, acknowledges the device, restores the registers and executes `iretq`, which pops the frame and resumes the interrupted code.

## Writing handlers

Handlers must be short and careful. They can run at almost any moment, so they can't assume what the interrupted code was doing. A typical hardware handler:

```c
void timer_handler(struct frame *f) {
    ticks++;
    outb(0x20, 0x20);     // tell the PIC we're done (end of interrupt)
    schedule_if_needed(f);
}
```

Forgetting the *end of interrupt* (EOI) means the PIC never delivers that IRQ again.

## Enabling and disabling

`cli` clears the interrupt flag so hardware interrupts are held back; `sti` sets it again. Kernels disable interrupts briefly around code that must not be interrupted, such as updating a run queue. Exceptions can't be disabled: they happen because of the instruction itself.

## Common mistakes

- **Not saving every register** the handler touches, so the interrupted code's state is corrupted.
- **Forgetting the EOI.**
- **Doing slow work in the handler.** Record the event and do the rest later.
- **Mismatched error codes.** Some exceptions push one and some don't; the stub must even the stack out before `iretq`.

## Where you'll meet it

The IDT, exception, PIC and PIT lessons in the OS course, preemptive scheduling, and signals in Linux internals, which are the user-space analogue.
