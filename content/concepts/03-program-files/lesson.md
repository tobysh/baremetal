---
title: What is inside a program file?
summary: Headers, sections and the entry point: the layout of an executable.
minutes: 20
difficulty: easy
tags: basics, concepts
id: concepts/program-files
mode: stdout
---
An **executable** is a file holding a program the computer can load and run. It is just bytes, arranged in an agreed format: ELF on Linux, PE on Windows.

## The layout

```
+----------------+  offset 0
| header         |  magic number, sizes, entry point
+----------------+
| section table  |  name, offset, size and permissions of each section
+----------------+
| code section   |  machine instructions
+----------------+
| data section   |  values the program starts with
+----------------+
```

- The **magic number** is a few fixed bytes at the start that say what format this is. ELF files begin with `0x7f` `E` `L` `F`.
- An **offset** is a distance in bytes from the start of the file.
- The **entry point** is where execution begins.
- **Permissions** say whether a section may be read, written or executed. A section that is both writable and executable is unusual and worth a second look.

## Loading

The operating system reads the header, copies the sections into memory with those permissions, and jumps to the entry point.

A program reading this format must not trust it. A damaged or hostile file can claim sizes and offsets that point outside the file, so check every one first:

```c
if (offset + size > file_length) {
    printf("truncated\n");
}
```

(Real code also has to make sure the addition cannot overflow.)

## Why sections exist

Code and data need different treatment. Code must run but should not be changed; data changes but should never run. Grouping them lets the loader give each group its own permissions, and lets the processor stop a program that tries to run its data.
