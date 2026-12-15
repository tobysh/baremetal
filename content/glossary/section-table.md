---
related: section, header, offset, elf, bounds-check
---
A section table is the list inside an executable file that describes each of its sections: name, location in the file, size, address in memory and permissions. Tools and linkers read it to find their way around the file; malware analysts read it to spot anything unusual.

## Where it is

The file header tells you where the table is and how many entries it has:

- **ELF:** `e_shoff` (offset of the table), `e_shnum` (number of entries), `e_shentsize` (size of each, 64 bytes for 64-bit), and `e_shstrndx` (which section holds the names).
- **PE:** the section table follows the optional header directly; `NumberOfSections` in the file header gives the count, each entry is 40 bytes.

## What each entry holds (PE)

| Field | Size | Meaning |
|---|---|---|
| `Name` | 8 bytes | NUL-padded name, such as `.text` |
| `VirtualSize` | 4 | size in memory |
| `VirtualAddress` | 4 | address relative to the image base |
| `SizeOfRawData` | 4 | size in the file |
| `PointerToRawData` | 4 | offset in the file |
| `Characteristics` | 4 | flags: code, readable, writable, executable |

ELF entries hold equivalent fields, but the name is an offset into a string table rather than inline text.

## Reading it safely

```c
for (uint16_t i = 0; i < nsections; i++) {
    size_t off = table_off + (size_t)i * 40;
    if (off > file_len || 40 > file_len - off) return ERR_TRUNCATED;
    const uint8_t *e = file + off;
    char name[9] = {0};
    memcpy(name, e, 8);                    // may not be NUL-terminated
    uint32_t raw_ptr  = le32(e + 20);
    uint32_t raw_size = le32(e + 16);
    if (raw_ptr > file_len || raw_size > file_len - raw_ptr) flag_suspicious(i);
}
```

Every number came from the file, so every one is checked before it is used as an offset. The 8-byte name gets its own terminator because a full-length name has none.

## Red flags

- section data that points outside the file
- overlapping sections
- a section that is both writable and executable
- unusual or random names
- `SizeOfRawData` of zero with a large `VirtualSize`
- the entry point in the last section rather than in code

## Common mistakes

- **Multiplying count by entry size without overflow checks.**
- **Printing the 8-byte name with `%s`** when it fills all 8 bytes.

## Where you'll meet it

Header and section parsing in malware analysis, section checksums, the Go executable formats course, and `readelf -S` in the assembly courses.
