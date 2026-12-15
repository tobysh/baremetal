---
related: unsigned, bit, integer-overflow, carry-flag, register
---
Two's complement is how virtually every modern computer stores signed integers. Positive numbers look exactly as they would unsigned, and negative numbers are arranged so that ordinary binary addition still gives the right answer. That means the CPU needs only one adder for both signed and unsigned arithmetic.

## The rule

In an *n*-bit two's complement number, the top bit is worth −2ⁿ⁻¹ instead of +2ⁿ⁻¹. Every other bit has its usual positive value. For 8 bits:

```
bit:     7    6   5   4   3   2   1   0
value: -128  64  32  16   8   4   2   1
```

So `11111111` = −128 + 127 = −1, and `10000000` = −128. The range is −128 to 127: one more negative value than positive.

## Negating a number

To get −x, flip every bit and add 1:

```
 5  = 00000101
flip  11111010
+1    11111011  = -5
```

Check it: 5 + (−5) = `00000101` + `11111011` = `1 00000000`. The carry falls off the top and leaves 0.

## Sign extension

Widening a signed value copies the top bit into the new high bits, so the number stays the same. The byte `11111011` (−5) becomes the 16-bit `11111111 11111011`, still −5. Widening an unsigned value fills with zeros instead. In x86 assembly these are two different instructions, `movsx` (sign-extend) and `movzx` (zero-extend), and choosing the wrong one is a classic bug.

## The awkward corner

The most negative value has no positive partner. Negating −128 in 8 bits gives −128 again, and `abs(INT_MIN)` overflows. In C, signed overflow is undefined behaviour, so code like `if (x + 1 < x)` to detect it can be optimised away entirely.

## Common mistakes

- **Shifting signed values right.** On x86 `>>` on a negative `int` copies the sign bit in (an *arithmetic* shift), so −8 >> 1 is −4, not a large positive number.
- **Extending with the wrong instruction.** Reading a signed byte with `movzx` turns −1 into 255.
- **Assuming overflow wraps in C.** It does in hardware, but the C compiler may assume it never happens.

## Where you'll meet it

The sign- and zero-extend lessons in intermediate assembly, overflow detection with the carry and overflow flags, the integer limits lessons, and the signed/unsigned bugs in the C security course.
