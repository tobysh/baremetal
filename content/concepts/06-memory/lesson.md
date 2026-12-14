---
title: Memory, addresses, the stack and the heap
summary: Where a running program keeps its data.
minutes: 30
difficulty: easy
tags: basics, concepts
id: concepts/memory
mode: stdout
---
**Memory** is a very long row of bytes. Each byte has a number, its **address**. A **pointer** is a variable that holds an address.

## Where things live

| Area | Holds | Lifetime |
|---|---|---|
| Code | The instructions | The whole run |
| Globals | Variables declared outside functions | The whole run |
| Stack | Local variables and where to return to | Until the function returns |
| Heap | Memory you request with `malloc` | Until you `free` it |

## Example

```c
int *make(void) {
    int local = 5;                    /* stack */
    int *kept = malloc(sizeof *kept); /* heap  */
    if (kept) *kept = local;
    return kept;                      /* still valid after returning */
}
```

Returning `&local` would be a bug: that memory is reused once the function ends.

## Common mistakes

- **Buffer overflow:** writing past the end of a block.
- **Use after free:** using heap memory you already gave back.
- **Memory leak:** never giving it back.

Many security flaws start as one of these.

## How the stack works

Each function call pushes a **frame** holding its local variables and the place to return to. Returning pops it. The last call made is the first to finish, so a stack is enough to track them. It has a fixed size: recursion that never stops fills it, which is a **stack overflow**.
