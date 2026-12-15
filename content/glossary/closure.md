---
related: iterator, trait, ownership, borrow, goroutine
---
A closure is a function that captures variables from the place where it was created. It can be stored in a variable, passed to another function and called later, still able to use those captured variables. Closures make code that customises behaviour, such as sorting by a key, filtering a list or running a callback, short and direct.

## In Rust

```rust
let threshold = 10;
let big = |x: &i32| *x > threshold;          // captures threshold
let v: Vec<i32> = vec![3, 12, 7, 20].into_iter().filter(big).collect();
// v == [12, 20]
```

Rust closures capture in the least demanding way they can: by shared reference, by mutable reference, or by value. Which one decides the closure's trait:

| Trait | The closure... | Can be called |
|---|---|---|
| `Fn` | only reads its captures | many times, even concurrently |
| `FnMut` | changes its captures | many times, one at a time |
| `FnOnce` | consumes a capture (moves it out) | once |

`move` forces capture by value, which is needed when the closure outlives the current scope, as when sent to another thread:

```rust
let name = String::from("worker");
std::thread::spawn(move || println!("{name} running"));
```

## In Go

Go's function literals are closures that capture variables by reference:

```go
func counter() func() int {
    n := 0
    return func() int { n++; return n }
}
next := counter()
next(); next()   // 1, then 2: n lives on inside the closure
```

The captured `n` is moved to the heap automatically because it outlives `counter`.

## Closures in C

C has no closures. The usual substitute is a function pointer plus a `void *` context argument that carries the "captured" data:

```c
void qsort_r(void *base, size_t n, size_t size,
             int (*cmp)(const void *, const void *, void *), void *ctx);
```

That's exactly what a closure is underneath: code plus captured environment.

## Common mistakes

- **Capturing a loop variable** in a goroutine or callback. Older Go versions shared one variable across all iterations; capture a copy if you're unsure. In Rust, use `move`.
- **Borrowing in a closure that outlives the data.** Use `move`, or clone what the closure needs.
- **Mutating through an `Fn` bound.** Ask for `FnMut` if the closure needs to change state.

## Where you'll meet it

Iterator adapters and sorting in the Rust foundations and traits courses, thread spawning in Rust concurrency, goroutines and handlers in Go, and callbacks across the Rust FFI boundary.
