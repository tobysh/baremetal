---
related: borrow, lifetime, use-after-free, double-free, memory-leak
---
Ownership is Rust's core rule for managing memory without a garbage collector: every value has exactly one owner, and when the owner goes out of scope, the value is dropped (its memory freed and its resources released). The compiler enforces this at compile time, which rules out use-after-free, double frees and most memory leaks without any run-time cost.

## The three rules

1. Each value has a single owner (a variable, a struct field, a collection).
2. There is only one owner at a time.
3. When the owner goes out of scope, the value is dropped.

```rust
{
    let s = String::from("hello");   // s owns the heap buffer
    println!("{s}");
}                                    // s goes out of scope: buffer freed here
```

This is like C's `free`, but inserted automatically at exactly the right place.

## Moves

Assigning or passing an owned value *moves* it: ownership transfers and the old variable can no longer be used.

```rust
let a = String::from("data");
let b = a;              // ownership moves to b
// println!("{a}");     // error: borrow of moved value `a`
consume(b);             // moves again, into the function
// b is no longer usable here either
```

Because only one owner exists, only one place will ever free the value, so a double free is impossible. Because the compiler knows when ownership has moved away, using a freed value is impossible too.

Small types that are cheap to duplicate, such as integers, `bool` and `char`, implement `Copy` and are copied instead of moved. Other types can be duplicated explicitly with `.clone()`.

## Sharing without moving

Moving everything would be awkward, so Rust lets you **borrow**: take a reference (`&T` or `&mut T`) without taking ownership. For data that genuinely needs several owners, `Rc<T>` (single thread) and `Arc<T>` (across threads) count references and drop the value when the last one goes.

## RAII: not just memory

Dropping runs the type's `Drop` implementation, so ownership manages every resource: files close, locks unlock and sockets shut when their owner goes out of scope. C++ calls this pattern RAII (resource acquisition is initialisation).

```rust
{
    let guard = counter.lock().unwrap();   // lock acquired
    *guard += 1;
}                                          // guard dropped: lock released
```

## Common mistakes

- **Using a value after moving it.** Borrow it instead (`&value`), or clone if you really need two copies.
- **Cloning everything** to silence the compiler, which hides design problems and costs performance.
- **Expecting moves to copy memory.** A move of a `String` copies only its pointer, length and capacity; the heap data stays put.

## Where you'll meet it

The ownership lessons in Rust foundations, every Rust course after that, and the C memory bugs that ownership is designed to prevent.
