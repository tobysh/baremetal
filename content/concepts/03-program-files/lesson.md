---
title: What is inside a program file?
summary: Headers, magic numbers, sections and the entry point: how an executable is laid out and how the OS loads it.
minutes: 12
difficulty: easy
tags: basics, concepts
id: concepts/program-files
kind: theory
---
An **executable** is a file holding a program the computer can load and run. It is just bytes, arranged in an agreed format: ELF on Linux, PE on Windows. This lesson looks at that arrangement, because loaders, debuggers and security tools all depend on it.

## The header and the magic number

Every format starts with a **header**: a small block at offset 0 that describes the rest of the file. An **offset** is a distance in bytes from the start of the file, so offset 0 is the first byte.

The first few bytes are a **magic number**, fixed values that say what kind of file this is. An ELF file begins with four bytes:

```
offset:  0     1     2     3
bytes:   7F    45    4C    46
         (DEL) 'E'   'L'   'F'
```

`0x45`, `0x4C` and `0x46` are the ASCII codes of the letters E, L and F. A program that opens a file checks the magic number first and refuses anything else. Windows executables start with the letters `MZ` instead.

The file's extension plays no part. A file called `photo.jpg` whose first bytes are `7F 45 4C 46` is still an ELF file as far as the loader is concerned.

<!-- check -->

## Sections

The header points to a **section table**: a list with the name, offset, size and flags (read, write, execute) of each **section**, a named chunk of the file. The usual ones for a C program:

| Section | Holds | Flags |
|---|---|---|
| `.text` (code) | machine instructions | read, execute |
| `.rodata` (read-only data) | string literals, `const` tables | read |
| `.data` (data) | globals with a starting value, such as `int hits = 5;` | read, write |
| `.bss` (data) | globals that start as zero, such as `int table[1000];` | read, write |

In ELF the section table is mainly for linkers, debuggers and analysis tools. The loader itself reads the *program headers* (see Loading), and a stripped or hand-made file may have no section table at all.

`.bss` is special: it takes no room in the file. The table only records its size, and the loader supplies that many zeroed bytes when the program starts.

Grouping by permission is the point. Code must run but should not be changed. Data changes but should never run. Giving each group its own permissions lets the processor stop a program that tries to write over its code or run its data. Memory that is both writable and executable is unusual and worth a second look.

<!-- check -->

## Never trust the numbers

Every offset and size in a header is just a number someone wrote into the file. A damaged or hostile file can claim a section that runs past the end. A program reading the format must check each one first. A section fits only if it ends at or before the end of the file:

```
offset + size <= file_length
```

Example: the file is 5000 bytes, and a section says offset 4800, size 300. It would end at byte 5100, which is 100 bytes past the end, so the file is truncated or lying. A section with offset 4800 and size 200 ends exactly at 5000 and is fine: offset 4800 plus size 200 is the end, and the end itself is not a byte of the section.

Real code must also make sure the addition cannot overflow. If offset and size are 32-bit unsigned values, `0xFFFFFF00 + 0x200` wraps round to `0x100`, which looks small and would pass the check wrongly. Compute the sum in a wider type, such as 64 bits.

<!-- check -->

## Loading and the entry point

The header also names the **entry point**: the address where the first instruction should run. For an ordinary C program it is not `main`. It is a small start-up routine (`_start`) that prepares the program and then calls `main`.

When you run a program, the operating system's **loader** does roughly this:

1. Read the header and check the magic number.
2. Check that the sizes and offsets are sane.
3. Map the file's loadable pieces into memory. In ELF these are *segments*, listed in the program headers. Each segment groups sections that need the same permissions (for example `.data` and `.bss` share one read-write segment) and gets the permissions it asks for.
4. Create a stack and set the instruction pointer to the entry point (a dynamically linked program first runs the dynamic linker).

Only then does the first instruction run. Nothing in the file runs by itself: the file is only data until the loader does this.

<!-- check -->

## Summary

- An executable is bytes in an agreed format; the header at offset 0 describes the rest.
- The magic number identifies the format. ELF begins `7F 45 4C 46`.
- Sections separate code, read-only data and writable data, each with its own flags. `.bss` takes no file space.
- Offsets and sizes can lie, so check `offset + size <= file length`, using a type wide enough not to overflow.
- The loader maps its segments into memory with the permissions they ask for and jumps to the entry point.
