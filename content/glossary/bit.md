---
related: byte, bit-mask, flags, hexadecimal, xor
---
A bit is a single binary digit: 0 or 1. It is the smallest unit of information a computer handles. Hardware represents it physically, as a voltage that is high or low or a tiny charge that is present or absent, and everything else is built by putting bits together.

## Counting with bits

A row of bits forms a binary number, where each position is worth twice the one to its right:

```
bit:     7   6   5   4   3   2   1   0
value: 128  64  32  16   8   4   2   1
```

So `0b00001011` is 8 + 2 + 1 = 11. Bit 0, on the right, is the *least significant bit* (LSB) because it adds the least. The leftmost is the *most significant bit* (MSB). With *n* bits there are 2ⁿ possible patterns, which is why 8 bits give 256 values and 32 bits give about 4.29 billion.

## Working with individual bits

Programs rarely deal with one bit on its own, because the smallest thing you can address is a byte. Instead you use bitwise operators on a whole integer and a *mask* that picks out the bits you care about:

| Goal | C, Rust, Go |
|---|---|
| test bit *n* | `(x >> n) & 1` |
| set bit *n* | `x \|= 1u << n` |
| clear bit *n* | `x &= ~(1u << n)` (Go: `x &^= 1 << n`) |
| flip bit *n* | `x ^= 1u << n` |

## A worked example

```c
unsigned x = 0b1010;          // 10
int third = (x >> 3) & 1;     // 1: bit 3 is set
x |= 1u << 0;                 // 0b1011 = 11
x &= ~(1u << 1);              // 0b1001 = 9
```

## Common mistakes

- **Counting from 1.** Bit numbering starts at 0. "Bit 3" is the fourth bit from the right, worth 8.
- **Shifting a signed 1 too far.** In C, `1 << 31` overflows a signed `int`, which is undefined behaviour. Write `1u << 31`, or `1ull << 40` for wider values.
- **Shifting by the full width.** Shifting a 32-bit value by 32 or more is undefined in C and masked to the low bits on x86, so it often does nothing at all.

## Where you'll meet it

Bit manipulation lessons in C memory, flag registers in assembly, page-table entries and interrupt masks in the OS development course, permission bits in Linux, and the XOR and rotation steps inside hash and cipher exercises.
