---
related: integer-overflow, use-after-free, buffer-overflow, pointer, compiler
---
Undefined behaviour (UB) is code whose result the language standard doesn't define at all. In C and C++ that means *anything* may happen: the program may crash, give a wrong answer, appear to work perfectly, or behave differently when you change compiler flags. Rust has UB too, but only inside `unsafe` code.

## Why the language allows it

UB is a deal between the language and the compiler. By declaring some situations impossible, C lets the compiler generate fast code without checks. For example, because signed overflow is undefined, the compiler may assume `i + 1 > i` always holds for an `int` and simplify loops accordingly.

## Common sources in C

| Behaviour | Example |
|---|---|
| out-of-bounds access | `a[10]` on a 10-element array |
| null or dangling dereference | `*p` after `free(p)` |
| signed integer overflow | `INT_MAX + 1` |
| uninitialised read | using a local before assigning it |
| shifting too far | `1 << 32` on a 32-bit int |
| modifying a string literal | `char *s = "hi"; s[0] = 'H';` |
| breaking aliasing rules | reading a `float` through an `int *` |

## Why "it works" proves nothing

The compiler reasons from the assumption that UB never happens, and that can remove code you wrote:

```c
int check(int *p) {
    int v = *p;          // dereference first...
    if (p == NULL)       // ...so the compiler concludes p can't be NULL
        return -1;       // and may delete this check
    return v;
}
```

The program might work at `-O0` and break at `-O2`, or work today and break on the next compiler version. Testing can't prove UB-containing code correct.

## Catching it

- Compile with `-Wall -Wextra` and read the warnings.
- **UndefinedBehaviorSanitizer** (`-fsanitize=undefined`) reports overflow, bad shifts and misaligned access at run time.
- **AddressSanitizer** (`-fsanitize=address`) catches out-of-bounds and use-after-free.
- **Valgrind** finds uninitialised reads and invalid accesses without recompiling.

## Common mistakes

- **Treating UB as "implementation-defined".** Implementation-defined behaviour (such as the size of `long`) is documented and consistent; UB is not.
- **Detecting overflow after it happens.** `if (a + b < a)` is meaningless for signed integers. Check before adding, or use `__builtin_add_overflow`.

## Where you'll meet it

The C memory and debugging courses, every bug in the C security course, the model-checking course, and `unsafe` Rust, where you take on the job of upholding the rules yourself.
