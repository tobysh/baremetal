---
related: bit-mask, bit, packed-executable, hash, entropy
---
XOR, short for *exclusive or*, is a bitwise operation that outputs 1 when its two input bits differ and 0 when they are the same. It is written `^` in C, Rust and Go, and `xor` in x86 assembly. It has a property that makes it special: applying the same value twice gets you back where you started.

## The truth table

| a | b | a XOR b |
|---|---|---|
| 0 | 0 | 0 |
| 0 | 1 | 1 |
| 1 | 0 | 1 |
| 1 | 1 | 0 |

On whole bytes it works bit by bit: `0b1100 ^ 0b1010 = 0b0110`.

## The properties that matter

- `x ^ 0 = x`: XOR with zero changes nothing.
- `x ^ x = 0`: anything XORed with itself vanishes. This is why `xor eax, eax` is the standard way to zero a register in assembly: it's short and fast.
- `(x ^ k) ^ k = x`: XOR with a key twice restores the original. The same function both encodes and decodes.
- It is reversible and order doesn't matter, so XOR is used to mix values in hashes and checksums.

## XOR "encryption"

Because XOR with a key is its own inverse, it is the simplest possible cipher:

```c
void xor_buf(uint8_t *p, size_t n, const uint8_t *key, size_t klen) {
    for (size_t i = 0; i < n; i++) p[i] ^= key[i % klen];
}
```

Malware uses this constantly to hide strings and payloads from a casual scan. It is *not* real encryption with a repeating key: identical plaintext positions give identical ciphertext, and if you know or guess part of the plaintext you recover the key directly, since `plain ^ cipher = key`. The crypto course has you break exactly this.

With a truly random key as long as the message, used once, XOR becomes the one-time pad, which is unbreakable. Modern stream ciphers approximate that by XORing data with a keystream generated from a short key, which is why reusing a nonce with them is catastrophic.

## Common mistakes

- **Using `^` for powers.** In C, Rust and Go `2 ^ 3` is 1, not 8.
- **XOR-swap tricks.** `a ^= b; b ^= a; a ^= b;` fails when `a` and `b` are the same location (it zeroes it), and is no faster than a temporary.
- **Treating XOR obfuscation as security.** It only hides data from people who don't look.

## Where you'll meet it

Repeating-key XOR in the crypto course, XOR-packed payloads in malware analysis, `xor reg, reg` in every assembly course, and the mixing steps inside hash and checksum functions.
