---
related: linker, symbol, executable, elf, address
---
A relocation is a note left in a compiled file that says "this spot needs patching once the final address of something is known". The linker (or, for shared libraries and position-independent executables, the dynamic loader) reads these notes and fills in the right values.

## Why they're needed

When the compiler turns one source file into an object file, it doesn't know where anything will end up. Consider:

```c
extern int counter;
void bump(void) { counter++; }
```

The machine code for `bump` must refer to `counter`, but `counter` is defined in another file and its address won't be decided until link time. So the compiler emits the instruction with a placeholder (often zeros) and a relocation entry:

```
offset 0x6: R_X86_64_PC32  counter - 4
```

That reads: at byte 6 of this section, write the 32-bit distance from here to `counter`, minus 4. `objdump -dr bump.o` shows the placeholders and the relocations next to them.

## Common kinds on x86-64

| Type | Meaning |
|---|---|
| `R_X86_64_64` | write the absolute 64-bit address |
| `R_X86_64_PC32` | write the 32-bit distance from this location |
| `R_X86_64_PLT32` | a call through the procedure linkage table (for functions in shared libraries) |
| `R_X86_64_GOTPCREL` | distance to the global offset table entry holding the address |

PC-relative relocations are preferred because the code then works wherever it is loaded, which is what position-independent code (PIC) needs for ASLR.

## Relocation at load time

A static, non-PIE executable is fully relocated by the linker. A shared library or position-independent executable keeps some relocations for the dynamic loader, which applies them after it chooses a base address. Lazy binding of library functions through the PLT and GOT is a form of this.

## Why security people care

Malware analysts read relocation and import tables to see what a binary calls. Packers often strip or rewrite them and rebuild them at run time, which is one sign a file is packed. Overwriting GOT entries is also a classic exploitation technique, which is why *RELRO* makes the table read-only after loading.

## Common mistakes

- **"relocation truncated to fit".** An address didn't fit in a 32-bit field, usually because code assumed the small code model. Building with `-fPIC` or fixing absolute addressing in assembly resolves it.
- **Absolute addresses in assembly for PIE.** Use RIP-relative addressing: `lea rax, [rel msg]`.

## Where you'll meet it

The compiling and linking concepts lesson, executable formats in Go, position-independent assembly in the assembly courses, and the kernel's linking in the OS course.
