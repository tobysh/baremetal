---
related: udp, socket, packet, backpressure, big-endian
---
TCP, the Transmission Control Protocol, gives two programs a reliable, ordered stream of bytes over an unreliable network. Underneath, packets get lost, duplicated, delayed and reordered; TCP hides all of that, so what one side writes arrives at the other side complete, in order, exactly once, or the connection reports an error. The web, email, SSH and most databases run on it.

## Connection set-up: the three-way handshake

```
client                          server
  │ ── SYN (seq = x) ─────────▶  │
  │ ◀─ SYN-ACK (seq = y, ack = x+1)
  │ ── ACK (ack = y+1) ───────▶  │
  │       connection open        │
```

Each side picks a random starting sequence number, and the handshake confirms both. A connection is closed with FIN segments in each direction.

## How it makes the stream reliable

- **Sequence numbers:** every byte has a number. The receiver uses them to put data in order and discard duplicates.
- **Acknowledgements:** the receiver reports the next byte it expects. Data not acknowledged in time is **retransmitted**.
- **Checksums:** every segment carries one; corrupted segments are dropped and resent.
- **Flow control:** the receiver advertises a *window*, the free space in its buffer, and the sender never sends more than that. This is TCP's backpressure.
- **Congestion control:** the sender also limits itself to what the *network* can carry, growing its rate until packets are lost and then backing off (algorithms such as Reno, CUBIC and BBR).

## The header

A TCP header (20 bytes without options) contains the source and destination ports, the sequence and acknowledgement numbers, flags (SYN, ACK, FIN, RST, PSH, URG), the window size, a checksum and an urgent pointer. All multi-byte fields are big-endian.

## A stream, not messages

The most important thing to know as a programmer: TCP delivers **bytes**, not messages. Two `write` calls of 100 bytes may arrive as one read of 200, or reads of 37 and 163. Your protocol must mark message boundaries itself, with a length prefix, a delimiter such as `\r\n`, or a self-describing format.

```go
// Read one length-prefixed message.
var n uint32
if err := binary.Read(conn, binary.BigEndian, &n); err != nil { return err }
if n > maxMessage { return errTooBig }
msg := make([]byte, n)
_, err := io.ReadFull(conn, msg)   // loops until all n bytes have arrived
```

## The cost of reliability

The handshake costs a round trip before any data flows, and one lost packet holds up everything behind it (*head-of-line blocking*). That's why real-time games and video calls often use UDP, and why QUIC (HTTP/3) rebuilds reliability on top of UDP.

## Common mistakes

- **Assuming reads match writes.**
- **No timeouts:** a dead peer can leave a connection hanging forever.
- **Not handling RST:** a reset connection makes reads and writes fail; handle it gracefully.

## Where you'll meet it

The TCP echo and socket lessons in C networking, protocol framing in Go protocols, HTTP in the Rust HTTP course, SYN scans in ethical hacking, and packet parsing in the security courses.
