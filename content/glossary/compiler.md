---
related: linker, symbol, macro, executable, undefined-behaviour
---
A compiler translates source code into a lower-level form the machine can run, usually machine code. `gcc` and `clang` compile C, `rustc` compiles Rust, and `go build` runs the Go compiler. Assembly needs only an *assembler*, which is a much simpler translator because each instruction maps almost directly to machine code.

## The stages for C

`gcc main.c -o main` hides a pipeline:

1. **Preprocessing:** `#include` pastes in header files, `#define` macros are expanded, `#if` removes code. (`gcc -E` shows the result.)
2. **Compiling:** the C is parsed, type-checked, optimised and turned into assembly. (`gcc -S` stops here and writes a `.s` file.)
3. **Assembling:** the assembly becomes an *object file* of machine code with unresolved references. (`gcc -c` stops here.)
4. **Linking:** the linker combines object files and libraries into one executable.

Rust and Go do the same overall job, with their own front ends; both still use a linker at the end.

## Optimisation

At `-O0` the compiler translates almost literally, which makes debugging easy. At `-O2` it inlines functions, keeps values in registers, unrolls and vectorises loops, and removes code whose result is never used. Optimised code can look nothing like the source. It also takes undefined behaviour at its word, which is why buggy C sometimes works at `-O0` and breaks at `-O2`.

## Warnings are free bug reports

```bash
gcc -Wall -Wextra -Werror -O2 -g main.c -o main
```

`-Wall -Wextra` turns on warnings for suspicious code: unused variables, signed/unsigned comparisons, missing returns, format string mismatches. `-g` adds debugging information so `gdb` can show source lines. Rust and Go are stricter by default: `rustc` rejects code that might be unsafe, and Go refuses to compile unused imports and variables.

## Seeing what it produced

`objdump -d main` disassembles an executable, and Compiler Explorer (godbolt.org) shows the assembly for each line of source side by side. Comparing your C with its assembly is one of the best ways to learn both.

## Common mistakes

- **Ignoring warnings.** Most C bugs in the early lessons are flagged by `-Wall`.
- **Confusing compile errors with link errors.** "undefined reference to `foo`" comes from the linker: the code compiled but `foo` was never defined.
- **Expecting the compiler to catch everything.** It can't detect most out-of-bounds accesses or use-after-free in C; sanitizers can.

## Where you'll meet it

The compiling and linking concepts lesson, compiler output in the assembly courses, warnings and sanitizers in debugging, and the Rust interpreter course, where you build a small language implementation yourself.
