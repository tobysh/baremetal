---
title: Compiling and linking
summary: How source code becomes a program you can run.
minutes: 30
difficulty: easy
tags: basics, concepts
id: concepts/compiling-and-linking
mode: stdout
---
The processor only runs **machine code**: instructions encoded as numbers. You write **source code**, and tools translate it.

## The steps for C

```
main.c --preprocess--> expanded C --compile--> assembly --assemble--> main.o --link--> program
```

- The **preprocessor** handles lines starting with `#`, such as `#include`.
- The **compiler** translates C into assembly, a readable form of machine code.
- The **assembler** produces an **object file**: machine code with some addresses still unknown.
- The **linker** joins object files and libraries, and fills in those addresses.

A **symbol** is the name of a function or variable that the linker uses to match a use with its definition. If it finds no definition you get `undefined reference`.

## Errors at different times

| When | Example |
|---|---|
| Compile time | A missing semicolon |
| Link time | Calling a function that was never written |
| Run time | Dividing by zero |

```bash
gcc -Wall main.c helper.c -o program
```

## Why linking is a separate step

Each source file is compiled on its own, so the compiler cannot see where functions in other files will end up. It leaves a gap and a note saying which name belongs there. The linker, which sees every object file, fills the gaps. This also means changing one file only requires recompiling that file.
