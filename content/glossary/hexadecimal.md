---
related: byte, bit, little-endian, ascii, base64
---
Hexadecimal, or hex, is base 16. It uses sixteen digits: 0 to 9 and then `a` to `f` for 10 to 15. Programmers use it because it lines up perfectly with binary: one hex digit is exactly four bits, so two hex digits are exactly one byte.

## Why not just decimal?

Decimal hides the bit pattern. Is 200 a round number in binary? You have to work it out. In hex it is `0xc8`, which splits into `c` = `1100` and `8` = `1000`, so the bits are `11001000` at a glance. Memory addresses, byte dumps, colour codes, machine code and hashes are all written in hex for this reason.

| Decimal | Binary | Hex |
|---|---|---|
| 0 | 0000 | 0 |
| 9 | 1001 | 9 |
| 10 | 1010 | a |
| 15 | 1111 | f |
| 255 | 1111 1111 | ff |
| 4096 | 0001 0000 0000 0000 | 1000 |

## Converting by hand

To read hex, multiply each digit by a power of 16: `0x2f` = 2 × 16 + 15 = 47. To write a byte in hex, split it into its high and low four bits (*nibbles*) and write each as one digit: 47 = `0010 1111` = `2f`.

In code, the prefix `0x` marks a hex literal in C, Rust, Go and most assemblers. `printf("%02x", b)` prints a byte as two lower-case hex digits, padding with a zero.

## A worked example: a hex dump

```
00000000  7f 45 4c 46 02 01 01 00  |.ELF....|
```

This is the first eight bytes of a Linux executable. `7f` is 127, then `45 4c 46` are the ASCII codes for `E`, `L`, `F`. Reading dumps like this is how you inspect file formats, packets and memory.

## Common mistakes

- **Forgetting the padding.** A byte of 5 must print as `05`, otherwise a sequence of bytes becomes ambiguous. Use `%02x`, `{:02x}` in Rust or `%02x` in Go.
- **Treating a hex string as the bytes.** The text `"ff"` is two bytes (the characters `f` and `f`); decoding it gives the one byte 255.
- **Mixing cases when comparing.** `0xFF` and `0xff` are the same number, but the strings `"FF"` and `"ff"` are not equal.

## Where you'll meet it

Almost everywhere at the low level: addresses in the debugger and assembly lessons, the hex encoding and decoding exercises in the crypto course, magic numbers in file formats, register dumps in the OS course and digest output from hash functions.
