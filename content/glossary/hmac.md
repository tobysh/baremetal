---
related: hash, constant-time, aead, nonce, checksum
---
An HMAC (hash-based message authentication code) combines a cryptographic hash function with a secret key to produce a tag for a message. Anyone holding the key can check that the message hasn't been changed and that it was produced by someone who knows the key. Without the key, an attacker can't make a valid tag for any message, even after seeing many valid ones.

## What it gives you, and what it doesn't

- **Integrity:** any change to the message makes the tag fail to verify.
- **Authenticity:** only key holders could have produced it.
- **Not confidentiality:** the message itself is still readable. Encrypt as well if it's secret (or use an AEAD, which does both).
- **Not non-repudiation:** both sides share the key, so you can't prove to a third party which of you made the tag. Digital signatures do that.

## Why not just hash the key and message?

`sha256(key + message)` looks like it should work, but SHA-256 (like MD5 and SHA-1) is vulnerable to *length extension*: given the hash of `key + message`, an attacker can compute the hash of `key + message + padding + anything` without knowing the key. HMAC's structure, hashing twice with the key mixed in differently each time, closes that hole:

```
HMAC(K, m) = H((K ⊕ opad) ‖ H((K ⊕ ipad) ‖ m))
```

## Using it

```go
func sign(key, msg []byte) []byte {
    mac := hmac.New(sha256.New, key)
    mac.Write(msg)
    return mac.Sum(nil)
}

func verify(key, msg, tag []byte) bool {
    return hmac.Equal(sign(key, msg), tag)   // constant-time comparison
}
```

Rust has the `hmac` crate; OpenSSL and libsodium provide it for C.

## Where it's used

- **Signed cookies and tokens:** JWTs with `HS256` are HMAC-SHA256; session cookies are often HMAC-signed so the server can trust their contents.
- **Webhooks:** services such as GitHub and Stripe sign each request with an HMAC so your server can check it's genuine.
- **API request signing**, such as AWS Signature v4.
- **Key derivation:** HKDF and PBKDF2 are built from HMAC.

## Common mistakes

- **Comparing tags with `==` or `memcmp`.** They return early at the first difference, leaking through timing how many bytes matched, which lets an attacker forge a tag byte by byte. Use `hmac.Equal`, `CRYPTO_memcmp` or a constant-time crate.
- **Signing something other than what you verify**, such as a re-serialised JSON object whose key order changed.
- **Weak or reused keys.** Use at least 32 random bytes, and separate keys for separate purposes.
- **Forgetting replay protection.** A valid signed message can be resent; include a timestamp or nonce.

## Where you'll meet it

The HMAC lesson in the crypto course, constant-time comparison, signed tokens in the web security lessons, and webhook verification in Go services.
