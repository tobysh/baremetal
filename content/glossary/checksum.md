---
related: crc-32, hash, hmac, wal, packet
---
A checksum is a small value computed from a block of data and stored or sent alongside it. Later, the receiver recomputes it from the data they received; if the two values differ, the data has changed. Checksums detect *accidental* damage such as disk errors, transmission noise and truncated writes.

## The idea in action

```
sender:   data = "hello"        checksum(data) = 0x3610a686   → send both
receiver: data' = "hellp"       checksum(data') = 0xbb18ab73  ≠ 0x3610a686 → corrupted
```

## From simple to strong

- **Sum of bytes** (mod 256): trivial, but misses swapped bytes and many other errors.
- **Internet checksum:** a 16-bit ones'-complement sum used in IPv4, TCP and UDP headers. Cheap but weak.
- **Fletcher and Adler-32:** sums of sums, sensitive to order. Adler-32 is used in zlib.
- **CRC-32 and CRC-32C:** polynomial division; excellent at catching burst errors. Used in Ethernet, ZIP, PNG, gzip and many storage systems.
- **Cryptographic hashes** (SHA-256): far stronger, also detect deliberate changes, but slower.

## Checksums in storage systems

Databases and file systems checksum every page or record. When a page is read back, a mismatch means the disk returned bad data, and the system can fall back to a replica instead of silently using corrupted data. A write-ahead log usually checksums each record too, so recovery can tell where a torn final write ends.

```go
sum := crc32.ChecksumIEEE(page[:len(page)-4])
if binary.LittleEndian.Uint32(page[len(page)-4:]) != sum {
    return errCorruptPage
}
```

## A checksum is not security

An attacker who can change the data can simply recompute the checksum. To detect deliberate tampering, you need a secret: an HMAC or an authenticated encryption tag. Treating CRC-32 as a security check is a known design flaw.

## Common mistakes

- **Including the checksum field in its own calculation.** Compute over the data with that field excluded or zeroed, exactly as the format specifies.
- **Using a checksum to authenticate.** Use an HMAC.
- **Checking after acting on the data.** Verify first, then parse.

## Where you'll meet it

The checksum lesson in the Go database course, CRC-32 in malware section analysis and compression formats, packet checksums in networking, and write-ahead logs.
