---
related: interrupt, gdt, tss, page-fault, pic
---
The IDT, or Interrupt Descriptor Table, is the x86 table that tells the CPU which handler to run for each interrupt and exception. It has up to 256 entries, one per vector. When interrupt *n* happens, the CPU reads entry *n* and jumps to the address stored there.

## The vectors

| Vectors | Used for |
|---|---|
| 0–31 | CPU exceptions: 0 divide error, 3 breakpoint, 6 invalid opcode, 8 double fault, 13 general protection, 14 page fault |
| 32–47 | hardware IRQs, once the PIC is remapped (32 = timer, 33 = keyboard) |
| 48–255 | free for the kernel: system calls, inter-processor interrupts, spare device vectors |

## An entry (gate descriptor)

In 64-bit mode each entry is 16 bytes:

- the handler's **address**, split across three fields (bits 0–15, 16–31, 32–63)
- a **code segment selector**, normally the kernel code segment `0x08`
- an **IST index**: optionally, an *interrupt stack table* slot in the TSS to switch to a known-good stack (used for the double fault handler)
- **type**: *interrupt gate* (`0xE`, clears the interrupt flag on entry) or *trap gate* (`0xF`, leaves interrupts enabled)
- **DPL**: the lowest privilege allowed to trigger it with `int n`. Set to 3 for a system call vector, 0 for everything else, so user code can't fake a page fault.
- the **present** bit

```c
void idt_set(int vec, void (*handler)(void), uint8_t type_attr) {
    uint64_t a = (uint64_t)handler;
    idt[vec] = (struct gate){
        .off_lo = a & 0xFFFF, .sel = 0x08, .ist = 0, .type_attr = type_attr,
        .off_mid = (a >> 16) & 0xFFFF, .off_hi = a >> 32, .zero = 0,
    };
}
// type_attr 0x8E: present, DPL 0, 64-bit interrupt gate
```

The table is loaded with `lidt` and a 10-byte pointer of limit and base, just like the GDT.

## Handler stubs

The CPU pushes an error code for some exceptions (8, 10–14, 17, 21) but not others. Each vector therefore gets a small assembly stub that pushes a dummy 0 when the CPU didn't, pushes the vector number, saves all registers and calls one common C handler. That keeps the stack layout identical for every vector. The stub then restores the registers, drops the two extra values and returns with `iretq`.

## Triple faults

If an exception occurs and its IDT entry is missing or invalid, the CPU raises a double fault. If *that* can't be delivered, the result is a triple fault: the CPU resets. In QEMU this looks like the machine silently rebooting, and the OS course reports it as a triple fault.

## Common mistakes

- **Splitting the address wrongly** across the three offset fields.
- **Using `ret` instead of `iretq`.**
- **Not evening out the error code**, so `iretq` pops the wrong values.
- **DPL 0 on the system call gate**, so user `int 0x80` causes a general protection fault.

## Where you'll meet it

The IDT and exception lessons in the OS course, the PIC and timer lessons that add IRQ handlers, and system calls from user mode later on.
