---
title: Enumerate Every Crash Point
summary: Replay prefixes of atomic block writes and identify inconsistent durable states.
minutes: 40
difficulty: hard
id: go-filesystems/crash-prefixes
---
A single "operation" in a filesystem is usually several disk writes: mark a block allocated, write the data, point the inode at it. Power can fail between any two of them. The question that matters is not "does it work when nothing goes wrong?" but **"is the disk consistent after a crash at every possible point?"** Testing by pulling the plug at random finds only the crashes you happen to get. You can instead enumerate all of them.

## The crash model

This lesson uses the simplest useful model. Writes are whole blocks, they become durable **in the order they were issued**, and a crash after `k` writes leaves exactly the first `k` of them. For `n` writes there are `n + 1` possible cuts: `k = 0` (nothing written) up to `k = n` (everything written). The model does not cover torn (half-written) blocks, reordering by the drive, or a volatile write cache. Those make real systems worse, which is why the guarantees here are an *upper bound* on what you get.

## The state and the safety rule

The state is a bitmap of allocated blocks and one inode pointer (`-1` means empty). Writes are either `bit` (set or clear a block's allocation bit) or `ptr` (replace the pointer). A cut is **unsafe** if the durable pointer names a block whose bit says *free*, because the allocator could give that block to someone else while the file still points at it.

Leaking is allowed: an allocated block with no pointer (an orphan) wastes space but harms nobody, and a later `fsck` can reclaim it.

## Two orderings of the same three writes

Start: block 0 allocated and pointed to, block 1 free. We want to move the file to block 1 and release block 0. Both orders use these three writes: `A` = clear bit 0, `P` = point at block 1, `B` = set bit 1.

**Order A, P, B** (release old, publish, allocate new):

| cut k | after | pointer names | state |
|---|---|---|---|
| 0 | nothing | block 0 (used) | safe |
| 1 | A | block 0 (**free**) | **unsafe** |
| 2 | A, P | block 1 (**free**) | **unsafe** |
| 3 | A, P, B | block 1 (used) | safe |

So `UnsafeCuts` returns `[1 2]`.

**Order B, P, A** (allocate new, publish, release old): the pointer always names an allocated block, so it returns `[]`. A crash after `B` leaks block 1, and a crash after `P` leaks block 0. Both are allowed.

The rule of thumb: **make something durable before anything points at it, and stop pointing at something before you free it.**

## Implementation notes

Copy the starting bitmap first so replay never changes the caller's `initial`. Check the state at cut 0 (before any write), then after each write. Return cuts in increasing order.

## Your turn

Implement `UnsafeCuts(initial, writes)`. Run the starter to see the first ordering above.
