---
related: linker, relocation, compiler, elf, executable
---
A symbol is a name for a function or variable as recorded in a compiled file, together with information about where it is. Symbols are how separately compiled pieces of a program find each other: one object file *defines* `parse`, another *references* it, and the linker connects the two by name.

## What a symbol records

Each entry in a symbol table holds roughly:

- the **name**, such as `main` or `counter`
- its **value**, usually an address or an offset within a section
- its **size**
- its **type**: function, object (data), section, file
- its **binding**: *global* (visible to other files), *local* (`static` in C, only this file) or *weak* (may be overridden)
- the **section** it lives in, or *undefined* if it's used here but defined elsewhere

## Looking at symbols

```bash
$ nm prog.o
                 U printf      # U: undefined here, needed from elsewhere
0000000000000000 T main        # T: defined in .text, global
0000000000000000 b counter     # b: local, in .bss
```

`readelf -s` and `objdump -t` show the same with more detail. `nm -D` lists the dynamic symbols a shared library exports.

## Visibility and `static`

In C a function declared `static` gets a local symbol, invisible to other files. That avoids name clashes and lets the compiler optimise it more freely. Global names share one namespace across the whole program, which is why libraries prefix their functions (`SDL_Init`, `sqlite3_open`).

## Name mangling

C++ and Rust encode extra information into symbol names so that overloaded or generic functions get distinct names: Rust's `foo::bar` might become `_ZN3foo3bar17h9f3c...E`. To call Rust from C, or C from Rust, you turn this off with `#[no_mangle]` and `extern "C"`. `c++filt` and `rustfilt` turn mangled names back into readable ones.

## Stripped binaries

Symbols aren't needed to run a program, only to link and debug it. `strip` removes them, making the file smaller and harder to analyse. Malware is almost always stripped, so analysts work from addresses instead of names. Dynamic symbols for imported library functions must remain, which is why import tables are such a useful clue.

## Common mistakes

- **Two globals with the same name** cause "multiple definition" link errors. Make helpers `static`.
- **Calling a mangled function from C.** Without `extern "C"` and `#[no_mangle]` the name won't match.

## Where you'll meet it

The compiling and linking concepts lesson, exporting functions from assembly with `global`, the Rust FFI course, executable-format parsing in Go, and import analysis in malware work.
