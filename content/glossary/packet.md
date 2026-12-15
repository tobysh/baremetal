---
related: header, tcp, udp, firewall, big-endian
---
A packet is a block of data sent over a network as one unit, with headers in front of it describing where it's going and how to handle it. Large messages are split into many packets, each travelling independently, possibly by different routes, and reassembled at the other end.

## Layers of headers

Each layer of the network stack wraps what it's given in its own header, like envelopes inside envelopes:

```
┌──────────────┬───────────┬────────────┬─────────────────┬─────────┐
│ Ethernet hdr │ IP header │ TCP header │ payload (HTTP…) │ FCS     │
│ 14 bytes     │ 20+ bytes │ 20+ bytes  │                 │ 4 bytes │
└──────────────┴───────────┴────────────┴─────────────────┴─────────┘
  link layer     network     transport    application
```

- **Ethernet** (link layer) carries it to the next device on the local network, using MAC addresses. Its *frame check sequence* is a CRC-32.
- **IP** (network layer) carries it across networks to the destination machine, using IP addresses. Routers read this header to forward the packet.
- **TCP or UDP** (transport layer) delivers it to the right program, using port numbers.
- The **payload** is the application's actual data.

Strictly, the unit is called a *frame* at the Ethernet layer, a *packet* at IP, and a *segment* (TCP) or *datagram* (UDP) at the transport layer.

## The IPv4 header

| Field | Size | Purpose |
|---|---|---|
| version and header length | 1 byte | 4, and length in 32-bit words |
| total length | 2 bytes | header plus data |
| TTL | 1 byte | decremented by each router; dropped at 0, which stops loops |
| protocol | 1 byte | 6 = TCP, 17 = UDP, 1 = ICMP |
| checksum | 2 bytes | covers the header only |
| source and destination address | 4 bytes each | |

All multi-byte fields are big-endian (network byte order).

## Size limits

Ethernet's *MTU* (maximum transmission unit) is usually 1,500 bytes, so an IP packet can carry about 1,460 bytes of TCP data. Bigger packets must be fragmented, or dropped with a message telling the sender to use a smaller size.

## Parsing captured packets

Tools like Wireshark and `tcpdump` capture packets and decode each layer. Parsing them yourself means reading each header, checking its length field, and moving to the next one at the right offset, treating every field as untrusted:

```go
ihl := int(b[0]&0x0F) * 4                  // IP header length in bytes
if ihl < 20 || len(b) < ihl { return errMalformed }
proto := b[9]
src := net.IP(b[12:16])
payload := b[ihl:]
```

## Common mistakes

- **Assuming fixed header sizes.** IP and TCP headers can carry options; use the length fields.
- **Forgetting byte order.**
- **Trusting length fields** without checking them against the captured data.

## Where you'll meet it

Packet parsing in the security packet and detection courses, the networking lessons in C, protocol framing in Go, and firewall rules that match on header fields.
