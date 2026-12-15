---
related: closure, trait, linked-list, borrow, recursion
---
An iterator is a value that produces a sequence of items one at a time. You ask it for the next item, it gives you one, and when the sequence is exhausted it says so. Loops, collection processing and streams of input are all built on this simple idea.

## In Rust

An iterator is any type implementing the `Iterator` trait, which needs just one method:

```rust
trait Iterator {
    type Item;
    fn next(&mut self) -> Option<Self::Item>;   // Some(item), or None when done
}
```

Every `for` loop uses it. And because the trait provides dozens of *adapter* methods, you can describe whole computations as a chain:

```rust
let total: u32 = words
    .iter()                          // iterate by reference
    .filter(|w| w.len() > 3)         // keep long words
    .map(|w| w.len() as u32)         // turn each into its length
    .sum();                          // consume the iterator
```

## Lazy by design

Adapters like `map` and `filter` do nothing on their own: they build a new iterator that will do the work when asked. Only a *consuming* method (`sum`, `collect`, `count`, `for_each`, a `for` loop) actually pulls items through. That means:

- infinite iterators are fine: `(1..).map(|n| n * n).take_while(|&sq| sq < 100)`
- no intermediate vectors are built
- the compiler usually turns the whole chain into one tight loop, as fast as hand-written indexing, often with bounds checks removed

## Writing your own

```rust
struct Countdown(u32);
impl Iterator for Countdown {
    type Item = u32;
    fn next(&mut self) -> Option<u32> {
        if self.0 == 0 { return None; }
        self.0 -= 1;
        Some(self.0 + 1)
    }
}
for n in Countdown(3) { println!("{n}"); }   // 3 2 1
```

## Three ways to iterate a collection

| Method | Yields | The collection afterwards |
|---|---|---|
| `.iter()` | `&T` | unchanged |
| `.iter_mut()` | `&mut T` | possibly modified |
| `.into_iter()` | `T` | consumed (moved) |

## In Go and C

Go's `for i, v := range slice` iterates built-in types, and Go 1.23 added *range-over-func* iterators (`iter.Seq`). C has no iterator abstraction: you write index loops, or walk pointers (`for (node *n = head; n; n = n->next)`), which is the same idea by hand.

## Common mistakes

- **Forgetting to consume.** `v.iter().map(f);` does nothing; the compiler warns that iterators are lazy.
- **Modifying a collection while iterating over it.** Rust's borrow checker forbids it; in C and Go it silently skips or repeats items.
- **Collecting just to iterate again.** Keep chaining instead.

## Where you'll meet it

Iterator lessons in Rust foundations and traits, the tokenizer in the Rust interpreter course, `range` in Go, and linked-list traversal in C data structures.
