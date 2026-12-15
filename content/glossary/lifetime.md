---
related: borrow, ownership, pointer, use-after-free, trait
---
A lifetime is how long a reference stays valid. Every reference in Rust has one, and the compiler checks that no reference is used after the value it points to has gone away. Most of the time lifetimes are inferred and invisible. You only write them, as annotations like `'a`, when the compiler can't work out how the lifetimes of a function's inputs and outputs relate.

## The problem they solve

```rust
let r;
{
    let x = 5;
    r = &x;        // error: `x` does not live long enough
}
println!("{r}");   // x has been dropped; r would dangle
```

In C this compiles and reads freed stack memory. Rust tracks that `x` lives only until the inner `}`, so a reference to it can't be used after that.

## When you need annotations

A function returning a reference must say which input it borrows from:

```rust
fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}
```

`'a` is a name for "some region of the program". The signature says: the result is valid for as long as **both** inputs are. The caller then can't use the result after either input is gone. Annotations don't change how long anything lives; they describe relationships so the compiler can check them.

## Elision rules

To keep code readable, Rust fills in lifetimes for common patterns:

1. Each reference parameter gets its own lifetime.
2. If there's exactly one input lifetime, the output gets it: `fn first_word(s: &str) -> &str` needs no annotation.
3. In methods, if one input is `&self` or `&mut self`, outputs get `self`'s lifetime.

You only write lifetimes when these rules don't determine the answer.

## Structs that hold references

A struct containing a reference must declare a lifetime, which says the struct can't outlive the data it borrows:

```rust
struct Token<'src> {
    text: &'src str,   // a slice of the source code, no copying
    line: u32,
}
```

Parsers and tokenizers use this to refer to the input without copying it.

## `'static`

`'static` means "valid for the whole program". String literals are `&'static str` because they live in the executable's read-only data. As a bound on a type (`T: 'static`), it means the type contains no short-lived references, which is required for data sent to a spawned thread.

## Common mistakes

- **Adding `'static` to silence an error.** It usually just moves the problem.
- **Thinking annotations extend a lifetime.** They only describe it.
- **Fighting the checker with references when ownership is simpler.** Returning an owned `String` is often the right answer.

## Where you'll meet it

The lifetime lessons in Rust traits, tokenizers in the Rust interpreter course, thread spawning in Rust concurrency, and the FFI course, where lifetimes stop at the C boundary.
