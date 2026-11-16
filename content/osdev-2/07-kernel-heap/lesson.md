---
title: A Small Kernel Heap
summary: Allocate aligned blocks from a fixed arena and coalesce neighbours on free.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/kernel-heap
mode: harness
---
Frames are 4096 bytes. A kernel needs thousands of much smaller objects: a task descriptor, a buffer of 40 bytes, a list node. Handing out a whole frame for each would waste almost all of it, so the kernel puts a **heap** on top of frames: it takes a region and carves variable-sized blocks out of it.

This lesson keeps the bookkeeping out of the arena to keep the logic visible. A fixed array of **descriptors** `{offset, length, busy}` describes the arena in address order, and the lengths always add up to the whole arena. The previous track built the same idea with headers inside the memory ([a free-list heap](/learn/c-allocators/free-list-heap)); the allocation rules here are the same ones.

## The rules

- **Round up to 8 bytes**, so every block start is aligned for any ordinary object.
- **First fit**: take the first free block that is big enough.
- **Split** that block when it is larger than needed, which needs one more descriptor. If the table is full (32 descriptors), the allocation **fails and changes nothing**.
- **Free** only the *start* of a live allocation. A pointer into the middle of a block, a second free, and an address outside the arena all return -1.
- **Coalesce**: when a block is freed, merge it with a free neighbour on each side. Without this, the arena splinters into many small blocks that can never serve a large request again.

## A trace

A 256-byte arena. Each block is `[offset + length, state]`, with `U` for used and `.` for free:

```
init           [0+256 .]
a = alloc(10)  [0+16 U] [16+240 .]                     10 rounds up to 16
b = alloc(30)  [0+16 U] [16+32 U] [48+208 .]            30 rounds up to 32
c = alloc(8)   [0+16 U] [16+32 U] [48+8 U] [56+200 .]
free(a)        [0+16 .] [16+32 U] [48+8 U] [56+200 .]   no free neighbour yet
free(c)        [0+16 .] [16+32 U] [48+208 .]            merges with the block after it
free(b)        [0+256 .]                                merges both sides: one block again
```

Freeing `b` last shows the two-sided merge: the block before it and the block after it are both free, so three descriptors become one. After that, `alloc(256)` succeeds again. `alloc(0)` and `alloc(257)` return `NULL`.

## Details that break implementations

- **Check `n > 256` before rounding.** For a huge `n`, `(n + 7) & ~7` overflows and wraps to a small number, so a request for almost `SIZE_MAX` bytes would "succeed". This is the same family of bug as `malloc(count * size)`.
- Keep the descriptors **in address order**, so a block's neighbours are the entries on either side of it. Splitting inserts into the array (shift the later entries up), and merging removes from it (shift them down).
- Merge with the **predecessor first or successor first, but handle both**, and remember that after merging with the predecessor your block's index has moved.

## What the model skips

A real kernel heap keeps headers in the memory itself, so metadata can be corrupted by an overflow, which is why production allocators add guard values. It also needs locking (the spinlock lesson comes later in this track), and it asks the frame allocator for more pages when the arena is full. None of that changes the splitting and merging you are writing.

## Your turn

Implement `heap_init`, `heap_alloc` and `heap_free` over the 32 descriptors. Print the descriptor table while you debug: it is the same picture as the trace.
