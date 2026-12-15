---
related: stack, memory-leak, use-after-free, fragmentation, arena
---
The heap is the region of memory a program requests while it runs, for data whose size or lifetime isn't known in advance. Unlike stack memory, heap memory isn't released when a function returns: it stays until the program explicitly frees it (in C) or a garbage collector or ownership system decides it's no longer needed.

## Using it in C

```c
#include <stdlib.h>

int *make_squares(size_t n) {
    int *a = malloc(n * sizeof *a);   // ask for n ints
    if (!a) return NULL;              // malloc can fail
    for (size_t i = 0; i < n; i++) a[i] = (int)(i * i);
    return a;                         // still valid after we return
}

int *sq = make_squares(10);
// ... use sq ...
free(sq);                             // give it back exactly once
```

`calloc` allocates and zeroes, and checks the size multiplication for overflow. `realloc` grows or shrinks an allocation, possibly moving it.

## How an allocator works

`malloc` is ordinary library code. It gets big regions from the kernel (with `brk` or `mmap`) and carves them into blocks. Each block has a small header recording its size, and freed blocks go onto free lists to be reused. That bookkeeping lives right next to your data, which is why heap bugs corrupt the allocator itself.

## Heap or stack?

| | Stack | Heap |
|---|---|---|
| lifetime | until the function returns | until freed |
| size | fixed at compile time, small | decided at run time, large |
| speed | nearly free | a function call, some bookkeeping |
| who frees it | automatic | you (C), the compiler (Rust), the GC (Go) |

## In other languages

Rust's `Box`, `Vec` and `String` put data on the heap and free it when their owner goes out of scope. Go decides by *escape analysis*: a value that outlives its function is moved to the heap and the garbage collector frees it later.

## Common mistakes

- **Forgetting to free** leaks memory; **freeing twice** corrupts the allocator; **using after freeing** reads or writes memory that now belongs to something else. All three are covered in their own glossary entries.
- **Not checking for `NULL`.** Allocation can fail.
- **Writing past the end.** Heap overflows overwrite the next block's header.

## Where you'll meet it

The memory concepts lesson, `malloc`/`calloc`/`realloc` in C memory, the allocator course where you build your own, heap bugs in the C security course, and `Box` and `Vec` in Rust.
