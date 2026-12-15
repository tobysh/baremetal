---
related: gdt, idt, ring-3, stack, interrupt
---
The TSS, or Task State Segment, is an x86 structure that tells the CPU which stack to use when it switches to a more privileged level. In 32-bit mode it was designed for hardware task switching, which nobody uses any more. In 64-bit mode it survives for one essential job: providing safe kernel stacks for interrupts.

## The problem it solves

User programs can't be trusted to have a valid stack. If an interrupt arrives while a ring 3 program is running, with `rsp` pointing at garbage or at user memory, the CPU must not push the interrupt frame there. Instead it loads a known-good kernel stack pointer from the TSS and switches to it *before* pushing anything.

## What's inside (64-bit)

| Field | Use |
|---|---|
| `rsp0` | stack pointer loaded when entering ring 0 from a less privileged ring |
| `rsp1`, `rsp2` | for rings 1 and 2 (unused) |
| `ist1`–`ist7` | *interrupt stack table*: dedicated stacks for particular vectors |
| I/O permission bitmap offset | which ports ring 3 may access with `in`/`out` |

## The interrupt stack table

The IST lets chosen interrupts always switch to their own stack, even if the interrupt happens in the kernel. The classic use is the double fault handler: if a kernel stack overflow causes a page fault, which can't be handled because the stack is broken, the double fault must run on a separate, known-good stack. Otherwise the CPU triple-faults and resets.

```c
tss.rsp0 = (uint64_t)kernel_stack_top;
tss.ist1 = (uint64_t)double_fault_stack_top;
idt[8].ist = 1;   // double fault uses IST slot 1
```

## Installing it

The TSS needs a 16-byte *system descriptor* in the GDT, pointing at the structure with type `0x9` (64-bit available TSS). Then `ltr` loads its selector:

```c
__asm__ volatile ("ltr %0" : : "r"((uint16_t)0x28));
```

## Per-task kernel stacks

When a kernel runs several user tasks, each needs its own kernel stack, so a system call from one task doesn't trample another's. On every context switch the scheduler updates `tss.rsp0` to the next task's kernel stack.

## Common mistakes

- **Leaving `rsp0` as 0.** The first interrupt from user mode then pushes to address 0 and faults.
- **Wrong descriptor type or size.** The 64-bit TSS descriptor is 16 bytes and occupies two GDT slots.
- **Stacks given as the bottom, not the top.** Stacks grow down; store the highest address.

## Where you'll meet it

The GDT and TSS lesson in the OS course, double fault handling, and the user mode and context-switching lessons, where `rsp0` changes with each task.
