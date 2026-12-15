---
title: Decimal Conversion
summary: Turn a number into text with repeated division by 10, then reverse it; turn text into a number with multiply-by-10-and-add. The core of printf and atoi.
minutes: 50
difficulty: hard
tags: strings, arithmetic, loops
id: asm-intermediate/decimal-conversion
mode: harness
---
Inside the machine a number is a pattern of bits. On screen, in a file or in a network protocol it is often **text**: the characters `'1'`, `'2'`, `'0'`, `'3'`. Every `printf("%lu")` and every `atoi` converts between the two. Both directions are short loops built from tools you already have: `div` from [the division lesson](/learn/asm-intermediate/div-and-remainders), `lea` arithmetic, and the byte loads from [the extension lesson](/learn/asm-intermediate/sign-and-zero-extend).

## Characters are numbers too

A `char` holds an ASCII code. The ten digits have consecutive codes:

| Character | `'0'` | `'1'` | ... | `'9'` |
|---|---|---|---|---|
| Code | 48 (`0x30`) | 49 | ... | 57 (`0x39`) |

(C actually guarantees that the digits are consecutive in every character set, ASCII or not.) So converting between a digit's value and its character is one addition or subtraction: `'0' + 7` is `'7'`, and `'7' - '0'` is 7. GNU as understands character constants, so you can write `add dl, '0'` instead of `add dl, 48`.

## Number to text: why division gives the digits

Positional notation means `1203 = 1·1000 + 2·100 + 0·10 + 3`. Every term except the last is a multiple of 10. Dividing by 10 therefore gives the **last digit as the remainder**, and the quotient is the number with that digit removed:

```
1203 / 10 = 120  remainder 3
 120 / 10 =  12  remainder 0
  12 / 10 =   1  remainder 2
   1 / 10 =   0  remainder 1      stop: the quotient is 0
```

The digits come out **least significant first**: 3, 0, 2, 1. Text is read most significant first, so you either:

1. write the digits as they come and **reverse** them afterwards, or
2. write them **from the right end** of a buffer whose final length you know (or of a big enough scratch area) and copy them to the front later.

The loop must produce **at least one digit**, or 0 would become the empty string. So test the quotient at the **bottom** of the loop (a C `do { ... } while (v != 0);`), not at the top.

### What the loop does to the registers

In assembly each step is an unsigned `div` by a register holding 10. Two details matter:

- `div` uses `rdx:rax` as the dividend, so **`rdx` must be zeroed before every `div`**, not just the first one. After a `div`, `rdx` holds the previous remainder (0 to 9). That is smaller than the divisor, so there is no SIGFPE, just a silently wrong quotient.
- The remainder is in `rdx`, and its low byte `dl` is all you need to make a character.

Tracing `1203`, with the write cursor starting at the buffer:

| Step | `rax` before | `rax` after `div` | `rdx` | Byte written | Buffer so far |
|---|---|---|---|---|---|
| 1 | 1203 | 120 | 3 | `'3'` | `3` |
| 2 | 120 | 12 | 0 | `'0'` | `30` |
| 3 | 12 | 1 | 2 | `'2'` | `302` |
| 4 | 1 | 0 | 1 | `'1'` | `3021` |

Then add the NUL and reverse the four digits in place with two cursors that move toward each other, the technique from [the reverse-array lesson](/learn/asm-first-steps/reverse-array) but on bytes. Swapping two bytes means loading both into byte registers (`dl`, `r11b`, ...) and storing them crosswise. Stop when the cursors meet or cross. A single digit needs no swaps at all.

**How big can it get?** The largest `uint64_t` is 18446744073709551615, which has 20 digits, so a buffer of 21 bytes (with the NUL) is always enough.

## A worked example: hexadecimal, written from the right

Hex is easier than decimal because 16 is a power of two: the digits are just 4-bit groups. A shift and a mask replace `div`, and when the output has a **fixed width** you know where every digit goes, so you can fill the buffer from the right with no reversal:

```asm
.section .rodata
hexdigits:
    .ascii "0123456789abcdef"
.text
# void hex8(uint32_t v, char *buf): exactly 8 hex digits and a NUL
hex8:
    lea r8, [rip + hexdigits]        # address of the table (RIP-relative)
    mov byte ptr [rsi + 8], 0        # the NUL
    mov ecx, 8                       # digits left to write
.Lhex:
    mov eax, edi
    and eax, 15                      # lowest hex digit, 0..15
    movzx eax, byte ptr [r8 + rax]   # look up its character
    mov [rsi + rcx - 1], al          # positions 7, 6, ..., 0
    shr edi, 4                       # drop that digit
    dec ecx
    jnz .Lhex
    ret
```

`hex8(0xdeadbeef, buf)` produces `"deadbeef"`, and `hex8(0x2a, buf)` produces `"0000002a"`. Decimal output has no fixed width (you don't want `"00000000000000001203"`), which is why your task needs the reverse step or a scratch area.

The `[rip + hexdigits]` operand is new: it addresses data relative to the current instruction. It is how position-independent code reaches its constants.

## Text to number: Horner's method

Reading left to right, each new digit shifts everything read so far one decimal place up:

```
"1203":  0*10 + 1 = 1
         1*10 + 2 = 12
        12*10 + 0 = 120
       120*10 + 3 = 1203
```

That's `value = value * 10 + digit`, one step per character. Multiplying by 10 and adding the digit is two `lea`s, as in [the lea lesson](/learn/asm-intermediate/lea-arithmetic): `value*5` first, then `digit + (value*5)*2`.

### Recognising a digit with one comparison

A character is a digit when `'0' <= c <= '9'`. That's two comparisons, but subtracting `'0'` first collapses it into one **unsigned** comparison:

- a digit becomes 0 to 9,
- a character above `'9'` becomes 10 or more,
- a character below `'0'` becomes **negative**, which as an unsigned number is huge.

So `sub ecx, '0'` / `cmp ecx, 9` / `ja not_a_digit` rejects both sides. For `'/'` (47, just below `'0'`): 47 - 48 = -1 = `0xFFFFFFFF`, which is "above" 9.

Load the character with `movzx`, so that bytes from 128 up become 128 to 255 rather than negative numbers. The same subtraction and comparison then reject them as well.

Here's an unsigned parser with no sign handling:

```asm
# unsigned long parse_u(const char *s)
parse_u:
    xor eax, eax                # value = 0
.Lp:
    movzx ecx, byte ptr [rdi]   # next character
    sub ecx, '0'
    cmp ecx, 9
    ja .Lend                    # not a digit (this includes the NUL)
    lea rax, [rax + rax*4]      # value * 5
    lea rax, [rcx + rax*2]      # value * 10 + digit
    inc rdi
    jmp .Lp
.Lend:
    ret
```

Measured: `"1203"` gives 1203, `"42abc"` gives 42, `"/9"` and `""` give 0, and `"18446744073709551615"` gives the largest `uint64_t`. Note that `lea rax, [rcx + rax*2]` needs the digit as a full 64-bit register. `ecx` was written as a 32-bit register, so the top half of `rcx` is already zero.

### Signs

For a signed parser, look at the **first** character only. `'-'` (45) sets a "negative" flag, `'+'` (43) is skipped, and anything else is left for the digit loop. Then accumulate the digits as a non-negative number and negate the result at the end (`neg rax`) if the flag is set. A sign with no digits after it gives 0, which the loop handles naturally.

Accumulating and then negating even works for `"-9223372036854775808"`: the digits sum to 2^63, which wraps to `LONG_MIN` in 64 bits, and `neg` of `LONG_MIN` is `LONG_MIN` again.

## Common mistakes

- **`xor edx, edx` only once, before the loop.** The second `div` divides `rem·2^64 + q` and produces garbage; the `1203` test catches it.
- **A top-tested loop.** `0` becomes `""` and the length is 0 (`0 becomes "0"`).
- **Forgetting the NUL, or writing past it.** The test fills the buffer with `'Z'` first and checks that every byte after the NUL is still `'Z'`.
- **Reversing the NUL into the front.** Reverse only the digits.
- **Returning the length with the NUL counted**, or computing the length after the reverse loop has moved your cursors.
- **A signed digit check.** `jg` instead of `ja` lets `'/'` and other characters below `'0'` through as negative digits (`'/' (just below '0') is not a digit`).
- **Checking for `'-'` inside the digit loop**, so `"5-3"` gives a strange result. The sign may only come first.

## Your task

`u64_to_dec` writes the digits of an unsigned 64-bit number with repeated division, adds the NUL, puts the digits in the right order and returns how many there were. `parse_dec` is the parser above plus an optional leading sign. Both have edge cases at 0, at single digits and at the largest values, and all of them are tested.
