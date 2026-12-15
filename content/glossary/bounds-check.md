---
related: buffer-overflow, offset, buffer, parser, integer-overflow
---
A bounds check confirms that an index, offset or length stays inside the data before the program uses it. It is the single most important habit for writing code that handles input safely, and its absence is behind most buffer overflows.

## The basic check

```c
int get(const int *a, size_t len, size_t i) {
    if (i >= len) return -1;   // valid indexes are 0 .. len-1
    return a[i];
}
```

Note `>=`, not `>`: an index equal to the length is already one past the end.

## Checking a range

To check that `need` bytes starting at `off` fit inside a buffer of `len` bytes, write it so the check itself can't overflow:

```c
if (off > len || need > len - off) return ERR;   // safe
if (off + need > len) return ERR;                // can wrap around and pass!
```

If `off` is close to the maximum value, `off + need` wraps to a small number and the second version wrongly succeeds. Subtracting from `len` (after confirming `off <= len`) can't wrap.

## Who does it for you

- **C** checks nothing. Every array access and pointer dereference is trusted.
- **Rust** checks every slice index and panics on violation. Iterators and `get(i)` (which returns an `Option`) avoid the checks or the panic.
- **Go** checks every index and slice expression and panics on violation.
- **Assembly** checks nothing; the OS course's page tables provide the only coarse protection.

Panicking is far better than silently corrupting memory, but it is still a crash. For input-driven code, check explicitly and return an error.

## Where to check

Check at the boundary: where data enters (a parser, a system call, an API) and where an index is computed from untrusted values. Inside code that only ever receives already-validated data, extra checks are redundant, and compilers can often remove them.

## Common mistakes

- **Off-by-one:** `<=` instead of `<`, or forgetting the space for a NUL terminator.
- **Checking the wrong buffer:** comparing against the source's size when copying into a smaller destination.
- **Signed indexes:** a negative `int` passes `i < len` if the comparison is signed, then becomes a huge offset.
- **Checking after use.**

## Where you'll meet it

The off-by-one and unbounded-copy lessons in the C security course, every parser in the security and Go format courses, slices in Rust and Go, and the C data structures course.
