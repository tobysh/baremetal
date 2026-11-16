---
title: Capstone: Route Small Allocations
summary: Combine bounded small-object pools with a general heap and route frees by ownership.
minutes: 40
difficulty: hard
id: c-allocators/size-class-allocator
---
A general-purpose heap pays for its flexibility on every call: it searches a list, splits blocks, and writes a header. Programs allocate huge numbers of **small, same-sized objects** (list nodes, tokens, small buffers), and for those a much simpler structure is enough: a **pool**, an array of equal slots plus one flag per slot saying whether it is taken. Allocation is "find the lowest free slot", and free is "clear its flag". There is nothing to split or merge, so a pool cannot fragment.

Real allocators combine both ideas, which is what this lesson builds:

| Request size | Goes to | Slots |
|---|---|---|
| 1 to 16 bytes | small pool | eight 16-byte slots |
| 17 to 64 bytes | large pool | eight 64-byte slots |
| more than 64 bytes | the general heap | whatever fits |

If the pool a request prefers is **full**, the request falls back to the general heap. It does not spill into the other pool: a 12-byte request that finds the small pool full goes to `heap_alloc`, not to a 64-byte slot.

## Who owns this pointer?

The hard part is `free`. It receives only a pointer, so it has to work out which allocator the pointer came from:

```c
uintptr_t x = (uintptr_t)p;
uintptr_t start = (uintptr_t)&small_pool[0][0];
if (x >= start && x < start + 8 * 16) {
    size_t off = x - start;       // byte offset into the pool
    size_t slot = off / 16;       // which slot
    // off % 16 != 0 means "points into the middle of a slot": invalid
}
```

Comparing addresses as integers (`uintptr_t`) avoids ordering unrelated pointers, which is undefined behaviour in C. Three things can then be true of a pointer inside a pool:

- it is exactly a slot start and the slot's flag is set: free it (clear the flag, return 0);
- it is a slot start but the flag is clear: a **double free**, return `-1` and change nothing;
- it is inside a slot but not at its start: not something we ever returned, return `-1` and change nothing.

Pointers outside both pools go to `heap_free`, which already knows how to reject bad ones.

## A trace

Initialise, then `a = alloc(10)`, `b = alloc(10)`, `c = alloc(100)`:

- `a` is small slot 0 and `b` is small slot 1 (lowest free slot each time).
- `c` is too big for any pool, so the general heap serves it.

Now `free(a)` clears small slot 0. The next `alloc(16)` must return the **same address** as `a`, because slot 0 is the lowest free one. Freeing `a` a second time returns `-1`.

## What this model leaves out

Eight slots per class is tiny on purpose, so you can fill a pool in a test. The model is single-threaded, has no `realloc`, and does not match `malloc`'s guarantees. Real size-class allocators have many classes, keep free slots on lists instead of scanning flags, and give each thread its own caches. The idea you are practising is the routing: decide by size on the way in, decide by address on the way out.

## Your turn

The starter has the general heap and the pool arrays. Write `classes_init` (reset both sets of flags and initialise the heap), `classes_alloc` and `classes_free`. Pool memory must stay 16-byte aligned, and live allocations must keep their contents.
