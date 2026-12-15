---
related: double-free, heap, pointer, ownership, undefined-behaviour
---
A use-after-free is a bug where a program keeps using heap memory after releasing it. The pointer still holds the old address, but that memory now belongs to the allocator, and it may already have been handed out again for something else. Reading it gives stale or unrelated data; writing it corrupts whatever lives there now.

## How it happens

```c
struct session *s = login(user);
...
logout(s);              // calls free(s)
...
if (s->is_admin)        // s is dangling: this reads freed memory
    show_admin_page();
```

The pointer `s` didn't change when the memory was freed; it is now a *dangling pointer*. Typical causes are:

- two parts of a program holding the same pointer, and one of them freeing it
- freeing an object in an error path, then continuing as if nothing happened
- a callback or event handler running after the object it refers to was destroyed
- returning a pointer into a buffer that is later `realloc`ed (which may move it)

## Why attackers love it

After `free`, the allocator readily reuses the block for the next allocation of a similar size. If an attacker can trigger that allocation with data they control, the stale pointer now reads their data. If the freed object held a function pointer or a vtable pointer, the program may call an address the attacker chose. Use-after-free is among the most common exploited bugs in browsers.

## Defences

- **Null the pointer after freeing:** `free(s); s = NULL;` turns later uses into an immediate crash instead of silent corruption (if every copy is cleared).
- **Clear ownership rules:** decide which part of the code owns each object and frees it. Document it.
- **Tools:** AddressSanitizer reports the use, the free and the allocation with stack traces.
- **Languages:** Rust's borrow checker refuses to compile code that uses a value after it is dropped. Go's garbage collector never frees memory that is still reachable.

## Common mistakes

- **Nulling only one copy.** Other pointers to the same block still dangle.
- **Using `realloc`'s old pointer.** After a successful `realloc` the old address may be invalid.
- **Iterating a list while freeing nodes.** Save `next` before freeing the current node.

## Where you'll meet it

The use-after-free lesson in the C security course, memory bugs in C memory and debugging, linked-list exercises, and the ownership and borrowing lessons in Rust that rule this bug out at compile time.
