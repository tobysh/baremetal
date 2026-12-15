---
related: aead, salt, xor, hmac, constant-time
---
A nonce (a "number used once") is a value that must never be repeated with the same key. Many encryption schemes take one as an input alongside the key, so that encrypting the same message twice gives different ciphertexts. The scheme's security depends entirely on that "once": reuse a nonce with the same key and the protection can collapse completely.

## Why encryption needs one

If encryption were deterministic, identical messages would produce identical ciphertexts, and an observer would learn when you repeat yourself ("ATTACK AT DAWN" twice). Mixing in a fresh nonce for each message makes every encryption unique. The nonce isn't secret: it's sent in the clear alongside the ciphertext, because the receiver needs it to decrypt.

## What happens when it's reused

Stream ciphers and modes like AES-CTR and ChaCha20 work by generating a keystream from the key and nonce and XORing it with the message. Reuse the nonce and you reuse the keystream:

```
c1 = p1 ⊕ keystream
c2 = p2 ⊕ keystream
c1 ⊕ c2 = p1 ⊕ p2        ← the keystream cancels out
```

The attacker now has the XOR of the two plaintexts, which is often enough to recover both, and knowing one plaintext reveals the other immediately. With AES-GCM it's even worse: a repeated nonce also leaks the authentication key, letting attackers forge messages. Real systems have been broken this way, including WEP Wi-Fi and the KRACK attack on WPA2.

## Choosing nonces safely

- **Counters:** start at 0 and increment per message. Never repeats, but the counter must survive restarts and must never be shared by two senders using the same key.
- **Random nonces:** simple and stateless, but only safe if the nonce is long enough that collisions are negligible. 96-bit nonces (AES-GCM) are fine for a few billion messages per key; XChaCha20's 192-bit nonce makes random choice safe essentially forever.
- **Rotate keys** before the nonce space runs low.

```go
nonce := make([]byte, aead.NonceSize())
if _, err := rand.Read(nonce); err != nil { return err }
ciphertext := aead.Seal(nonce, nonce, plaintext, nil)   // prepend the nonce to the output
```

## Nonces outside encryption

The same idea protects against *replay*: a server issues a random nonce, the client includes it in a signed or HMACed response, and the server accepts each nonce only once. Login challenges, OAuth flows and Content Security Policy script nonces all use this.

## Common mistakes

- **A fixed or zero nonce** "because it's only for testing" that reaches production.
- **Counters that reset** when a process restarts.
- **Short random nonces** with many messages per key.
- **Confusing nonces with salts or keys.** A nonce must be unique, not secret.

## Where you'll meet it

The nonce reuse and AEAD lessons in the crypto course, repeating-key XOR, replay protection in web security, and protocol design in Go.
