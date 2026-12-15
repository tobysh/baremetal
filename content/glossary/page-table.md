---
related: virtual-memory, page-fault, address, flags, alignment
---
A page table is the data structure that maps virtual addresses to physical memory. The CPU's memory management unit (MMU) walks it in hardware on every memory access that isn't already cached, translating the address the program used into the real location in RAM, and checking permissions on the way.

## Pages

Memory is managed in fixed-size blocks called *pages*, normally 4 KiB (4096 bytes) on x86-64. A virtual page maps to a physical *frame* of the same size. The low 12 bits of an address are the offset inside the page and pass through unchanged; only the page number is translated.

## Four levels on x86-64

A 48-bit virtual address is split into four 9-bit indexes and a 12-bit offset:

```
 47      39 38      30 29      21 20      12 11         0
┌──────────┬──────────┬──────────┬──────────┬────────────┐
│ PML4 idx │ PDPT idx │  PD idx  │  PT idx  │   offset   │
└──────────┴──────────┴──────────┴──────────┴────────────┘
```

The CPU starts at the table whose physical address is in `cr3`, uses each index to select one of 512 eight-byte entries, follows that entry to the next table, and at the end has the physical frame. Each table is exactly one 4 KiB page.

## What an entry holds

Each 64-bit entry contains a physical address (aligned to 4 KiB, so its low 12 bits are free) and flag bits:

| Bit | Flag | Meaning |
|---|---|---|
| 0 | P | present: the entry is valid |
| 1 | R/W | writable |
| 2 | U/S | accessible from user mode (ring 3) |
| 5 | A | accessed: set by the CPU on use |
| 6 | D | dirty: set by the CPU on write |
| 7 | PS | huge page: this entry maps 2 MiB or 1 GiB directly |
| 63 | NX | no-execute (needs EFER.NXE) |

## Mapping a page

```c
uint64_t *pte = walk(pml4, vaddr, /*create=*/1);   // find or create the PT entry
*pte = (paddr & ~0xFFFull) | PTE_PRESENT | PTE_WRITABLE;
__asm__ volatile ("invlpg (%0)" : : "r"(vaddr) : "memory");
```

## The TLB

Walking four tables on every access would be far too slow, so the CPU caches translations in the *translation lookaside buffer* (TLB). When you change an entry you must invalidate the stale translation: `invlpg addr` for one page, or reload `cr3` to flush everything (except global pages). Forgetting this is the classic paging bug: your change has no effect until the TLB happens to evict the old entry.

## Common mistakes

- **Storing a virtual address in an entry.** Entries hold *physical* addresses.
- **Not zeroing new tables**, so garbage entries look present.
- **Missing intermediate permissions.** The user and write bits must be set at *every* level for a user-writable page.
- **Forgetting `invlpg`.**

## Where you'll meet it

The paging lessons in the OS course, where the tests inspect your live page tables and check `invlpg` behaviour, and the virtual memory concepts it builds on.
