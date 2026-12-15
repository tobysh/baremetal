---
related: closure, iterator, lifetime, ownership, struct
---
A trait in Rust is a named set of methods that different types can implement. It describes a capability, such as "can be displayed", "can be compared" or "can be iterated", without saying anything about how a particular type does it. Traits are Rust's answer to interfaces in other languages, and they power both generic code and operator overloading.

## Defining and implementing

```rust
trait Shape {
    fn area(&self) -> f64;
    fn describe(&self) -> String {               // default method
        format!("a shape with area {:.1}", self.area())
    }
}

struct Circle { r: f64 }
struct Rect { w: f64, h: f64 }

impl Shape for Circle { fn area(&self) -> f64 { 3.14159 * self.r * self.r } }
impl Shape for Rect   { fn area(&self) -> f64 { self.w * self.h } }
```

## Two ways to use a trait

**Generics (static dispatch):** the compiler generates a separate copy of the function for each concrete type. It's as fast as hand-written code.

```rust
fn total_area<T: Shape>(shapes: &[T]) -> f64 {
    shapes.iter().map(|s| s.area()).sum()
}
```

**Trait objects (dynamic dispatch):** `dyn Shape` is "some type implementing Shape", chosen at run time. It's called through a table of function pointers (a *vtable*), which lets one collection hold different types:

```rust
let shapes: Vec<Box<dyn Shape>> = vec![Box::new(Circle { r: 1.0 }), Box::new(Rect { w: 2.0, h: 3.0 })];
for s in &shapes {
    println!("{}", s.describe());
}
```

## Traits you'll use constantly

| Trait | Gives you |
|---|---|
| `Debug`, `Display` | `{:?}` and `{}` formatting |
| `Clone`, `Copy` | duplication |
| `PartialEq`, `Eq`, `PartialOrd`, `Ord` | `==`, `<`, sorting |
| `Hash` | use as a `HashMap` key |
| `Iterator` | `for` loops and the adapter methods |
| `From`, `Into` | conversions, and `?` error conversion |
| `Drop` | clean-up when a value goes out of scope |
| `Send`, `Sync` | safe to move or share between threads |

Many can be generated with `#[derive(Debug, Clone, PartialEq)]`.

## In Go

Go's interfaces fill the same role but are satisfied *implicitly*: any type with the right methods implements the interface, with no `impl` block. Rust requires an explicit `impl`, and adds generics with trait bounds checked at compile time.

## Common mistakes

- **Using `dyn Trait` when generics would do**, paying for dynamic dispatch unnecessarily (or the reverse, bloating code with many generic copies).
- **The orphan rule:** you can only implement a trait for a type if you defined the trait or the type. Wrap foreign types in a *newtype* to get around it.
- **Calling methods without importing the trait.** Trait methods are only in scope when the trait is.

## Where you'll meet it

The trait lessons in Rust traits, `Iterator` and closures, `Send`/`Sync` in Rust concurrency, and the Rust interpreter course, where traits model values and nodes.
