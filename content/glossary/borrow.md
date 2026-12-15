---
related: ownership, lifetime, data-race, pointer, use-after-free
---
To borrow in Rust is to use a value through a reference without taking ownership of it. The owner keeps the value; the borrower gets temporary access. The compiler's *borrow checker* makes sure every borrow ends before the value is dropped, and that no one can change data while someone else is reading it.

## Two kinds of reference

```rust
fn length(s: &String) -> usize { s.len() }       // shared borrow: read only
fn shout(s: &mut String) { s.push_str("!"); }    // mutable borrow: can change it

let mut msg = String::from("hi");
let n = length(&msg);     // lend it out to read
shout(&mut msg);          // lend it out to change
println!("{msg} ({n})");  // msg is still ours: "hi!"
```

## The rule

At any moment, a value may have **either**:

- any number of shared references (`&T`), **or**
- exactly one mutable reference (`&mut T`),

but never both at once.

```rust
let mut v = vec![1, 2, 3];
let first = &v[0];        // shared borrow
v.push(4);                // error: cannot borrow `v` as mutable because it is also borrowed as immutable
println!("{first}");
```

That error isn't fussiness. `push` might reallocate the vector, which would leave `first` pointing into freed memory, the exact use-after-free bug that C would compile happily.

## Why the rule matters

- **No dangling references:** a borrow can't outlive the value it points to.
- **No iterator invalidation:** you can't modify a collection while iterating over it.
- **No data races:** a data race needs two threads accessing the same data with at least one writer. "Many readers or one writer" makes that impossible in safe code.

## Borrows end at their last use

Modern Rust (*non-lexical lifetimes*) ends a borrow at its last use, not at the end of the block, so this compiles:

```rust
let first = &v[0];
println!("{first}");   // last use of first
v.push(4);             // fine: the shared borrow is over
```

## When the rules are too strict

Some valid designs can't be expressed with compile-time borrows, such as a graph where nodes point to each other. Rust offers *interior mutability* types (`Cell`, `RefCell`, `Mutex`) that check the same rules at run time, and smart pointers like `Rc` for shared ownership.

## Common mistakes

- **Holding a reference across a mutation.** Copy out what you need first, or restructure the code.
- **Returning a reference to a local.** The local is dropped; return an owned value.
- **Reaching for `clone()` to escape every error**, instead of shortening the borrow.

## Where you'll meet it

The borrowing lessons in Rust foundations, collections and iterators, `&mut` across threads in Rust concurrency, and raw pointers in the Rust FFI course, where you take over the checks yourself.
