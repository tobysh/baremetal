---
related: address, heap, stack, use-after-free, borrow
---
A pointer is a value that holds the memory address of something else. Instead of containing the data, it tells you *where* the data is. Pointers let functions change their caller's variables, let programs build structures whose size is only known at run time, and let large data be passed around without copying it.

## The two operators

In C, `&x` gives the address of `x`, and `*p` follows a pointer to the thing it points at:

```c
int x = 10;
int *p = &x;   // p holds the address of x
*p = 20;       // write through the pointer: x is now 20
printf("%p holds %d\n", (void *)p, *p);
```

The type `int *` says "pointer to an int". The pointer itself is just a 64-bit number on x86-64; the type tells the compiler how to interpret the memory it points at and how far `p + 1` should move (one `int`, four bytes).

## Why you need them

```c
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
swap(&x, &y);
```

C passes arguments by value, so a function only ever gets copies. Passing addresses lets `swap` reach back into the caller's variables. The same idea lets a function fill in a struct, return several results, or work on a large buffer in place.

## Pointer arithmetic and arrays

An array name used in an expression becomes a pointer to its first element, and `a[i]` means exactly `*(a + i)`. Adding to a pointer moves in units of the pointed-at type, which is how you walk through arrays and buffers.

## In other languages

- **Rust** has references (`&T`, `&mut T`) that the compiler checks: they can't be null, can't outlive their data and can't alias a mutable reference. Raw pointers (`*const T`) exist for `unsafe` code and FFI.
- **Go** has pointers (`*T`, `&x`) but no pointer arithmetic, and the garbage collector keeps pointed-at data alive.
- **Assembly** has no pointer type at all: an address is a number in a register, and `[rax]` reads the memory it names.

## Common mistakes

- **Dereferencing `NULL`.** It crashes with a segmentation fault (page 0 is deliberately unmapped). Check pointers that might be null.
- **Dangling pointers.** A pointer to a local variable is invalid after the function returns; a pointer to freed memory is invalid after `free`. Using either is undefined behaviour.
- **Forgetting the size in arithmetic.** `(char *)p + 4` moves four bytes; `(int *)p + 4` moves sixteen.

## Where you'll meet it

From the pointer lessons in C memory onwards: linked structures, allocators, string handling, `unsafe` and FFI in Rust, memory operands in assembly, and page-table walks in the OS course.
