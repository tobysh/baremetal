---
related: flags, bit, xor, hexadecimal, alignment
---
A bit mask is a value whose bit pattern selects which bits of another value an operation should affect. You combine it with the data using a bitwise operator: AND to keep or test bits, OR to set them, XOR to flip them. Masks let you read and change parts of an integer without disturbing the rest.

## The three basic moves

```
value      1011 0110
mask       0000 1111

value & mask   0000 0110   keep only the masked bits (here: the low nibble)
value | mask   1011 1111   force the masked bits to 1
value ^ mask   1011 1001   flip the masked bits
value & ~mask  1011 0000   force the masked bits to 0
```

## Extracting a field

Many formats pack several small numbers into one integer. To read one, shift it down and mask off its width:

```c
// An RGB565 pixel: 5 bits red, 6 bits green, 5 bits blue.
uint16_t px = 0xF81F;              // magenta
unsigned r = (px >> 11) & 0x1F;    // 31
unsigned g = (px >> 5)  & 0x3F;    // 0
unsigned b =  px        & 0x1F;    // 31
```

A mask of *n* one-bits is `(1u << n) - 1`: `0x1F` for 5 bits, `0x3F` for 6.

## Alignment masks

Masks are also how low-level code rounds addresses. For a power-of-two alignment `a`, `x & ~(a - 1)` rounds down to a multiple of `a`, and `(x + a - 1) & ~(a - 1)` rounds up. Page-aligned addresses in the OS course are made this way with `a = 4096`.

## Masks in networks

An IPv4 *netmask* such as `255.255.255.0` is a bit mask too: AND it with an address to get the network part. `192.168.1.77 & 255.255.255.0` gives `192.168.1.0`.

## Common mistakes

- **Shifting after masking instead of before.** `(px & 0x1F) >> 11` is always 0. Shift the field down first, then mask.
- **Operator precedence in C.** `x & 0xF == 0` parses as `x & (0xF == 0)`. Always write `(x & 0xF) == 0`.
- **Using a signed type.** Masks with the top bit set behave strangely with signed shifts. Use unsigned types for bit work.

## Where you'll meet it

The bit mask lessons in C memory, permission and flag checks throughout Linux work, alignment in the allocator course, page-table manipulation in the OS course, and packed header fields in packet and executable parsing.
