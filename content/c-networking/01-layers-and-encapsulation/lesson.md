---
title: Layers and Encapsulation
summary: Network software is built in layers, each wrapping the one above in its own header. Learn what each layer does, how TCP and UDP differ, and why bytes go out big-endian.
minutes: 12
difficulty: easy
tags: networking, tcp, udp, layers
id: c-networking/layers-and-encapsulation
kind: theory
---
Every exercise in this course ends up as bytes on a wire. Before you write code that builds or parses those bytes, it helps to know who is responsible for what. Nobody designed "the network" as one big program. It is a stack of small layers, each doing one job and trusting the layer below to do its own.

## Four layers

The Internet uses four layers. From the bottom up:

| Layer | Job | Example |
|---|---|---|
| **Link** | Move a frame between two machines on the same local network | Ethernet, Wi-Fi |
| **Internet** | Route a **packet** across many networks to the right machine | IP (IPv4, IPv6) |
| **Transport** | Deliver data to the right *program* on that machine | TCP, UDP |
| **Application** | The meaning of the data | HTTP, DNS, your own protocol |

An **IP address** names a machine's network interface (such as `192.0.2.7`). A **port** is a 16-bit number that picks one program on that machine, so one address can serve a web server on port 80 and an SSH server on port 22 at the same time. A connection is identified by both ends: address and port on each side.

A common misconception: the transport layer does not find the machine. That is IP's job. TCP and UDP only use the port to choose which program receives the data once it has arrived.

<!-- check -->

## Encapsulation

When your program sends data, each layer **encapsulates** what it was given: it puts its own **header** in front and passes the result down. The lower layer treats everything it received as an opaque **payload**.

```
Application:                          [ data ]
Transport:                   [ TCP hdr | data ]
Internet:           [ IP hdr | TCP hdr | data ]
Link:    [ Eth hdr | IP hdr | TCP hdr | data ]   (plus a trailer)
```

The receiver does the reverse, stripping one header per layer on the way up. Each header holds only what *its* layer needs: the IP header has the source and destination addresses, the TCP and UDP headers have the ports (TCP also has sequence numbers).

Header sizes matter when you parse them in C. A minimum IPv4 header is **20 bytes** (more if options are present), a TCP header is at least **20 bytes**, and a UDP header is always **8 bytes**: source port, destination port, length and checksum, 2 bytes each.

<!-- check -->

## TCP and UDP

Both sit in the transport layer, but they promise different things.

**TCP** gives you a **connection** and a **byte stream**. Data arrives in order, nothing is lost (lost segments are resent), and nothing is duplicated. It does *not* preserve message boundaries: two `send` calls of 10 bytes may arrive as one `recv` of 20, or as three smaller ones. You will meet this in the partial I/O and framing lessons.

**UDP** gives you **datagrams**. Each one is sent independently with no connection. Boundaries are preserved (one send, one datagram), but datagrams can be lost, duplicated or reordered, and UDP will not tell you.

Neither is better. UDP suits things like DNS queries or game state where a late answer is worthless, and TCP suits things where every byte must arrive.

<!-- check -->

## The three-way handshake

Before TCP carries data, the two ends set up shared state with a **three-way handshake**. The client picks a starting sequence number and sends a `SYN`. The server replies with `SYN-ACK`, acknowledging the client's number and offering its own. The client sends `ACK`, and the connection is established.

```
client                 server
  | ---- SYN ---------> |
  | <--- SYN-ACK ------ |
  | ---- ACK ---------> |
  |    data flows       |
```

In C, the client's `connect` returns once this finishes, and the server's `accept` hands back a connection that has already completed it.

<!-- check -->

## Byte order on the wire

Protocol headers hold multi-byte numbers, such as ports and lengths. Both machines must agree which byte comes first, so the Internet fixes **big-endian**, called **network byte order**. Port 80 is `0x0050`, sent as the bytes `00 50`. A little-endian x86-64 CPU stores that same value as `50 00` in memory, so copying a `uint16_t` straight into a header would send the wrong bytes. The next lesson shows how to write and read these values correctly.

<!-- check -->

## Summary

- The stack is link, internet, transport, application. Each layer wraps the one above in a header.
- IP addresses pick a machine, ports pick a program on it.
- Minimum header sizes: IPv4 20 bytes, TCP 20 bytes, UDP 8 bytes.
- TCP is a reliable, ordered byte stream with no message boundaries. UDP is unreliable datagrams with boundaries.
- A TCP connection starts with SYN, SYN-ACK, ACK.
- Multi-byte header fields are big-endian on the wire.
