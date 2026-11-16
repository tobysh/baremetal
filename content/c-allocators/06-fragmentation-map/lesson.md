---
title: Read a Fragmentation Map
summary: Render heap headers, allocated payloads and free payloads without changing heap state.
minutes: 40
difficulty: hard
id: c-allocators/fragmentation-map
---
"We have 200 bytes free and the request for 120 failed." Both statements can be true, and the reason is the most common surprise in allocator work: a request needs **one contiguous hole**, not a total. Free space split into many small holes is called **fragmentation**, and the best way to see it is to draw it.

## Drawing the heap

The teaching heap is a chain of blocks. Each block is a 16-byte header followed by a payload that is a multiple of 16 bytes. Draw it in 16-byte units, one character each:

- `H` for each header,
- `U` for each unit of **used** payload,
- `.` for each unit of **free** payload.

A fresh 128-byte heap is one free block with a 112-byte payload, so seven payload units:

```
H.......
```

Allocate 16 bytes. The block splits into a used block with one unit and a free remainder of 80 bytes (five units), and each block has its own header:

```
HUH.....
```

Now allocate 40 bytes. That rounds up to 48 (three units) and splits the remainder again:

```
HUHUUUH.
```

Free the **first** block. Its neighbour is in use, so nothing merges, and you can see a hole at the front that a 32-byte request could never use even though 16 + 16 bytes are free in total:

```
H.HUUUH.
```

Finally free the middle block. It merges with the free block after it and then with the free block before it (the coalescing from the earlier lessons), and the whole heap is one hole again:

```
H.......
```

Header overhead (every `H`) and free gaps (runs of `.`) are now visible separately, which a single "bytes free" number hides.

## Rules for the function

`heap_map(out, cap)` follows the same convention as `snprintf`:

- It **returns the length the full map needs**, not the number of characters it managed to write.
- With `cap > 0` it writes at most `cap - 1` characters and always ends with a NUL. With `cap == 0` it writes nothing at all, and `out` may then be `NULL`.
- It is a **read-only** view: it must not allocate, free or change a counter. Walk the blocks with `first_block()` and `next_block()`. Do **not** call `find_block`, because every search it does adds to `search_steps`, and a test will notice.

Truncation example: the map `HUHUUUH.` needs 8 characters. With `cap = 4` you write `HUH` and a NUL, and still return 8. That return value is how a caller learns that its buffer was too small.

## What the map is not

It draws this teaching heap only. It is not a view of a real process's memory, and real allocators keep their free lists and size classes in other structures (the next lesson builds one). A picture also hides what matters for performance, such as which holes your program is likely to ask for next.

## Your turn

The starter has the heap from the previous lessons and a stub `heap_map`. Write it as one pass over the blocks that counts every character it would emit and stores only the ones that fit.
