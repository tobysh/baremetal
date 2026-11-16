---
title: Review: File Offsets and Bounded Storage
summary: Combine bounded storage and descriptor offsets in a small file table.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/review-file-offsets
mode: harness
kind: review
---
This review adds no new idea. It combines two you have already built: the **bounds checks** of the [RAM disk](/learn/osdev-2/ramdisk) and the **state transitions** of the [pipe](/learn/osdev-2/pipes), applied to a small piece of the file API.

## Descriptors and offsets

A file descriptor is just a small integer. It names an **open file description**, a record the kernel keeps for each open, whose most important field is the **current offset**: where the next read starts. Reading advances it. That is why reading a file twice in a row returns different bytes, and why two independent `open` calls on the same file each have their own place.

In this model there is one 32-byte file whose bytes are `0, 1, 2, ..., 31` (so the value tells you the position it came from) and four descriptor slots, each `{open, offset}`. The file itself never changes.

```
open() -> 0                       slot 0 = offset 0
open() -> 1                       slot 1 = offset 0
read(0, 4)  -> 4 bytes 0,1,2,3     slot 0 offset is now 4
read(1, 2)  -> 2 bytes 0,1         slot 1 starts from its own offset 0
read(0, 4)  -> 4 bytes 4,5,6,7     slot 0 continues where it stopped
read(0, 100) -> 24 bytes 8..31     stops at the end of the file
read(0, 10) -> 0                   at EOF: no bytes, not an error
```

Reading never writes the file and never touches another descriptor's offset.

## The rules

- `open` picks the **lowest** free slot, starts its offset at 0 and returns its number, or -1 if all four are in use.
- `read(fd, dst, n)` returns the bytes transferred, which may be fewer than `n`: it stops at the end of the file. It advances only that descriptor's offset, by the amount actually read.
- A zero-length read on a valid descriptor returns 0. A negative or too-large descriptor, or one that is not open, returns -1.
- `close` returns 0 and frees the slot, or -1 for an invalid or closed descriptor (so closing twice fails the second time).
- After `close(0)`, the next `open` returns 0 again, **and its offset starts from 0**, not where the old descriptor stopped. Whatever state a slot had must be reset when it is reused.

## Where reviews like this go wrong

- Bounds-check the descriptor **before** indexing `fds[fd]`: `fd = -1` or `fd = 4` would read outside the array.
- Clamp the length first: `n = min(n, 32 - offset)`. This is the RAM disk's `len <= size - offset` check in a new place, with the difference that here an over-long read is **shortened** (reads may be short) instead of rejected.
- Advance the offset by the **actual** count, not the requested `n`.

## What real kernels add

Sharing: `dup` and `fork` make two descriptors point at the *same* open file description, so they share one offset, unlike two separate `open` calls here. They also check permissions, support writing and seeking, keep metadata and take locks. The table you are writing is the core that those features hang off.

## Your turn

Implement `files_init`, `file_open`, `file_read` and `file_close`. The hidden tests open several descriptors, exhaust and reuse slots, and read through EOF.
