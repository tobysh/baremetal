---
title: Physical Frame Allocation
summary: Track available physical page frames with a bitmap and reserve ranges safely.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/physical-frames
mode: harness
---
Before the kernel can give a process an address space it needs somewhere to put the page tables, and before it can map anything it needs **physical memory** to map. The kernel hands that memory out in fixed-size units called **frames** (4096 bytes here, the x86 page size). Something has to remember which frames are in use. That is the physical frame allocator, and its simplest form is a **bitmap**: one bit per frame.

- bit set: the frame is **unavailable**, either allocated or reserved (kernel image, hardware, holes);
- bit clear: the frame is free.

This lesson models 64 frames, so the whole bitmap is one `uint64_t`, `used`. Frame `i` starts at physical address `BASE + 4096 * i`.

## Why the pool starts at 0x100000

The allocator returns an address, and `0` means "no frame", the same job `NULL` does for pointers. A pool that began at address 0 could not tell "frame 0" from "out of memory", so the pool starts at 1 MiB (`0x100000`). Real kernels reserve low memory for other reasons too (the BIOS data area, legacy devices), and learn which ranges are usable from the bootloader's memory map. Discovering them is a separate job; here the caller hands you a known range.

## A trace

```
frame_init()            used = 0
frame_take()            -> 0x100000   (frame 0)
frame_take()            -> 0x101000   (frame 1)
frame_reserve(2, 3)     frames 2, 3, 4 marked unavailable
frame_take()            -> 0x105000   (lowest free is now frame 5)
frame_release(0x101000) -> 0          frame 1 free again
frame_take()            -> 0x101000   (lowest free address first)
frame_release(0x101008) -> -1         not 4 KiB aligned, state unchanged
frame_release(0x101000) -> 0, then -1 the second time (already free)
frame_release(BASE + 64*4096) -> -1   one past the pool
```

`frame_take` always returns the **lowest** free frame, which makes tests deterministic and keeps allocated memory packed at the bottom.

## Where the bugs hide

- **Overflow in `first + count`.** `frame_reserve(5, 0xFFFFFFFF)` computes `5 + 0xFFFFFFFF`, which wraps to 4 in 32-bit unsigned arithmetic and makes the loop do nothing (or the wrong thing). Check `first` against 64, then clamp `count` to `64 - first`. The reserved range is the **intersection** of the request with the pool: `reserve(60, 100)` marks only frames 60 to 63, and `reserve` with a first index beyond the pool does nothing. Reserving is **idempotent**: setting a bit twice changes nothing.
- **Shifting by 64.** `1ULL << 64` is undefined behaviour in C, not zero. Validate the index first.
- **Release validation order.** Check the range and the alignment *before* turning the address into a bit index, and refuse to free a frame that is already free: releasing twice would otherwise let two callers think they own the same memory.

## What the model skips

It assumes a single caller; a multiprocessor kernel needs a lock around the bitmap (later in this track). Scanning for a free bit is linear, so real allocators keep a free list or a hint, and they allocate runs of contiguous frames for DMA. Nothing here zeroes a frame either, and a frame that held another process's data must be cleared before it is handed to a new one.

## Your turn

Implement `frame_init`, `frame_reserve`, `frame_take` and `frame_release` over the 64-bit bitmap. The tests vary the ranges and exhaust the pool.
