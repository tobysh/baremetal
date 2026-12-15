---
related: heap, fragmentation, alignment, memory-leak, buffer
---
An arena (also called a bump allocator or region allocator) is a large block of memory that hands out pieces one after another and frees them all at once. Instead of tracking every allocation separately, it keeps a single offset into the block and "bumps" it forward for each request.

## How it works

```c
typedef struct { uint8_t *base; size_t cap, used; } Arena;

void *arena_alloc(Arena *a, size_t size, size_t align) {
    size_t start = (a->used + align - 1) & ~(align - 1);  // round up for alignment
    if (start > a->cap || size > a->cap - start) return NULL;
    a->used = start + size;
    return a->base + start;
}

void arena_reset(Arena *a) { a->used = 0; }  // "frees" everything at once
```

Allocation is a few arithmetic instructions. There is no per-object `free`: when the work is done, the whole arena is reset or released.

## Why it's useful

- **Speed:** far cheaper than `malloc`, which searches free lists and maintains headers.
- **No fragmentation:** allocations are packed tightly with no holes.
- **No leaks or double frees within the arena:** there is only one thing to free.
- **Good cache behaviour:** objects allocated together sit next to each other in memory.

## When it fits

Arenas work best when many objects share one lifetime:

- everything allocated while handling one web request, freed when the response is sent
- the syntax tree and temporary data of one compiler pass
- one frame of a game
- parsing a file into a structure that's discarded afterwards

They are a poor fit for objects with unrelated lifetimes, because one long-lived object keeps the whole arena alive.

## Common mistakes

- **Forgetting alignment.** Bumping by raw sizes misaligns later allocations. Round each start up as above.
- **Overflow in the bounds check.** Write `size > cap - start` rather than `start + size > cap`, which can wrap around.
- **Keeping pointers after a reset.** Every pointer from the arena becomes dangling at once.

## Where you'll meet it

The bump arena lesson in the allocator course, compiler and interpreter work in Rust (where arena crates are common), and request-scoped memory in server code.
