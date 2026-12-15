---
title: Stack, Heap and Lifetimes
summary: Where your data lives decides how long it lives, so learn the stack, the heap and static storage, and how to choose between them.
minutes: 12
difficulty: easy
tags: stack, heap, lifetimes
id: c-memory/stack-and-heap-lifetimes
kind: theory
---
Every object in a C program lives somewhere, and where it lives decides **when it is created and when it dies**. That span is its **lifetime**. Most memory bugs are really lifetime bugs: using something after it has died, or never letting go of something you no longer need. The next lessons use `malloc` and `free`, so it helps to see the whole picture first.

## The stack: automatic storage

Each function call gets a **stack frame** holding its parameters and local variables. Calling a function pushes a frame; returning pops it. The stack therefore grows and shrinks with the call chain, and you do nothing to manage it. This is why locals are called **automatic**.

```text
main()  calls  f()  calls  g()

top of stack ->  | g's frame: y        |
                 | f's frame: x, arr   |
                 | main's frame: n     |

g returns:       | f's frame: x, arr   |   (g's frame is gone)
                 | main's frame: n     |
```

Once a function returns, its frame is reused by the next call. The old values may still be sitting there for a moment, but they no longer belong to you.

<!-- check -->

## Dangling pointers

A common misconception is that a variable "still exists" because you kept its address. It does not.

```c
int *make(void) {
    int x = 7;
    return &x;      // x dies when make returns
}
```

The returned pointer is **dangling**: it points to memory whose lifetime has ended. Reading or writing through it is undefined behaviour. It may print 7, print garbage, or crash, and a different compiler setting can change which one you get.

The pointer value is fine to copy around. What is wrong is the object it refers to, which no longer exists.

<!-- check -->

## The heap: you control the lifetime

When data must outlive the function that creates it, ask for memory from the **heap** with `malloc`. It stays valid until you release it with `free`, however many function calls come and go in between.

```c
int *make(void) {
    int *p = malloc(sizeof *p);
    if (p == NULL) return NULL;
    *p = 7;
    return p;       // the caller now owns it and must free it
}
```

The price is that you are now responsible. Three bugs follow from getting it wrong:

- **Leak**: you lose the last pointer to a block without calling `free`. The memory stays reserved until the program ends.
- **Use after free**: you use a block after freeing it. The pointer is dangling, just like a stack pointer after return.
- **Double free**: you call `free` twice on the same block, which corrupts the allocator's bookkeeping.

<!-- check -->

## Static storage

A third kind lives for the entire run of the program: **static storage**. Global variables, and locals declared `static`, are created before `main` starts and last until the program exits. String literals such as `"hello"` also live there.

```c
int calls = 0;                 // static storage

void hit(void) {
    static int local_calls = 0;   // static storage, visible only in hit
    local_calls++;
}
```

Static data never dangles, but it is shared by every call, so it is awkward when you need a fresh copy each time.

<!-- check -->

## Choosing where data lives

Ask two questions. How long must it live? How big is it?

- Needed only inside this function, and a modest size: use a **local** (stack). It is fast and cleans itself up.
- Must outlive the function, or its size is only known at run time, or it is large: use the **heap**, and decide who calls `free`.
- One value for the whole program, such as a lookup table or a counter: use **static** storage.

The stack is small (often a few megabytes on Linux), so a huge local array can overflow it. The heap is limited mostly by available memory.

<!-- check -->

## Summary

- Locals live on the stack and die when the function returns.
- Returning the address of a local gives a dangling pointer.
- `malloc` memory lives until you `free` it. You decide, so you can leak it, use it after free, or free it twice.
- Globals, `static` locals and string literals live for the whole program.
- Choose by lifetime first, then size.
