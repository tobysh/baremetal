---
related: address, struct, bit-mask, arena, page-table
---
Alignment means placing data at an address that is a multiple of some number, usually the data's own size. A 4-byte `int` is *aligned* if its address is a multiple of 4; an 8-byte `double` if its address is a multiple of 8. CPUs access aligned data most efficiently, and some instructions and hardware structures require it.

## Why hardware cares

Memory is fetched in fixed-size chunks (cache lines of 64 bytes on x86-64). An aligned 8-byte value always falls inside one chunk; a misaligned one can straddle two, costing an extra access. x86 tolerates misaligned access for ordinary loads, but:

- SSE instructions such as `movaps` fault on data not aligned to 16 bytes
- atomic operations that cross a cache line are very slow or not atomic at all
- many other architectures simply refuse misaligned loads
- page tables, the GDT and other CPU structures must be aligned exactly

## Padding in structs

The compiler inserts padding so every field is aligned:

```c
struct s {
    char  c;   // offset 0
               // 3 bytes padding
    int   i;   // offset 4
    char  d;   // offset 8
               // 7 bytes padding
    double x;  // offset 16
};             // sizeof = 24, not 14
```

Ordering fields from largest to smallest removes most padding: `double, int, char, char` fits in 16 bytes. `offsetof` and `_Alignof` show the real layout.

## Aligning addresses yourself

For a power-of-two alignment `a`:

```c
uintptr_t align_up(uintptr_t x, uintptr_t a)   { return (x + a - 1) & ~(a - 1); }
uintptr_t align_down(uintptr_t x, uintptr_t a) { return x & ~(a - 1); }
```

`align_up(13, 8)` is 16. Allocators use exactly this so every block they return is suitably aligned for any type; `malloc` guarantees 16 bytes on x86-64.

## Common mistakes

- **Casting a byte pointer to a wider type.** `*(uint32_t *)(buf + 1)` reads misaligned memory and is undefined behaviour in C. Copy with `memcpy` or assemble from bytes.
- **Assuming `sizeof` is the sum of field sizes.** Padding makes it larger, which matters when reading binary formats into structs.
- **Misaligned stacks in assembly.** `rsp` must be 16-byte aligned at each `call` on x86-64 Linux.

## Where you'll meet it

The alignment lessons in the allocator course, struct layout in C data, stack alignment in assembly, page and table alignment in the OS course, and `#[repr(C)]` layout in Rust FFI.
