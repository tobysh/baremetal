---
related: hmac, hash, salt, aead, nonce
---
Constant-time code takes the same amount of time to run whatever the values of its secret inputs. That matters because timing can be measured, sometimes across a network, and if the time depends on a secret, an attacker can learn the secret by watching how long operations take. This kind of leak is called a *timing side channel*.

## The classic leak

An ordinary comparison stops at the first difference:

```c
int naive_equal(const uint8_t *a, const uint8_t *b, size_t n) {
    for (size_t i = 0; i < n; i++)
        if (a[i] != b[i]) return 0;   // returns sooner the earlier they differ
    return 1;
}
```

Suppose a server checks an HMAC tag this way. An attacker sends tags starting with each possible first byte. The correct first byte makes the comparison run slightly longer, because it gets to the second byte. Repeat for byte 2, byte 3 and so on, and the attacker builds a valid tag byte by byte with a few thousand attempts per byte instead of 2²⁵⁶ guesses. The time differences are nanoseconds, but averaged over many requests they are measurable.

## The constant-time version

```c
int ct_equal(const uint8_t *a, const uint8_t *b, size_t n) {
    uint8_t diff = 0;
    for (size_t i = 0; i < n; i++)
        diff |= a[i] ^ b[i];          // always look at every byte
    return diff == 0;
}
```

It examines every byte whatever happens, and has no branch that depends on the data. In practice, use the library version, which also guards against the compiler "optimising" the loop back into an early exit: `CRYPTO_memcmp` (OpenSSL), `sodium_memcmp` (libsodium), `hmac.Equal` or `subtle.ConstantTimeCompare` (Go), and the `subtle` or `constant_time_eq` crates in Rust.

## The rules for constant-time code

When working with secret values, avoid:

- **branches on secrets** (`if (secret_bit) ...`), because the branch predictor and different code paths change the timing
- **array indexes derived from secrets** (`table[secret]`), because cache hits and misses differ, which is how cache-timing attacks on AES table lookups work
- **variable-time instructions** on secrets, such as division on many CPUs
- **early exits** of any kind

Instead, compute both outcomes and select between them with bit masks.

## What it applies to

Comparing MACs, tags, password hashes, API keys and session tokens; and all the internals of cryptographic code: key handling, modular arithmetic and table lookups.

## Common mistakes

- **`memcmp` or `==` on secrets.**
- **Leaking the length:** many functions are constant-time only for inputs of equal length. Compare fixed-size values, such as hashes of the inputs.
- **Trusting the compiler.** Optimisers can reintroduce branches; use vetted library functions.

## Where you'll meet it

The constant-time lesson in the crypto course, HMAC verification, password checks in web security, and secure comparisons in Go services.
