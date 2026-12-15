---
related: nonce, hmac, constant-time, xor, hash
---
AEAD (authenticated encryption with associated data) is encryption that also detects tampering. It keeps a message secret *and* guarantees that nobody has changed it, in one operation. It can also protect extra data that must stay readable, such as a header, so that it can't be altered either. AES-GCM and ChaCha20-Poly1305 are the standard AEADs, and TLS 1.3 uses nothing else.

## Why encryption alone isn't enough

Plain encryption hides content but doesn't stop changes. With a stream cipher or CTR mode, flipping a bit in the ciphertext flips the same bit in the decrypted plaintext, so an attacker who knows the format can change "pay £10" to "pay £90" without knowing the key. Other modes leak through error messages (*padding oracle* attacks). Authentication has to be part of the design.

## The interface

Encrypting (*sealing*) takes:

- a **key** (secret)
- a **nonce** (unique per message under that key; not secret)
- the **plaintext** (to be encrypted)
- optional **associated data** (authenticated but sent in the clear)

and returns the ciphertext plus a short **tag** (usually 16 bytes). Decrypting (*opening*) takes the same key, nonce and associated data, and either returns the plaintext or **fails**, if anything was modified.

```go
block, _ := aes.NewCipher(key)          // 32-byte key: AES-256
aead, _ := cipher.NewGCM(block)

nonce := make([]byte, aead.NonceSize())
rand.Read(nonce)
header := []byte("msg-v1 user=42")       // associated data: readable, but tamper-proof
sealed := aead.Seal(nil, nonce, plaintext, header)

opened, err := aead.Open(nil, nonce, sealed, header)
if err != nil {
    // wrong key, wrong nonce, modified ciphertext, or modified header
}
```

## Associated data

Associated data is for context that mustn't be secret but must be bound to the message: a protocol version, a record number, a user ID, the routing headers of a packet. If an attacker swaps the ciphertext into a different context, the associated data no longer matches and decryption fails.

## The rules

1. **Never reuse a nonce** with the same key. With AES-GCM, a repeated nonce reveals the XOR of plaintexts and lets attackers forge tags.
2. **Treat a failed open as a hard failure.** Never use, log or return any part of the plaintext from a failed decryption.
3. **Don't build your own** from a cipher and a MAC unless you know exactly why; use the library's AEAD.

## Common mistakes

- **Ignoring the error from `Open`.**
- **Fixed or counter nonces that repeat** across restarts or senders.
- **Putting secrets in associated data**, which isn't encrypted.

## Where you'll meet it

The AEAD rules and nonce reuse lessons in the crypto course, TLS discussions in web security, and secure storage in Go services.
