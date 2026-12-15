---
related: page-table, page-fault, address, process, kernel
---
Virtual memory gives every process its own private view of memory, called its *address space*, which the CPU translates into real physical memory on the fly. Two processes can both use address `0x400000` and see entirely different data. Neither can see the other's memory, and neither needs to know where in RAM its data actually lives.

## What it makes possible

- **Isolation:** a process can only reach the physical memory mapped into its own page tables. A bug or attack in one program can't read or corrupt another's memory, or the kernel's.
- **Simplicity:** every program can be linked as if it had the whole address space to itself, starting at the same addresses.
- **Using more than you have:** pages not in use can be written to disk (*swap*) and brought back on demand.
- **Sharing:** the same physical pages can be mapped into many processes, so one copy of `libc` serves every program, and `fork` can share memory until someone writes to it.
- **Protection per page:** code can be read-only and executable, data writable but not executable, and kernel pages hidden from user mode.
- **Lazy allocation:** memory is reserved instantly and only backed by RAM when touched.

## How translation works

The address space is divided into pages (4 KiB on x86-64). The kernel keeps a page table per process describing which virtual pages map to which physical frames, with permissions. On a context switch it loads the new process's table into `cr3`. The MMU translates every access, caches results in the TLB, and raises a page fault when a translation is missing or not allowed.

```
process A: virtual 0x400000 ──┐
                              ├─→ page tables A ─→ physical 0x1a3000
process B: virtual 0x400000 ──┴─→ page tables B ─→ physical 0x7f2000
```

## The address space layout

On x86-64 Linux the lower half of the 48-bit space (up to `0x00007fffffffffff`) belongs to the process; the upper half belongs to the kernel and is mapped into every process but marked supervisor-only. Addresses in between are *non-canonical* and fault if used.

## In the OS course

The boot stub starts with the first gigabyte *identity-mapped* (virtual address = physical address) so the kernel can run immediately. You then build your own mappings: allocating frames, creating tables, mapping pages at chosen addresses, and handling the faults when something isn't mapped.

## Common misunderstandings

- **"Virtual memory means swap."** Swap is one feature built on it; isolation and mapping are the core.
- **"Pointers are physical addresses."** In user programs they never are.

## Where you'll meet it

The memory concepts lesson, the paging lessons in the OS course, `mmap` and `fork` in Linux internals, and memory layout discussions in the C security course.
