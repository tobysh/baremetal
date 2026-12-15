---
related: alignment, pointer, trait, offset, header
---
A struct is a type that groups several named values, called fields or members, into one unit. Where an array holds many values of the same type, a struct holds a fixed set of values of possibly different types, so you can treat related data as a single thing.

## In C

```c
struct point {
    int x;
    int y;
};

struct point p = { .x = 3, .y = 4 };
p.x += 1;                      // dot for a struct value

struct point *pp = &p;
pp->y = 10;                    // arrow for a pointer: same as (*pp).y
```

`typedef struct { ... } Point;` lets you write `Point` instead of `struct point`. Structs are copied by value when assigned or passed, so large ones are usually passed by pointer.

## Layout in memory

Fields are stored in the order you declare them, with padding inserted to keep each one aligned. That makes structs useful for describing binary layouts, such as a file header, but you must account for padding and byte order:

```c
struct header {
    uint32_t magic;     // offset 0
    uint16_t version;   // offset 4
    uint16_t count;     // offset 6
};                      // 8 bytes, no padding here
```

`sizeof` gives the real size including padding, and `offsetof(struct header, count)` gives a field's position.

## In Rust and Go

```rust
struct Point { x: i32, y: i32 }
impl Point {
    fn len2(&self) -> i32 { self.x * self.x + self.y * self.y }
}
```

```go
type Point struct{ X, Y int }
func (p Point) Len2() int { return p.X*p.X + p.Y*p.Y }
```

Both attach methods to structs. Rust may reorder fields for a smaller layout unless you write `#[repr(C)]`, which you need when sharing structs with C. In Go, capitalised field names are exported from the package.

## Common mistakes

- **Reading binary data straight into a struct.** Padding, alignment and byte order can all differ from the file format. Parse field by field, or check `sizeof` and `offsetof` carefully.
- **Comparing structs with `memcmp`.** Padding bytes have unspecified contents.
- **Returning a pointer to a local struct.** It is gone after the function returns.

## Where you'll meet it

The first struct lessons in C data, header parsing in the security and Go format courses, `#[repr(C)]` in Rust FFI, and the OS course, where structs describe GDT entries, IDT gates and interrupt frames exactly as the CPU expects them.
