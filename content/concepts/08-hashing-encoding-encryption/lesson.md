---
title: Encoding, hashing and encryption
summary: Three things that look alike and do different jobs.
minutes: 20
difficulty: easy
tags: basics, concepts
id: concepts/hashing-encoding-encryption
mode: stdout
---
All three turn data into something unreadable-looking. They are not interchangeable.

| | Needs a key | Reversible | Used for |
|---|---|---|---|
| **Encoding** (hex, Base64) | No | Yes, by anyone | Carrying bytes as text |
| **Hashing** (SHA-256) | No | No | Checking data is unchanged |
| **Encryption** (AES) | Yes | Yes, with the key | Keeping data secret |

## Hashing

A **hash** is a short fixed-size fingerprint. The same input always gives the same result, and a small change gives a very different one. Passwords are stored as slow, salted hashes (scrypt, Argon2), never as plain text. A **salt** is random data that makes equal passwords hash differently.

An **HMAC** is a hash made with a secret key, proving who produced a message.

## Encoding is not security

```
"hi"  ->  hex  68 69   (anyone can turn this back)
```

Use well-tested libraries for real encryption rather than writing your own.

## Why a key makes the difference

Anyone who knows an encoding can undo it, because there is nothing secret in the method. Encryption is designed so that the method can be public and only the key is secret. The XOR in this exercise shows the idea of a key and nothing more: one repeated byte can be broken by trying all 256.
