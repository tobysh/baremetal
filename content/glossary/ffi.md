---
related: symbol, callee-saved, pointer, undefined-behaviour, ownership
---
FFI, the foreign function interface, is how code in one language calls functions written in another. In practice it almost always means talking to C, because C's calling convention and data layout are the common language that every operating system and toolchain supports. Rust calls C libraries, Go calls C through cgo, and C can call Rust functions that pretend to be C.

## Calling C from Rust

```rust
use std::ffi::{CStr, CString};
use std::os::raw::{c_char, c_int};

extern "C" {
    fn strlen(s: *const c_char) -> usize;
    fn abs(x: c_int) -> c_int;
}

let s = CString::new("hello").unwrap();      // adds the NUL terminator
let n = unsafe { strlen(s.as_ptr()) };        // 5
```

Every call is `unsafe`: the compiler can't check what the C side does with your pointers.

## Calling Rust from C

```rust
#[no_mangle]
pub extern "C" fn add(a: i32, b: i32) -> i32 { a + b }
```

`#[no_mangle]` keeps the symbol name `add`; `extern "C"` uses the C calling convention. C declares `int32_t add(int32_t a, int32_t b);` and links against the Rust library.

## What has to match

- **Calling convention:** which registers carry arguments, who saves what. `extern "C"` selects the platform's C ABI.
- **Type sizes:** use `c_int`, `c_long`, `size_t`-equivalents (`usize`) or fixed-width types on both sides.
- **Struct layout:** Rust may reorder fields; `#[repr(C)]` gives C's layout.
- **Strings:** C strings are NUL-terminated bytes; Rust strings are UTF-8 with a length. Convert with `CString` and `CStr`.
- **Ownership:** decide which side allocates and which frees. Memory from C's `malloc` must go back to C's `free`, never to Rust's allocator, and vice versa.

## Making it safe

The usual approach is a thin `unsafe` layer that wraps every C function in a safe Rust API, checking pointers for null, converting errors to `Result`, and tying C resources to Rust types with `Drop`, so callers never touch raw pointers. Tools like `bindgen` generate the `extern` declarations from C headers.

## Panics and unwinding

A Rust panic must not unwind across a C frame; that's undefined behaviour. Catch it at the boundary with `std::panic::catch_unwind`, or use `extern "C-unwind"` deliberately.

## Common mistakes

- **Dangling C strings:** `CString::new(x).unwrap().as_ptr()` drops the `CString` at the end of the statement, leaving the pointer dangling. Keep the `CString` in a variable.
- **Freeing with the wrong allocator.**
- **Mismatched types**, such as Rust `i64` for a C `long` on Windows, where `long` is 32 bits.
- **Forgetting `#[repr(C)]`** on structs passed by pointer.

## Where you'll meet it

The Rust FFI course, the Rust bridge course, cgo in Go, and calling C test harnesses from assembly.
