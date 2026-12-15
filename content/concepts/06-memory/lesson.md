---
title: Memory, addresses, the stack and the heap
summary: Memory as numbered bytes, what an address and a pointer are, and the four regions where a running program keeps its data.
minutes: 14
difficulty: easy
tags: basics, concepts
id: concepts/memory
kind: theory
---
Every value a running program uses, from a loop counter to a whole image, has to live somewhere. This lesson gives you the plain picture of where, before later lessons make it precise.

## Memory is numbered bytes

**Memory** is a very long row of bytes. Each byte has a number, its **address**, counting up from 0. Think of a street with numbered houses, each holding one byte.

Bigger values take several bytes in a row. On x86-64 Linux, an `int` takes 4 bytes, a `long` 8, a `char` 1. A value's address is the address of its first byte.

```
address:  0x1000  0x1001  0x1002  0x1003 | 0x1004  0x1005  0x1006  0x1007
          [ int a ------------------- ] | [ int b ------------------- ]
```

An array puts its elements side by side, so the address of element `i` is:

```
address of element i = start + i * size of one element
```

For an `int` array starting at `0x1000`, element 2 is at `0x1000 + 2*4 = 0x1008`. The row of bytes is the same for every type. The type only tells the compiler how many bytes to use and how to read them.

<!-- check -->

## Pointers hold addresses

A **pointer** is a variable whose value is an address. In C:

```c
int x = 7;
int *p = &x;   /* &x means "the address of x"; p now holds it */
*p = 9;        /* *p means "the thing p points to": x is now 9 */
```

Suppose `x` sits at address `0x2000`. Then `p` holds the number `0x2000`. The pointer is itself a variable with its own address and its own storage, and on x86-64 it takes 8 bytes whatever it points to: `char *`, `int *` and `double *` are all 8 bytes.

Adding to a pointer moves by whole elements, not bytes. If `p` is an `int *` holding `0x2000`, then `p + 1` is `0x2004`, because one `int` is 4 bytes. That is why `p[i]` and `*(p + i)` mean the same as the formula above.

The special pointer value `NULL` means "points to nothing". Using it as an address is a bug, and on Linux the program is normally stopped with a segmentation fault.

<!-- check -->

## The four regions

A running program's memory is divided into regions, each for a kind of data:

```
+---------------------+
| Code and constants  |  the program's instructions and read-only data such as "hello"
+---------------------+
| Globals             |  variables declared outside functions, and `static` ones
+---------------------+
| Heap                |  blocks you request with malloc
+---------------------+
| Stack               |  local variables of the functions currently running
+---------------------+
```

Take one function:

```c
int visits = 0;                 /* globals */

void greet(void) {
    int n = 3;                  /* stack */
    char *name = malloc(20);    /* name is on the stack, the 20 bytes are on the heap */
    printf("hello\n");          /* the text "hello" is in the constants */
    free(name);
}
```

Note the split in the `malloc` line. The pointer variable `name` is a local, so it lives on the stack. The block it points to lives on the heap. The same applies in general: a variable and the thing it points to can be in different regions.

<!-- check -->

## How long each region lasts

The region decides how long a value lives, its **lifetime**:

| Region | Created | Ends |
|---|---|---|
| Code, constants, globals | when the program starts | when the program ends |
| Stack | when the function is called | when the function returns |
| Heap | when you call `malloc` | when you call `free` |

The stack is automatic: each call gets a **frame** for its locals and the place to return to, and returning discards it. That is neat, but it means a pointer to a local is useless after the function returns. The memory will be reused by the next call.

The stack has a fixed size, so recursion that never stops fills it: a *stack overflow*.

The heap is manual: a block lasts until you free it. That lets data outlive the function that made it, but you must free it exactly once. Forgetting leaks memory. Using a block after freeing it, or writing past its end (a *buffer overflow*), corrupts the program and is the root of many security flaws.

<!-- check -->

## Summary

- Memory is a row of numbered bytes; an address names one byte, and a multi-byte value starts at its first byte.
- Element `i` of an array is at `start + i * element size`.
- A pointer is a variable holding an address, 8 bytes on x86-64. `&` takes an address, `*` follows one, and `p + 1` moves by one element.
- Code, constants and globals last for the whole run, locals live on the stack until the function returns, and `malloc` blocks live on the heap until `free`.
- A variable and what it points to can sit in different regions.
