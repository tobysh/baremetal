---
related: two-s-complement, integer-overflow, u32, undefined-behaviour, bounds-check
---
An unsigned integer type can only hold zero and positive numbers. By giving up negative values it gets twice the positive range of a signed type of the same size: an unsigned 8-bit value runs from 0 to 255, where a signed one runs from −128 to 127.

## How it differs from signed

The bits are the same; only the interpretation changes. In an unsigned type every bit counts upwards (bit 7 is worth +128). In a signed two's complement type the top bit counts as a large *negative* value (bit 7 is worth −128). So the byte `11111111` is 255 unsigned and −1 signed.

## Wrapping

When unsigned arithmetic goes past either end, it wraps around modulo 2ⁿ, like a car odometer:

```c
unsigned int x = 0;
x = x - 1;          // 4294967295, not -1
unsigned char c = 255;
c = c + 1;          // 0
```

C guarantees this wrapping for unsigned types, which is why hash and checksum code uses them. Go also wraps. Rust panics on overflow in debug builds and wraps in release builds, so it asks you to choose explicitly with `wrapping_sub`, `checked_sub` or `saturating_sub`.

## The trap: mixing signed and unsigned

C's *usual arithmetic conversions* turn a signed value into unsigned when the two meet in an expression of the same size. This produces some of the most famous C bugs:

```c
int len = -1;
if (len < sizeof(buf)) {   // sizeof is unsigned: -1 becomes huge, test is false
    ...
}
size_t n = strlen(s);
for (size_t i = n - 1; i >= 0; i--)  // i >= 0 is always true: loops forever when it wraps
    ...
```

The security courses show how an attacker turns this into a buffer overflow: a negative length passes a signed check, then is used as an enormous unsigned size in `memcpy`.

## Common mistakes

- **Counting down with an unsigned index.** `i >= 0` never fails. Loop `for (size_t i = n; i-- > 0; )` instead.
- **Subtracting sizes.** `a - b` with `a < b` wraps to a huge number rather than going negative. Compare first.
- **Comparing signed and unsigned.** Turn on `-Wall -Wextra` (`-Wsign-compare`) so the compiler warns you.

## Where you'll meet it

The integer limits lessons, the signed/unsigned bug lessons in the C security course, `size_t` throughout C, `usize` for indexing in Rust, and wrapping arithmetic in hashing and checksum exercises.
