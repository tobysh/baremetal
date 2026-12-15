---
related: header, executable, elf, parser, malformed
---
A magic number is a fixed sequence of bytes at a known position, usually the very start of a file or message, that identifies its format. Programs check it first, so they can recognise a file regardless of its name and reject data that isn't what they expect.

## Some well-known ones

| Format | First bytes (hex) | As text |
|---|---|---|
| ELF executable | `7f 45 4c 46` | `\x7fELF` |
| Windows PE | `4d 5a` | `MZ` |
| PNG | `89 50 4e 47 0d 0a 1a 0a` | `\x89PNG\r\n\x1a\n` |
| PDF | `25 50 44 46` | `%PDF` |
| ZIP (and .docx, .jar) | `50 4b 03 04` | `PK\x03\x04` |
| gzip | `1f 8b` | |
| Shell script | `23 21` | `#!` |

The Unix `file` command identifies files by checking their contents against a large database of these.

## Designed to catch mistakes

Good magic numbers are chosen to detect corruption early. PNG's signature is a careful example: the `0x89` byte catches transfer over 7-bit channels that strip the top bit, the `\r\n` catches conversion of line endings, and the `\x1a` stops the file from scrolling garbage when typed on old systems.

In network protocols and in memory, magic values also mark structures. The Multiboot header that QEMU looks for in the OS course starts with `0x1BADB002`, and allocators sometimes put a known value in each block header so they can detect corruption.

## Checking it

```c
static const uint8_t ELF_MAGIC[4] = {0x7f, 'E', 'L', 'F'};
if (len < 4 || memcmp(buf, ELF_MAGIC, 4) != 0) {
    return ERR_NOT_ELF;
}
```

Check the length first. Compare bytes with `memcmp`, not `strcmp`, because magic numbers often contain zero bytes or bytes above 127.

## Magic numbers and security

The magic number says what a file *claims* to be, which can differ from its extension. Malware hides executables behind harmless names (`invoice.pdf.exe`, or a PE file named `.jpg`), and upload filters that only look at the extension are easily fooled. Matching the magic number is the first check; it still doesn't prove the rest of the file is well formed.

## Common mistakes

- **Trusting the extension instead of the bytes.**
- **Stopping after the magic check.** A file can have the right first bytes and a malicious body.

## Where you'll meet it

The program files concepts lesson, file identification in malware and forensics work, archive and executable parsing in Go, and the Multiboot header in the OS course.
