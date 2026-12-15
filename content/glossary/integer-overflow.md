---
related: unsigned, two-s-complement, undefined-behaviour, carry-flag, buffer-overflow
---
Integer overflow happens when the result of an arithmetic operation is too big (or too small) to fit in its type. The hardware keeps only the low bits, so the value wraps around to something unexpected. Depending on the language and type, that is either defined behaviour, a crash, or undefined behaviour.

## What actually happens

A 32-bit register can only hold 32 bits. Add 1 to 4,294,967,295 and the true answer needs 33 bits; the 33rd is dropped and you get 0. The CPU records what happened in flags: the **carry flag** for unsigned overflow and the **overflow flag** for signed overflow. Languages then decide what to do with that:

| Language | Unsigned | Signed |
|---|---|---|
| C | wraps (defined) | **undefined behaviour** |
| Rust | panics in debug, wraps in release | same |
| Go | wraps | wraps |

## Why it is dangerous

Overflow rarely crashes on its own. The danger is what the wrong number is used for next. The classic security bug is a size calculation:

```c
// count comes from the attacker
size_t bytes = count * sizeof(struct item);   // overflows to a small number
struct item *items = malloc(bytes);           // allocation is tiny
for (size_t i = 0; i < count; i++)
    items[i] = read_item();                   // writes far past the end
```

The overflow turned into a heap buffer overflow. Allocators such as `calloc` and `reallocarray` check this multiplication for you.

## Detecting it

```c
size_t bytes;
if (__builtin_mul_overflow(count, sizeof(struct item), &bytes)) return -1;
```

```rust
let bytes = count.checked_mul(size_of::<Item>()).ok_or(Error::TooBig)?;
```

In assembly you can test the flags directly: `jc` after an unsigned add, `jo` after a signed one.

## Common mistakes

- **Checking after the fact in C.** `if (a + b < a)` is fine for unsigned types but meaningless for signed ones: the compiler may assume signed overflow cannot happen and delete the test.
- **Trusting lengths from input.** Any arithmetic on a length that came from a file or packet needs a range check first.
- **Narrowing silently.** Converting a 64-bit size to a 32-bit `int` overflows without any arithmetic at all.

## Where you'll meet it

Overflow detection in intermediate assembly, the integer bug lessons in the C security course, `checked_*` arithmetic in Rust, and every parser that computes sizes from untrusted input.
