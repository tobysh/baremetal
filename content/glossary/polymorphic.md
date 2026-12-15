---
related: metamorphic, packed-executable, xor, entropy, static-analysis
---
Polymorphic code changes its appearance every time it spreads or is generated, while keeping exactly the same behaviour. Each copy is encrypted or encoded differently, with a different decryption routine, so no fixed sequence of bytes appears in every copy, and simple antivirus signatures that look for one can't match them all.

## How it works

A polymorphic sample has two parts:

1. an **encrypted body**: the real malicious code, encrypted with a key that changes for each copy
2. a **decryptor stub** that decrypts the body in memory and runs it

The trick is that the stub changes too. A *polymorphic engine* (or *mutation engine*) generates a new, functionally equivalent decryptor for each copy, by:

- using different registers for the same job
- reordering independent instructions
- inserting junk instructions that do nothing (`nop`, `xchg eax, eax`, adding then subtracting the same value)
- replacing instructions with equivalents (`xor eax, eax` versus `sub eax, eax` versus `mov eax, 0`)
- choosing different encryption keys and simple algorithms

The result: two copies may share no long byte sequence at all.

## How it's detected anyway

Polymorphism defeats *byte signatures*, but the malicious body is identical once decrypted, and behaviour doesn't change. Defenders therefore look elsewhere:

- **emulation:** antivirus engines run the sample in a lightweight CPU emulator until the decryptor has finished, then scan the decrypted body
- **memory scanning:** the decrypted code must exist in memory to run
- **behavioural detection:** what it does (files written, processes created, network connections) is the same in every copy
- **heuristics:** a short loop XOR-decoding a high-entropy region and then jumping into it is suspicious however it's written
- **looser rules:** YARA rules built from instruction patterns with wildcards rather than exact bytes

## Polymorphic versus metamorphic

Polymorphic code changes its *wrapper* (the decryptor and the encryption) while the core stays the same inside. Metamorphic code rewrites its *own body*, with no encrypted constant core at all. Metamorphic is harder to build and harder to detect.

## Common misunderstanding

The word "polymorphism" also means something unrelated in programming languages: one interface with many implementations, such as Rust traits or Go interfaces. In malware analysis it always means self-changing code.

## Where you'll meet it

The polymorphic code lesson in the malware course, which uses a harmless toy engine, emulation and memory scanning in the detection course, and entropy and XOR decoding exercises.
