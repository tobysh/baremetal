---
related: malware, entropy, section-table, packed-executable, magic-number
---
Static analysis means studying a file or program without running it. In malware analysis it's the first and safest step: everything you can learn from the bytes on disk, before any code executes. In software engineering the same term covers tools that read source code to find bugs without running it.

## What static analysis of a sample looks at

Roughly from quickest to deepest:

1. **Identity:** file type from the magic number (not the extension), size, and hashes (SHA-256) to look the sample up in threat intelligence databases.
2. **Strings:** printable runs in the file reveal URLs, IP addresses, file paths, registry keys, error messages, commands and sometimes the author's mistakes.
3. **Headers and structure:** for executables, the target architecture, compile timestamp, sections with their sizes and permissions, the entry point, and resources.
4. **Imports and exports:** which library functions it calls. Network functions, process injection APIs, cryptography, keyboard hooks and registry editing all hint at capabilities.
5. **Entropy:** per-section entropy shows whether parts are packed or encrypted.
6. **Signatures and rules:** YARA rules match byte patterns and conditions associated with known families.
7. **Disassembly and decompilation:** tools such as Ghidra, IDA and radare2 turn machine code back into readable assembly or pseudo-C for detailed reverse engineering.

## Strengths and limits

| Static | Dynamic (running it in a sandbox) |
|---|---|
| safe: nothing executes | shows real behaviour |
| sees every code path, including dormant ones | sees only paths that run during the test |
| defeated by packing, encryption and obfuscation | defeated by sandbox evasion |
| can be slow for deep reverse engineering | fast to get a first picture |

In practice analysts combine both: static triage first, dynamic analysis to observe, then deeper static work on what was unpacked in memory.

## Static analysis of source code

For your own code, static analysers (compiler warnings with `-Wall -Wextra`, `clang-tidy`, `cppcheck`, `go vet`, `staticcheck`, Clippy for Rust) find bugs such as null dereferences, unused results and suspicious conversions without running the program. Security-focused tools such as CodeQL and Semgrep search for patterns like SQL built by concatenation.

## Common mistakes

- **Trusting the file name or icon.** Check the bytes.
- **Concluding "harmless" from a packed file's sparse strings and imports.**
- **Uploading sensitive samples to public services** without considering that attackers watch them too.

## Where you'll meet it

The header and section parsing lessons in malware analysis, strings and entropy exercises, YARA-style rules in the detection course, and compiler warnings and linters throughout the C and Go courses.
