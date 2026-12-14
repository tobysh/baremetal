---
title: The Internet Checksum
summary: Sum 16-bit words, fold the carries back in and invert. The checksum of IP, TCP and UDP is a tidy exercise in movzx, folding and odd-length tails.
minutes: 45
difficulty: medium
tags: networking, bit-manipulation, loops
id: asm-intermediate/internet-checksum
mode: harness
---
Every IPv4 packet header, and every TCP and UDP segment, carries a 16-bit **checksum**. The sender computes it over the data and stores it in the packet. The receiver recomputes it, and a mismatch means some bits were damaged on the way, so the packet is dropped. The algorithm is in RFC 1071, from 1988, and it runs billions of times a second across the Internet. It's a nice capstone because it combines `movzx` loads, wide accumulation, carries and an odd-length tail.

## The recipe

1. Read the data as a sequence of **16-bit words** and add them up.
2. **Fold** the sum: while anything is above bit 15, add the part above bit 15 back into the low 16 bits.
3. Take the bitwise **NOT** of the 16-bit result. That's the checksum.

If the length is odd, the last byte is padded with a zero byte to make a final word.

## One's-complement addition

Step 2 is the unusual part. Adding the carry back in at the bottom is called an **end-around carry**, and it is how addition works in *one's complement*, an old way of representing signed numbers. A single 16-bit one's-complement addition is "add, then add the carry back":

```
  0xFFFF
+ 0x0002
--------
 0x10001     17 bits: carry out of bit 15
→ 0x0001 + 1 = 0x0002
```

In assembly, "add the carry back" is literally `adc` from [the carry lesson](/learn/asm-intermediate/carry-and-multiword):

```asm
# uint16_t ones_add16(uint16_t a, uint16_t b)
ones_add16:
    mov eax, edi
    add ax, si          # 16-bit add: CF = carry out of bit 15
    adc ax, 0           # end-around carry
    movzx eax, ax
    ret
```

`ones_add16(0xFFFF, 2)` is 2, `ones_add16(0x8000, 0x8000)` is 1, and `ones_add16(0xFFFF, 0xFFFF)` is `0xFFFF`. This was checked against the fold formula for about 47 million input pairs. One `adc` is always enough: after the first carry the low part is at most `0xFFFE`, so adding 1 can't carry again.

### Why you can fold just once, at the end

Doing an `add`/`adc` per word works, but there's a better way. Since `0x10000 = 0xFFFF + 1`, a carry worth `0x10000` is worth exactly **1** if you work **modulo `0xFFFF`**. In other words, end-around-carry addition is ordinary addition modulo 65535. Splitting any number `s` as `s = hi·0x10000 + lo` gives

```
s ≡ hi·1 + lo   (mod 0xFFFF)
```

so the fold `lo + hi` keeps the value modulo 65535 the same, and makes the number smaller. You can therefore:

- add all the words into a **wide** register with ordinary `add`, ignoring carries out of bit 15 (they are just more high bits), and
- fold **once at the end**, repeating until nothing remains above bit 15.

A 64-bit accumulator can absorb more than 2^47 words of `0xFFFF` before it could overflow, far more than any packet. Folding a 64-bit value once can still leave something above bit 15 (the high part may be up to 48 bits wide), so the fold must be a **loop**: shift down, test for zero, add back.

`shr` is convenient here: with a non-zero count it sets ZF from its result, so `shr rdx, 16` followed by `jz` means "nothing above bit 15".

## Byte order: why the answer comes out right on a little-endian CPU

Network protocols are **big-endian**: the word `0x4500` is sent as the bytes `45 00`. An x86 CPU is **little-endian**, so `movzx edx, word ptr [rdi]` on the bytes `45 00` reads `0x0045`. Every word you add is therefore byte-swapped.

RFC 1071 points out the useful property: **the one's-complement sum of byte-swapped words is the byte-swapped sum**. The end-around carry makes it work. A carry out of the high byte wraps round into the low byte, exactly as a carry out of the low byte goes into the high byte, so the two halves are treated symmetrically. You can sum in whichever byte order the machine prefers, and the result comes out in the same order. Storing it back into memory with the same little-endian store puts the bytes in network order again, with no swapping anywhere.

Here's the IPv4 header that the tests use, with its checksum field zeroed:

```
45 00 00 73 00 00 40 00 40 11 00 00 c0 a8 00 01 c0 a8 00 c7
```

| | Big-endian words (as on paper) | Little-endian words (as `movzx` reads them) |
|---|---|---|
| Words | `4500 0073 0000 4000 4011 0000 c0a8 0001 c0a8 00c7` | `0045 7300 0000 0040 1140 0000 a8c0 0100 a8c0 c700` |
| Sum | `0x2479C` | `0x29E45` |
| Folded | `0x479E` | `0x9E47` |
| NOT | `0xB861` | `0x61B8` |

`0x61B8` stored little-endian is the bytes `B8 61`, which is exactly `0xB861` in network order. That's the textbook answer.

### Verifying

Put the checksum into the header and run the algorithm again. The sum now includes the NOT of everything else, and `x + ~x = 0xFFFF` in 16 bits, so the folded sum is `0xFFFF` and the final NOT gives **0**. A receiver checks for exactly that. The second IPv4 test inserts your checksum and expects 0.

## The odd byte

RFC 1071 pads an odd final byte with a zero **after** it in memory, so it becomes the *high* byte of a big-endian word. On a little-endian machine the byte at the lower address is the *low* byte of the word. So in this lesson the final byte is added as a value 0 to 255, zero-extended (`movzx edx, byte ptr [rdi]`). Be careful not to read a whole word there: that reads one byte past the end of the data and adds whatever it happens to be.

## Plan

| Register | Role |
|---|---|
| `rax` | 64-bit running sum |
| `rdi` | read cursor |
| `rsi` | bytes left |
| `rdx` | the current word, then scratch for the fold |

Main loop: while at least 2 bytes are left, load a word with `movzx`, add it, and advance the cursor and the count by 2. Then the optional odd byte. Then the fold loop. Finally NOT, keeping 16 bits.

`movzx edx, word ptr [rdi]` works at any address. x86 allows unaligned loads, so a buffer that starts at an odd address needs no special handling. Only `ax` matters for a `uint16_t` return value. Zero-extending it with `movzx eax, ax` after the `not` is cheap and keeps the full register tidy.

## Common mistakes

- **A 16-bit accumulator.** `add ax, dx` throws away every carry. `4096 bytes of 0xFF (many carries)` fails.
- **Folding once instead of looping.** A large sum may still have bits above 15 after one fold. The long-buffer tests catch it.
- **Reading a whole word for the odd byte.** The extra byte is whatever follows in memory. `every length 0..79` fails on odd lengths.
- **The odd byte in the high half** (`shl` by 8): that's the big-endian convention, the opposite of what you're reading in.
- **`sub rsi, 2` with only 1 byte left.** `rsi` wraps round to a huge number and the loop runs off the end. Compare before subtracting, unsigned.
- **Forgetting the NOT.** Every test fails, starting with the empty buffer, which must give `0xFFFF`.

## Your task

Implement `inet_checksum(data, len)`: sum the little-endian 16-bit words in a 64-bit register, add a final odd byte as a low byte, fold the carries until the sum fits in 16 bits, and return the one's complement. The tests cover every length from 0 to 79, unaligned buffers, buffers full of `0xFF` and the real IPv4 header above.
