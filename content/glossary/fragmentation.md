---
related: heap, arena, alignment, virtual-memory, buffer
---
Fragmentation is wasted memory caused by the way blocks are allocated and freed. The total amount of free memory may be large, but if it is scattered in pieces too small or awkwardly placed to satisfy a request, the allocation still fails or needs more memory from the system.

## Two kinds

**External fragmentation** is free memory split into gaps *between* allocated blocks:

```
[A: used 16][free 8][B: used 32][free 8][C: used 16][free 8]
```

There are 24 free bytes in total, but a request for 16 fails because no single gap is that big. It builds up when blocks of different sizes are freed in an unpredictable order.

**Internal fragmentation** is wasted space *inside* allocated blocks. If an allocator only hands out sizes in powers of two, a request for 33 bytes gets a 64-byte block and 31 bytes are wasted. Headers and alignment padding add to it.

## How allocators fight it

- **Coalescing:** when a block is freed, merge it with free neighbours to rebuild bigger gaps.
- **Size classes:** keep separate pools for similar sizes so small, short-lived objects don't pepper the space between large ones.
- **Placement policy:** *first fit* takes the first gap big enough; *best fit* takes the smallest gap that fits, leaving larger gaps intact at the cost of searching.
- **Arenas:** allocate many objects with the same lifetime from one block and free them all together, so there are no holes at all.

## Virtual memory helps, but only partly

Paging means the *physical* memory behind a process doesn't have to be contiguous: the kernel can place each 4 KiB page anywhere. That removes external fragmentation of physical RAM for ordinary processes. Inside a process's own heap, fragmentation still happens, and kernels that need physically contiguous memory (for some devices) face it directly.

## Common mistakes

- **Measuring only total free memory.** The largest free block is what decides whether a request succeeds.
- **Long-lived and short-lived objects mixed together.** A few long-lived blocks left behind can pin otherwise empty regions.

## Where you'll meet it

The fragmentation map and free-list lessons in the allocator course, the arena allocator, and physical memory management in the OS course.
