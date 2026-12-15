---
related: header, address, section-table, bounds-check, pointer
---
An offset is a distance in bytes from a starting point. "The width field is at offset 8" means it starts eight bytes after the beginning of the header. Offsets are how file formats, packets and data structures describe where things are, independent of where the data happens to sit in memory.

## Offsets versus addresses

An address is an absolute location in memory. An offset is relative: it only means something together with a base. That is exactly why formats use offsets. A file doesn't know where it will be loaded, but it can say "the section table starts 4,096 bytes into me", and the reader adds that to wherever the file is:

```c
const uint8_t *file = map_file(path, &len);
uint64_t table_off = le64(file + 0x28);     // e_shoff in a 64-bit ELF header
const uint8_t *table = file + table_off;    // base + offset = location
```

Assembly uses the same idea constantly: `[rbp-8]` is offset −8 from the frame pointer, `[rdi+16]` is the field 16 bytes into the struct `rdi` points at. C's `offsetof(struct s, field)` gives a field's offset within a struct.

## Kinds of offset you'll see

- **File offsets:** positions within a file on disk, used by `lseek` and `pread`.
- **Relative virtual addresses (RVAs):** in PE files, offsets from the image's base address once loaded. Converting between RVAs and file offsets means finding the section that contains the address.
- **Section-relative offsets:** in object files, a symbol's position within its section.
- **Displacements:** in machine code, the offset in a memory operand or a relative jump.

## Every offset from input must be checked

An offset read from a file is just a number someone else chose. Before using it, check that it and the data it points to fit inside the buffer, written so the check itself can't overflow:

```c
if (off > len || need > len - off) return ERR_BAD_OFFSET;
```

Writing `off + need > len` instead can wrap around when `off` is huge, letting a malicious offset pass.

## Common mistakes

- **Forgetting the base.** An offset used as if it were an address points somewhere meaningless.
- **Mixing RVAs and file offsets** in PE parsing.
- **Off-by-one at the end.** An offset equal to the length is valid only for zero bytes of data.

## Where you'll meet it

Header and section parsing in malware analysis, file and database formats in Go, `offsetof` and struct layout in C, memory operands in assembly, and descriptor tables in the OS course.
