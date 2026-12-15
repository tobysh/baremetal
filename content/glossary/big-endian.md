---
related: little-endian, byte, packet, tcp, u16
---
Big-endian is a byte order in which a multi-byte value is stored with its **most significant byte first**, at the lowest address. It matches how people write numbers: the biggest part on the left. It is also the standard order for data sent over networks, which is why it is often called *network byte order*.

## Picture it

The 32-bit value `0x12345678` in big-endian occupies four bytes in the order `12 34 56 78`. A hex dump reads naturally, left to right. On a little-endian x86 machine the same value sits in memory as `78 56 34 12`.

## Network byte order

The Internet protocols (IP, TCP, UDP, DNS and many more) define every multi-byte field as big-endian. A port number of 80 travels as the two bytes `00 50`. Your x86 program therefore has to convert when it reads or writes such fields. C provides:

| Function | Meaning |
|---|---|
| `htons` / `htonl` | host to network, 16 / 32 bits |
| `ntohs` / `ntohl` | network to host, 16 / 32 bits |

On a big-endian machine these do nothing; on x86 they swap the bytes. Go uses `binary.BigEndian.Uint16(b)` and Rust `u16::from_be_bytes`.

## A worked example

```c
struct sockaddr_in addr = {0};
addr.sin_family = AF_INET;
addr.sin_port = htons(8080);                  // stored as 1f 90
addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK); // 127.0.0.1 as 7f 00 00 01
```

Forget `htons` and your server listens on port 36895 (`0x901f`) instead of 8080.

## Common mistakes

- **Converting twice.** `htons(htons(x))` is `x` again on x86, so the bug only appears on one side of a connection.
- **Converting single bytes.** A one-byte field has no byte order. Only fields of two or more bytes need swapping.
- **Assuming every format is big-endian.** Network protocols are, but many file formats are little-endian. Check the specification for each field.

## Where you'll meet it

The byte order and socket lessons in C networking, packet parsing in the security courses, protocol work in Go, and some file formats (PNG, Java class files, many cryptographic encodings) that also use big-endian fields.
