---
title: How numbers are stored
summary: Bits, bytes, binary and hexadecimal, and why a fixed number of bits means an int has limits.
minutes: 15
difficulty: easy
tags: binary, hexadecimal, integers
id: first-steps/how-numbers-are-stored
kind: theory
---
So far every `int` you have used just worked. Underneath, the computer stores each number as a pattern of on and off switches. Knowing that pattern explains why an `int` has a largest value, and it prepares you for the next lesson, which meets those limits in code.

## Bits and bytes

A **bit** is one switch with two states, written `0` and `1`. A **byte** is a group of 8 bits. With `n` bits you can make 2 x 2 x ... (n times) different patterns, so 2^n patterns in all.

| Bits | Patterns |
|---|---|
| 1 | 2 |
| 2 | 4 |
| 3 | 8 |
| 8 (one byte) | 256 |

The key point is that the number of bits is fixed when the variable is created. A 1-byte variable has exactly 256 patterns, so it can represent at most 256 different values. It cannot grow when it runs out.

<!-- check -->

## Binary place value

You already use place value in decimal: in `472` the 4 is worth 4 x 100, the 7 is 7 x 10 and the 2 is 2 x 1. Each place is worth ten times the one to its right.

**Binary** is the same idea with two as the base. Each place is worth twice the one to its right: 1, 2, 4, 8, 16, 32, 64, 128...

```text
place value:   8   4   2   1
bits:          1   1   0   1
               8 + 4 + 0 + 1 = 13
```

To convert binary to decimal, add up the place values where there is a `1`. To go the other way, find the largest place value that fits, write a `1`, subtract it and repeat. For 22: 16 fits (remainder 6), 8 does not, 4 fits (remainder 2), 2 fits (remainder 0). So 22 is `10110`.

In C source code you can write a binary number with a `0b` prefix (a common compiler extension that C23 standardises), for example `0b1101`.

<!-- check -->

## Hexadecimal

Long strings of bits are hard to read. **Hexadecimal** (hex) uses base 16 with the digits `0`-`9` and then `A`-`F` for ten to fifteen. In C, hex numbers start with `0x`.

The reason hex is popular is that one hex digit is exactly 4 bits, so you can convert each digit on its own:

```text
binary:   1100  1010
hex:         C     A      ->  0xCA
```

A byte is therefore always two hex digits, from `0x00` to `0xFF`. To get the decimal value use place values of 16: `0xCA` is 12 x 16 + 10 = 202.

A common misconception is that hex is a different kind of number. It is not. `0xCA`, `202` and `0b11001010` are the same number written three ways. The computer stores the same bits whichever way you wrote it in the source code.

<!-- check -->

## Limits, signed numbers and wrapping

An 8-bit **unsigned** variable holds 0 to 255. What happens at 255 + 1? The true answer, 256, needs a ninth bit that does not exist, so the extra bit is lost and the result **wraps** round to 0, like a car odometer rolling over. For unsigned types C guarantees this wrap-around.

To store negative numbers, most computers use **two's complement**. The top bit gets a negative place value. In 8 bits it is worth -128 instead of +128:

```text
place value:  -128  64  32  16   8   4   2   1
bits:            1   0   0   0   0   0   0   0   = -128
bits:            1   1   1   1   1   1   1   1   = -128+127 = -1
```

So 8 signed bits cover -128 to 127: still 256 patterns, split between negative and non-negative. A 32-bit `int` works the same way and covers -2147483648 to 2147483647, which is the limit you will see as `INT_MAX`. A 32-bit `unsigned int` covers 0 to 4294967295.

Overflow of a signed `int` is different from unsigned wrapping: the C standard leaves it undefined, so you must not rely on it wrapping. The next lesson shows what that looks like.

<!-- check -->

## Summary

- A bit is 0 or 1, a byte is 8 bits, and `n` bits give 2^n patterns.
- Binary place values double each step: 1, 2, 4, 8, 16...
- One hex digit is 4 bits, so a byte is two hex digits. `0x`, `0b` and decimal are only different ways of writing the same number.
- Variables have a fixed number of bits, so they have a fixed range.
- Unsigned types wrap round past their maximum. Signed overflow is undefined behaviour in C.
- Two's complement gives a 32-bit `int` the range -2147483648 to 2147483647.
