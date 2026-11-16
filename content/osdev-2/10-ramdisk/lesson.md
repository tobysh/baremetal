---
title: A RAM Disk with Fixed Blocks
summary: Read and write bounded byte ranges on a memory-backed block device.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/ramdisk
mode: harness
---
A filesystem needs somewhere to keep its blocks. The kernel hides that "somewhere" behind a **block device** interface: read some bytes at an offset, write some bytes at an offset. A **RAM disk** implements the interface with an array in memory. The filesystem above it neither knows nor cares whether the bytes sit in RAM or on a spinning platter, which is exactly the separation that lets the same filesystem code run on a real disk driver later.

The device knows only three things: an offset, a length and a buffer. It does not know about files, names or permissions. This one is 512 bytes, initially zero, and every operation reports success or failure:

- `disk_read(offset, dst, len)` copies bytes from the disk into `dst`;
- `disk_write(offset, src, len)` copies bytes from `src` onto the disk;
- both return 0 on success and -1 if the range does not lie inside the disk.

## All or nothing

A request that goes partly past the end must **fail as a whole**, not copy the part that fits. Take a write of 8 bytes:

```
disk_write(500, "abcdefgh", 8)  -> 0    bytes 500..507, inside
disk_write(505, "abcdefgh", 8)  -> -1   would end at 513, past the end
```

After the second call the disk must be exactly as before, with no `abcde` in 505..509. This is why you **validate the whole range before copying any byte**. A device that applies half a request leaves the caller unable to tell what state the storage is in.

## The overflow trap

The obvious check is `offset + len <= 512`. It is wrong. `offset` and `len` are `size_t`, and the sum can **wrap around**: with `offset = 10` and `len = (size_t)-1` the sum is 9, which passes the check, and the copy then runs far outside the array. Kernel bounds checks on lengths that come from user programs are a classic source of exploitable bugs.

The safe form moves the arithmetic so nothing can overflow:

```c
if (offset > 512 || len > 512 - offset) return -1;
```

The first test guarantees `512 - offset` cannot go negative (an unsigned subtraction that wraps would be another bug), and the second compares `len` to the space that remains. Order matters: check `offset` **first**.

## The edges

`offset == 512` with `len == 0` is valid: an empty range at the very end of the disk is a legal "nothing to do" (the same way a loop can run zero times). `offset == 513` with `len == 0` is out of range and must fail. The buffers are guaranteed valid for `len` bytes and not to overlap the disk, so a plain loop copy is correct; the standard library is not available in the freestanding kernel anyway.

## What the model leaves out

Real block devices work in fixed-size sectors (512 bytes or 4 KiB) and read or write whole sectors, so the filesystem above handles partial-block updates. They also report errors partway, queue requests, and may complete them out of order. Keeping the interface to "offset, length, buffer" is what the next lessons build on.

## Your turn

Implement `disk_init`, `disk_read` and `disk_write` over the 512-byte array. Test the edges: the last byte, zero length at 512, one past the end, and a huge `len`.
