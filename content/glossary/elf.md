---
related: executable, section, section-table, entry-point, magic-number
---
ELF, the Executable and Linkable Format, is the file format Linux and most Unix systems use for executables, object files, shared libraries and core dumps. Every compiled program you run on Linux is an ELF file, and so is the kernel in the OS course.

## The overall layout

```
┌──────────────────────┐ offset 0
│ ELF header (64 bytes)│ magic, class, CPU, entry point, table offsets
├──────────────────────┤
│ program headers      │ segments: what to load where (for running)
├──────────────────────┤
│ section contents     │ .text, .rodata, .data, .symtab, .strtab ...
├──────────────────────┤
│ section headers      │ sections: names, types, sizes (for linking and tools)
└──────────────────────┘
```

## The header

The first 16 bytes, `e_ident`, identify the file:

| Offset | Value | Meaning |
|---|---|---|
| 0–3 | `7f 45 4c 46` | magic: `\x7f`, `E`, `L`, `F` |
| 4 | `2` | 64-bit (1 = 32-bit) |
| 5 | `1` | little-endian (2 = big-endian) |
| 6 | `1` | ELF version |

After that come the file type (executable, shared object, relocatable), the machine (`0x3e` for x86-64), the entry point address, and the offsets and counts of the program and section header tables. `readelf -h prog` prints it all.

## Two views of one file

- **Segments** (program headers) are for the *loader*: "map these bytes at this address, read and execute". Only `PT_LOAD` segments are mapped.
- **Sections** (section headers) are for the *linker and tools*: `.text` for code, `.data` for initialised globals, `.bss` for zeroed globals, `.rodata` for constants, `.symtab` for symbols.

Several sections are usually grouped into one segment. A stripped executable can even drop the section headers entirely and still run.

## Parsing it safely

A parser reads the header, then follows offsets to the tables. Every offset and size comes from the file, so each must be bounds-checked against the file length before use. Malformed ELF files are a common way to crash, or exploit, analysis tools.

## Common mistakes

- **Trusting `e_shoff` or `e_phoff` blindly.** Check that offset + count × entry size fits inside the file, without overflow.
- **Assuming 64-bit.** Check byte 4 before choosing which header layout to read.

## Where you'll meet it

The program files concepts lesson, the Go executable formats course where you write an ELF parser, `readelf` and `objdump` in the assembly courses, and the OS course, where your kernel is an ELF loaded by QEMU.
