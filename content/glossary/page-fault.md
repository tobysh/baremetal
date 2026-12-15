---
related: page-table, virtual-memory, idt, interrupt, pointer
---
A page fault is the CPU exception (vector 14) raised when a memory access can't be completed through the page tables: the page isn't present, or it is present but the access isn't allowed, such as a write to a read-only page or a user-mode access to a kernel page. The kernel's page fault handler then decides what it means.

## Not always an error

Page faults are a normal, constant part of how an operating system works:

- **Demand paging:** a program's pages aren't loaded until first touched. The fault handler reads the page from the executable or swap, maps it and resumes the instruction.
- **Copy-on-write:** after `fork`, parent and child share pages marked read-only. The first write faults; the kernel copies the page and maps the copy writable.
- **Stack growth:** touching just below the stack faults, and the kernel extends it.
- **Lazy allocation:** `malloc` of a large block only reserves addresses; physical memory is assigned page by page as it's touched.

Only when the address is genuinely invalid does Linux deliver `SIGSEGV`: the familiar *segmentation fault*.

## What the CPU tells the handler

- **`cr2`** holds the faulting virtual address.
- **The error code** pushed on the stack describes the access:

| Bit | Set means |
|---|---|
| 0 (P) | the page was present (a protection violation); clear means not present |
| 1 (W) | the access was a write |
| 2 (U) | it happened in user mode |
| 3 (RSVD) | a reserved bit was set in an entry |
| 4 (I) | it was an instruction fetch |

```c
void page_fault_handler(struct frame *f) {
    uint64_t addr;
    __asm__ volatile ("mov %%cr2, %0" : "=r"(addr));
    bm_printf("page fault at %p (%s, %s, %s)\n", (void *)addr,
        f->err & 1 ? "protection" : "not present",
        f->err & 2 ? "write" : "read",
        f->err & 4 ? "user" : "kernel");
    halt();
}
```

The saved `rip` in the frame points at the faulting instruction, so returning with `iretq` retries it, which is exactly what you want after mapping the page.

## Null pointer dereferences

The OS course's boot code deliberately leaves page 0 unmapped. Any access through a null pointer, or a small offset from one, then faults immediately at an address near 0 instead of silently reading memory.

## Common mistakes

- **Returning without fixing the cause**, so the instruction faults again forever.
- **Faulting inside the fault handler**, often from a broken stack, which escalates to a double fault.
- **Reading `cr2` late.** Read it first; a nested fault overwrites it.

## Where you'll meet it

The paging and exception lessons in the OS course, segmentation faults in C debugging, copy-on-write after `fork` in Linux internals, and memory-mapped files.
