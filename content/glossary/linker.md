---
related: compiler, symbol, relocation, executable, elf
---
The linker is the tool that combines compiled pieces, called object files, together with libraries into a single runnable program. On Linux it is `ld` (or `lld`, `gold`, `mold`), and `gcc` calls it for you as the last step of a build.

## What it does

When the compiler builds `main.c`, it doesn't know where `printf` or functions in your other files will end up. It leaves placeholders and a list of names. The linker then:

1. **Collects sections:** it gathers the code (`.text`), data (`.data`, `.rodata`) and zero-initialised data (`.bss`) from every object file into combined sections.
2. **Resolves symbols:** it matches every use of a name, such as a call to `parse`, with exactly one definition.
3. **Assigns addresses:** it decides where each section and symbol will live in memory.
4. **Applies relocations:** it patches each placeholder with the final address or offset.
5. **Writes the executable**, including the entry point and headers the loader needs.

## Errors it reports

```
undefined reference to `parse'
```

Something calls `parse`, but no object file or library defines it: a missing `.c` file on the command line, a typo, or a C function called from C++ without `extern "C"`.

```
multiple definition of `counter'
```

Two files both define the same global. Declare it `extern int counter;` in a header and define it once in one `.c` file.

## Static and dynamic linking

- **Static linking** copies library code into the executable. It runs anywhere but is bigger.
- **Dynamic linking** records which shared libraries (`libc.so.6`) are needed; the *dynamic loader* finds and maps them when the program starts. `ldd ./prog` lists them.

## Linker scripts

Normally the linker uses a built-in layout. A *linker script* overrides it. The OS course uses one (`link.ld`) to place the kernel at a fixed physical address and arrange the Multiboot header first, because there is no operating system to load it anywhere else.

## Common mistakes

- **Library order on the command line.** Traditional linkers resolve left to right: `gcc main.o -lm` works, `gcc -lm main.o` may not.
- **Declaring instead of defining.** A header with `int x;` included in two files can create two definitions. Use `extern` in headers.

## Where you'll meet it

The compiling and linking concepts lesson, linking assembly with C test harnesses in the assembly courses, executable formats in the Go course, and the kernel link script in the OS course.
