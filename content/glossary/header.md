---
related: magic-number, offset, packet, section-table, parser
---
A header is the fixed-layout block at the start of a file, packet or message that describes what follows: its type, version, sizes, offsets and flags. A program reads the header first, then uses it to interpret the rest.

## A typical file header

A made-up image format might begin like this:

| Offset | Size | Field |
|---|---|---|
| 0 | 4 | magic number `"IMG1"` |
| 4 | 2 | version |
| 6 | 2 | flags |
| 8 | 4 | width |
| 12 | 4 | height |
| 16 | 4 | offset of the pixel data |

Real formats follow the same pattern. An ELF header starts with `\x7fELF`, then says whether the file is 32- or 64-bit, which CPU it targets, where execution starts and where the section table is. A PNG starts with an 8-byte signature followed by chunks, each with its own small header of length and type.

## Network headers

Network data is wrapped in layers, each with its own header in front:

```
[ Ethernet header | IP header | TCP header | payload ]
```

The IP header gives source and destination addresses and the total length; the TCP header gives ports, sequence numbers and flags. Each layer reads its own header, strips it, and passes the rest up.

## Reading a header

```go
if len(b) < 20 {
    return errTruncated
}
if string(b[0:4]) != "IMG1" {
    return errNotOurFormat
}
version := binary.LittleEndian.Uint16(b[4:6])
dataOff := binary.LittleEndian.Uint32(b[16:20])
if uint64(dataOff) > uint64(len(b)) {
    return errBadOffset
}
```

Check the length before reading, the magic before trusting anything else, the version before assuming a layout, and every offset and size before using it.

## Why headers are an attack surface

Every value in a header comes from whoever made the file. A length field that's too large, an offset pointing outside the file, or counts that overflow when multiplied are the classic ways to crash or exploit a parser. A defensive parser treats the header as claims to verify, not facts.

## Common mistakes

- **Reading a header straight into a C struct.** Padding and byte order may not match the format.
- **Skipping the version check.** Version 2 may move fields around.
- **Trusting header lengths over the actual data length.**

## Where you'll meet it

The program files concepts lesson, header parsing in malware analysis, packet headers in the networking and packet courses, executable and archive formats in Go, and HTTP headers in the web lessons.
