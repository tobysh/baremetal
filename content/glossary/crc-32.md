---
related: checksum, hash, xor, u32, hmac
---
CRC-32 is a widely used 32-bit checksum. CRC stands for *cyclic redundancy check*. It treats the data as one enormous binary number, divides it by a fixed polynomial using arithmetic where addition is XOR, and keeps the 32-bit remainder. It is fast, simple in hardware and very good at catching the kinds of errors real channels produce.

## Where it's used

Ethernet frames, ZIP archives, gzip, PNG chunks, SATA, MPEG and many storage formats all carry CRC-32 (in variants with different polynomials; CRC-32C, used in iSCSI, ext4 and many databases, has a dedicated x86 instruction).

## How it is computed

The most common version (used by ZIP, gzip and PNG) works bit by bit like this:

```c
uint32_t crc32(const uint8_t *p, size_t n) {
    uint32_t crc = 0xFFFFFFFF;
    for (size_t i = 0; i < n; i++) {
        crc ^= p[i];
        for (int k = 0; k < 8; k++)
            crc = (crc >> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return ~crc;
}
```

`0xEDB88320` is the standard polynomial written in reversed bit order. Real implementations process a byte at a time with a 256-entry lookup table, or use hardware instructions. Go has `hash/crc32`, and Rust crates such as `crc32fast` do the same.

The CRC-32 of the ASCII string `"123456789"` is `0xCBF43926`, the standard test value for checking an implementation.

## What it's good at

A CRC-32 is guaranteed to detect every single-bit error, every two-bit error within a large distance, every odd number of flipped bits, and every burst of errors up to 32 bits long. Random corruption slips through with a probability of about 1 in 4 billion.

## What it's not

CRC-32 is *linear*: the CRC of `a XOR b` can be computed from the CRCs of `a` and `b`. That means anyone can modify data and fix up the CRC, or even choose data that produces any CRC they want, with a little algebra. It protects against accidents, not attackers. Use an HMAC or a signature when tampering matters.

## Common mistakes

- **Mixing variants.** Different polynomials, initial values, bit orders and final XORs give different results. Match the format's specification exactly.
- **Byte order when storing it.** ZIP stores it little-endian; PNG big-endian.
- **Using it to detect malicious changes.**

## Where you'll meet it

Section checksums in malware analysis, the compression course's archive formats, checksums in the Go database course, and Ethernet framing in networking.
