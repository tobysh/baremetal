---
related: hexadecimal, ascii, byte, hash, xor
---
Base64 is a way of writing arbitrary bytes using only 64 safe text characters: `A–Z`, `a–z`, `0–9`, `+` and `/`, with `=` for padding. It lets binary data, such as images, keys and encrypted blobs, travel through systems that only handle text: email, JSON, URLs, HTTP headers and configuration files. It is an **encoding**, not encryption: anyone can decode it.

## How it works

Base64 takes the input 3 bytes (24 bits) at a time and splits them into four 6-bit groups. Each 6-bit value (0–63) picks one character from the alphabet.

```
text:     M        a        n
bytes:    01001101 01100001 01101110
6-bit:    010011 010110 000101 101110
values:   19     22     5      46
base64:   T      W      F      u        → "TWFu"
```

So every 3 bytes become 4 characters, a 33% size increase.

## Padding

When the input length isn't a multiple of 3, the last group is padded with zero bits and `=` marks how many bytes were missing:

| Input | Output |
|---|---|
| `Man` (3 bytes) | `TWFu` |
| `Ma` (2 bytes) | `TWE=` |
| `M` (1 byte) | `TQ==` |

## Variants

- **Standard** (RFC 4648): `+` and `/`, with padding.
- **URL-safe:** `-` and `_` instead of `+` and `/`, often without padding, so it can go in URLs and file names. JWTs use it.
- **MIME:** standard Base64 with line breaks every 76 characters, used in email.

Decoding with the wrong variant fails or gives wrong bytes, so check which one a format uses.

## In code

```go
enc := base64.StdEncoding.EncodeToString([]byte("hi!"))   // "aGkh"
raw, err := base64.StdEncoding.DecodeString(enc)
url := base64.RawURLEncoding.EncodeToString(token)       // URL-safe, no padding
```

Writing an encoder yourself is a good bit-manipulation exercise: shift and mask to pull out each 6-bit group, and handle the final partial group.

## Base64 in security

Because it looks like scrambled text, Base64 is constantly mistaken for protection. It provides none. Attackers and malware use it to *obfuscate*: a PowerShell command passed with `-EncodedCommand`, or a Base64 payload in a script, hides its content from a quick glance and from naive keyword filters. Defenders decode it as a matter of routine.

## Common mistakes

- **Treating it as encryption** for passwords or secrets.
- **Mixing variants** (standard versus URL-safe, padded versus unpadded).
- **Forgetting the size increase** when setting limits.
- **Not handling decode errors** on untrusted input.

## Where you'll meet it

The Base64 lesson in the crypto course, tokens and data URLs in web security, encoded commands in malware analysis and fileless malware, and data formats in Go.
