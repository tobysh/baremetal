---
related: section-table, elf, executable, entropy, packed-executable
---
A section is a named region of an executable or object file that holds one kind of content: machine code, constant data, writable data, symbols, debug information. Splitting a file into sections lets the linker combine like with like, and lets the loader give each kind of content the right memory permissions.

## The usual sections

| ELF name | PE name | Contents | Permissions when loaded |
|---|---|---|---|
| `.text` | `.text` | machine code | read, execute |
| `.rodata` | `.rdata` | constants, string literals | read |
| `.data` | `.data` | initialised globals | read, write |
| `.bss` | `.bss` | zero-initialised globals (takes no space in the file) | read, write |
| `.symtab`, `.strtab` | | symbols and their names | not loaded |
| `.debug_*` | | DWARF debug information | not loaded |

```c
const char *greeting = "hi";   // the pointer lives in .data, "hi" in .rodata
int counter;                   // .bss
int limit = 10;                // .data
int main(void) { ... }         // .text
```

`readelf -S prog` (ELF) or a PE viewer lists every section with its offset, size and flags.

## Permissions are a security feature

Keeping code read-only and data non-executable means an attacker who manages to write data into memory can't simply run it. This *W^X* rule (writable or executable, never both) is enforced through section and segment permissions. A section that is both writable and executable is unusual in a normal program and a strong hint that something unpacks or generates code at run time.

## What analysts look at

- **Names:** compilers produce predictable names. Packers often rename them (`UPX0`, `.aspack`) or use random names.
- **Raw size versus virtual size:** in PE files, a section with almost no bytes on disk but a large size in memory is a space the unpacker will fill.
- **Entropy:** compressed or encrypted contents push a section's entropy close to 8 bits per byte.
- **Where the entry point falls:** normally inside `.text`; in a packed file often in a small stub section.

## Common mistakes

- **Expecting `.bss` bytes in the file.** It only records a size; the loader provides zeroed memory.
- **Assuming sections are needed to run.** The loader uses segments; sections can be stripped from an executable entirely.

## Where you'll meet it

The program files concepts lesson, section table parsing in malware analysis and the Go executable formats course, `section .data` and `section .text` in every assembly file, and the kernel linker script in the OS course.
