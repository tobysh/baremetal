---
related: big-endian, byte, u32, hexadecimal, address
---
Little-endian is a byte order in which a multi-byte value is stored with its **least significant byte first**, at the lowest address. x86 and x86-64 are little-endian, as are most ARM systems in practice, so it is the order you will see in memory dumps on your own machine.

## Picture it

Take the 32-bit value `0x12345678` stored at address 100:

| Address | 100 | 101 | 102 | 103 |
|---|---|---|---|---|
| Little-endian | `78` | `56` | `34` | `12` |
| Big-endian | `12` | `34` | `56` | `78` |

In little-endian the bytes look "backwards" when you read a hex dump left to right. The value hasn't changed; only where each byte sits has.

## Why anyone would do it

Little-endian has a neat property: the low byte is always at the same address whatever the size. Reading a 1-, 2-, 4- or 8-byte value from the same address gives the same low bits, which made early hardware simpler and still makes casts between sizes cheap. Many file formats (ELF on x86, PE, ZIP, PNG's chunks are an exception) store their fields little-endian for the same reason.

## Reading it portably

Never depend on your machine's order when the data comes from a file or a network. Build the value from bytes explicitly:

```c
uint32_t le32(const uint8_t *p) {
    return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24;
}
```

```go
v := binary.LittleEndian.Uint32(buf[0:4])
```

```rust
let v = u32::from_le_bytes(buf[0..4].try_into().unwrap());
```

This works on any CPU, never reads misaligned memory, and states the format in the code.

## Common mistakes

- **Reading a dump left to right.** The bytes `78 56 34 12` are the number `0x12345678`, not `0x78563412`.
- **Casting a byte buffer to an integer pointer.** It assumes the host's byte order and alignment and breaks C's aliasing rules.
- **Forgetting the order when writing.** A file written with `fwrite(&x, 4, 1, f)` is little-endian on x86 and big-endian elsewhere.

## Where you'll meet it

The byte order lessons in C networking, header parsing in the security and Go executable-format courses, memory inspection in assembly and the debugger, and storage formats in the database course.
