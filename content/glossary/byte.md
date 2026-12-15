---
related: bit, hexadecimal, u8, ascii, address
---
A byte is eight bits treated as one unit. It is the smallest piece of memory that has its own address: a CPU can read or write a single byte, but not a single bit on its own. Everything a computer stores, from a number to a photo to the program itself, is ultimately a long row of bytes.

## What fits in a byte

Eight bits give 2⁸ = 256 different patterns. Read as an unsigned number they run from `00000000` (0) to `11111111` (255). Read as a signed number in two's complement they run from −128 to 127. The byte itself has no idea which reading you intend; the *type* your code uses decides.

Common ways a byte is interpreted:

- a small number (a C `uint8_t`, a Rust `u8`, a Go `byte`)
- one character of ASCII text, such as `'A'` = 65
- part of a larger value: a 32-bit integer is four bytes in a row
- raw data with no meaning of its own, such as one pixel channel or one byte of a compressed file

## Bytes as building blocks

Larger types are just several bytes side by side. A `uint32_t` occupies four consecutive addresses; the order those four bytes appear in memory is the machine's *endianness*. Sizes are almost always quoted in bytes: `sizeof(int)` is 4 on the machines these lessons use, a page of memory is 4096 bytes, and a kilobyte here means 1024 bytes.

## A worked example

```c
#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint8_t b = 250;
    b = b + 10;              // 260 does not fit: wraps to 260 - 256 = 4
    printf("%u\n", b);       // 4
    printf("%zu\n", sizeof(uint32_t)); // 4 bytes
}
```

The addition is done in a wider type, but storing the result back in a byte keeps only the low eight bits.

## Common mistakes

- **Assuming `char` is unsigned.** In C, plain `char` is signed on x86-64, so a byte of 200 read through `char` becomes −56. Use `unsigned char` or `uint8_t` for raw bytes.
- **Confusing bytes and characters.** In UTF-8, `é` takes two bytes and an emoji takes four. `strlen` counts bytes, not letters.
- **Mixing up bits and bytes in sizes.** Network speeds are quoted in bits per second (Mbit/s); file sizes in bytes. One byte per second is eight bits per second.

## Where you'll meet it

Every course. It is central in the first steps lessons on types, in C memory work (`malloc` sizes are in bytes), in assembly (`byte ptr`, `movzx`), in file-format and packet parsing, and in the crypto lessons where keys and hashes are handled as byte arrays.
