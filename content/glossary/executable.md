---
related: elf, entry-point, section, linker, packed-executable
---
An executable is a file that contains a program ready to be loaded and run: machine code, initial data, and headers telling the operating system how to set it up in memory. On Linux the format is ELF; on Windows it is PE (Portable Executable); on macOS it is Mach-O.

## What's inside

Whatever the format, an executable contains the same kinds of things:

- a **header** with a magic number identifying the format, the target CPU and the **entry point** where execution starts
- **code**: the program's machine instructions
- **data**: initialised globals, constant strings, and a size for zero-initialised data
- **segment or section information**: which byte ranges to load at which addresses, with which permissions (readable, writable, executable)
- **imports**: which shared libraries and functions the program needs
- optionally **symbols and debug information**, which can be stripped

## How a program starts on Linux

When you run `./prog`, the kernel's `execve`:

1. opens the file and checks the magic number (`\x7fELF`)
2. maps each loadable segment into a fresh address space with the right permissions
3. if the program is dynamically linked, maps the dynamic loader (`ld-linux-x86-64.so.2`) and lets it load shared libraries and apply relocations
4. sets up the stack with the arguments and environment
5. jumps to the entry point, normally `_start`, which calls `main`

Scripts starting with `#!` are executables too: the kernel runs the named interpreter on them.

## Executables as evidence

For a malware analyst, the executable is the main exhibit. Its headers, section names and permissions, import table, embedded strings, timestamps and entropy reveal a great deal before it is ever run. Packed or obfuscated executables often have telltale signs: unusual section names, very high entropy, few imports, or sections that are both writable and executable.

## Common mistakes

- **Forgetting the execute permission.** A freshly written binary needs `chmod +x` before `./prog` works.
- **Assuming a file is safe because its name says `.pdf`.** The format is in the bytes, not the name; check the magic number.
- **Running unknown executables outside a sandbox** during analysis.

## Where you'll meet it

The program files concepts lesson, the Go executable formats course where you parse headers, header and section analysis in malware work, and the OS course, where QEMU loads your kernel as an executable.
