---
related: packed-executable, static-analysis, xor, section, hash
---
Entropy measures how unpredictable, or random-looking, a sequence of bytes is. In security work it's usually *Shannon entropy* measured in bits per byte, from 0 (every byte the same) to 8 (every byte value equally likely, like random noise). Compressed and encrypted data sit close to 8; ordinary code and text sit well below. That makes entropy a quick, useful clue about what a block of data contains.

## The calculation

Count how often each of the 256 byte values appears, turn the counts into probabilities *p*, and sum:

```
H = − Σ p(b) × log₂ p(b)     over every byte value b that occurs
```

```c
double entropy(const uint8_t *p, size_t n) {
    if (n == 0) return 0.0;
    size_t count[256] = {0};
    for (size_t i = 0; i < n; i++) count[p[i]]++;
    double h = 0.0;
    for (int b = 0; b < 256; b++) {
        if (!count[b]) continue;
        double q = (double)count[b] / (double)n;
        h -= q * log2(q);
    }
    return h;    // bits per byte, 0.0 to 8.0
}
```

## Typical values

| Data | Bits per byte |
|---|---|
| a run of zero bytes | 0.0 |
| English text | about 4.0–5.0 |
| x86-64 machine code | about 5.5–6.5 |
| compressed (ZIP, PNG, JPEG) | about 7.5–8.0 |
| encrypted or random | very close to 8.0 |

## Why analysts care

Malware is often **packed**: its real code is compressed or encrypted and only restored in memory at run time, to hide it from antivirus signatures and analysts. Packing pushes entropy up. So an executable whose code section has entropy above about 7.2, combined with other hints such as few imports, odd section names, or a section that is both writable and executable, is very likely packed. Analysts compute entropy per section, or over a sliding window, to locate the encrypted payload inside a file.

## Its limits

- **High entropy isn't proof of malice.** Installers, games and legitimately compressed resources score high too.
- **Low entropy isn't proof of innocence.** Simple single-byte XOR keeps the byte distribution's shape, and some malware deliberately pads payloads with low-entropy data to stay under thresholds.
- **Small samples mislead.** 64 bytes can't show 256 different values, so entropy is capped at 6 bits per byte. Use windows of at least a few hundred bytes.

## Entropy of secrets

In cryptography the word also measures how hard something is to guess: a random 128-bit key has 128 bits of entropy, while a password chosen by a person has far less than its length suggests. Keys, salts and nonces must come from a cryptographically secure random generator, not from a timestamp or `rand()`.

## Where you'll meet it

The entropy lesson in malware analysis, packed executables and section analysis, compression in the Go courses, and random number generation in the crypto course.
