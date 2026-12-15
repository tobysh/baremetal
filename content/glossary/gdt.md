---
related: idt, tss, ring-3, kernel, interrupt
---
The GDT, or Global Descriptor Table, is an x86 table of *segment descriptors*. Each describes a memory segment and its privilege level. In 64-bit long mode segmentation is mostly switched off (bases are treated as 0 and limits are ignored), but the GDT is still required: it defines which code runs as kernel and which as user, and it holds the descriptor for the TSS.

## What a descriptor holds

Each normal entry is 8 bytes, with its fields scattered for historical reasons:

- **base** and **limit**: where the segment starts and how big it is (ignored for code and data in 64-bit mode)
- **access byte**: present bit, privilege level (DPL 0–3), and whether it's code or data, readable or writable
- **flags**: including the **L** bit, which marks a 64-bit code segment

A minimal 64-bit GDT has:

| Index | Selector | Descriptor |
|---|---|---|
| 0 | `0x00` | null descriptor (required, never used) |
| 1 | `0x08` | kernel code: DPL 0, L = 1 |
| 2 | `0x10` | kernel data: DPL 0 |
| 3 | `0x18` | user data: DPL 3 |
| 4 | `0x20` | user code: DPL 3, L = 1 |
| 5–6 | `0x28` | TSS (a 16-byte system descriptor) |

## Selectors

A segment register (`cs`, `ds`, `ss`) doesn't hold a descriptor; it holds a *selector*: the index × 8, plus a 2-bit *requested privilege level* in the low bits. So the user code selector is `0x20 | 3 = 0x23`. The privilege level of `cs` is what the CPU calls the *current privilege level*: ring 0 or ring 3.

## Loading it

```c
struct __attribute__((packed)) { uint16_t limit; uint64_t base; } gdtr = {
    sizeof(gdt) - 1, (uint64_t)&gdt
};
__asm__ volatile ("lgdt %0" : : "m"(gdtr));
```

After `lgdt`, the data segment registers are reloaded with `mov`, but `cs` can't be: you reload it with a far return or far jump (`push 0x08; push label; retfq`). The TSS is loaded separately with `ltr`.

## Why it still matters in 64-bit mode

- The DPL of the code segment decides whether code runs in ring 0 or ring 3.
- Interrupt and system-call entry load kernel selectors from it.
- The TSS descriptor tells the CPU where the kernel stack is when an interrupt arrives from user mode.

## Common mistakes

- **Forgetting the null descriptor** at index 0.
- **A limit of `sizeof(gdt)`** instead of `sizeof(gdt) - 1`.
- **Not reloading `cs`** after `lgdt`; the CPU keeps using the old descriptor until it is reloaded.
- **Setting the L bit on data segments**, or both L and D on code.

## Where you'll meet it

The GDT and TSS lessons in the OS course, and the move to user mode, which uses the ring 3 selectors.
