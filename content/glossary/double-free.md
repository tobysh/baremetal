---
related: use-after-free, heap, memory-leak, pointer, ownership
---
A double free is calling `free` twice on the same block of memory. The second call hands the allocator a block it already considers free, which corrupts its internal lists. The program might crash immediately, crash much later somewhere unrelated, or keep running with a corrupted heap that an attacker can exploit.

## How it happens

```c
char *buf = malloc(64);
if (parse(buf) < 0) {
    free(buf);
    goto fail;
}
...
fail:
    free(buf);   // already freed on the error path
```

Other common causes: two structures that both think they own the same pointer, a cleanup function called twice, or a copied struct where both copies free the same member.

## Why it corrupts the heap

Allocators keep freed blocks in linked lists, storing the "next" pointer inside the freed block itself. Freeing a block twice can put it on the list twice. Then two later `malloc` calls return the *same* address, so two unrelated objects share memory. Writing one overwrites the other, including the allocator's own pointers. Classic heap exploitation techniques build on exactly this.

Modern glibc detects the simplest cases and aborts with `free(): double free detected`, but it can't catch every pattern.

## Defences

- **Set the pointer to `NULL` after freeing it.** `free(NULL)` is defined to do nothing, so a second free becomes harmless:
  ```c
  free(buf);
  buf = NULL;
  ```
- **One owner per allocation.** Decide which function or struct frees each block, and make copies explicit.
- **A single cleanup path:** the `goto cleanup` pattern in C, where every resource is released in one place, avoids freeing in several branches.
- **AddressSanitizer** reports double frees precisely; Rust's ownership model makes them impossible in safe code because a value is dropped exactly once.

## Common mistakes

- **Freeing memory you didn't allocate**, such as a string literal or a stack array; it is just as bad.
- **Shallow copies of structs with pointer members**, then freeing both.
- **Relying on the allocator to catch it.** Detection is best-effort.

## Where you'll meet it

The double-free lesson in the C security course, cleanup patterns in C memory, allocator internals in the allocator course, and Rust's drop rules.
