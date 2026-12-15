---
related: hmac, salt, checksum, hash-table, constant-time
---
A hash function turns data of any size into a short, fixed-size value, called a hash, digest or fingerprint. The same input always gives the same hash, and a good hash function scatters inputs so that even a one-bit change produces a completely different output. Hashes are used everywhere: hash tables, checksums, file deduplication, digital signatures, password storage and Git commit IDs.

## Two families

**Non-cryptographic hashes** (FNV, MurmurHash, xxHash, SipHash) are built for speed and an even spread. They power hash tables and caches. They make no promise that someone can't find two inputs with the same hash on purpose.

**Cryptographic hashes** (SHA-256, SHA-3, BLAKE2/3) add security properties:

| Property | Meaning |
|---|---|
| preimage resistance | given a hash, you can't find any input that produces it |
| second-preimage resistance | given an input, you can't find a different one with the same hash |
| collision resistance | you can't find *any* two inputs with the same hash |

SHA-256 produces 256 bits (64 hex characters):

```
sha256("hello")  = 2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
sha256("hello.") = 1589999b0ca6ef8814283026a9f166d51c70a910671c3d44049755f07f2eb910
```

## Broken hashes

MD5 and SHA-1 are broken: practical collisions have been demonstrated, including two different PDF files with the same SHA-1. They still appear as non-security checksums, but must never be used for signatures, certificates or integrity against attackers.

## Hashing is not encryption

A hash can't be reversed to get the input back; there's no key. Encryption is reversible with the key. Encoding (Base64, hex) is reversible by anyone. Confusing these three is a common mistake.

## Hashing passwords

Never store passwords directly, but a plain SHA-256 isn't enough either: it's so fast that attackers test billions of guesses per second, and identical passwords give identical hashes. Password storage uses deliberately slow, *salted* functions: Argon2, scrypt or bcrypt.

## Hashes with secrets

A plain hash proves nothing about *who* made the data, because anyone can compute it. To authenticate a message you need a keyed construction: an HMAC.

## Common mistakes

- **Using MD5 or SHA-1 for security.**
- **Fast hashes for passwords.**
- **`hash(secret + message)` as a signature.** With SHA-256 it's vulnerable to length-extension attacks; use HMAC.
- **Comparing secret hashes with `==`**, which can leak timing; use a constant-time comparison.

## Where you'll meet it

The hashing concepts lesson, SHA-256 and salted hashing in the crypto course, hash tables in C data structures and Go, file identification in malware analysis, and checksums in storage.
