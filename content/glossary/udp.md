---
related: tcp, socket, packet, idempotent, firewall
---
UDP, the User Datagram Protocol, sends separate messages, called datagrams, from one program to another with no connection and no guarantees. Each datagram might arrive, arrive twice, arrive out of order or not arrive at all, and the sender is never told. In exchange UDP is simple, fast, and keeps message boundaries intact.

## What UDP adds to IP

Very little, deliberately. The UDP header is just 8 bytes:

| Field | Size |
|---|---|
| source port | 2 bytes |
| destination port | 2 bytes |
| length | 2 bytes |
| checksum | 2 bytes |

Ports let the OS deliver the datagram to the right program; the checksum detects corruption. There's no handshake, no acknowledgement, no retransmission, no ordering and no flow control.

## Messages, not a stream

Unlike TCP, each `sendto` produces exactly one datagram and each `recvfrom` returns exactly one, whole. You never get half a message or two joined together. Each datagram should fit in one network packet, in practice under about 1,200–1,400 bytes, to avoid fragmentation, which multiplies the chance of loss.

## A tiny UDP exchange

```c
int s = socket(AF_INET, SOCK_DGRAM, 0);
struct sockaddr_in to = { .sin_family = AF_INET, .sin_port = htons(9999) };
inet_pton(AF_INET, "127.0.0.1", &to.sin_addr);

sendto(s, "ping", 4, 0, (struct sockaddr *)&to, sizeof to);

char buf[1500];
struct sockaddr_in from; socklen_t fl = sizeof from;
ssize_t n = recvfrom(s, buf, sizeof buf, 0, (struct sockaddr *)&from, &fl);
```

No `listen`, `accept` or `connect` is needed: any socket can send to any address.

## Why choose it

- **Low latency:** no handshake before the first message, and no waiting for a lost packet to be resent before later ones are delivered.
- **Real-time data**, where late data is useless anyway: games, voice and video calls, live telemetry.
- **Small request–response protocols** where retrying is cheap: DNS (one question, one answer), DHCP, NTP.
- **Broadcast and multicast**, which TCP can't do.
- **Building your own transport:** QUIC, the basis of HTTP/3, implements reliability and encryption on top of UDP.

## The responsibilities it hands you

If you need reliability, you build it: sequence numbers, acknowledgements and timeouts with retries. Retried requests should be idempotent, because a "lost" request may actually have arrived. And because UDP has no handshake, the source address is easy to forge, which is what makes UDP *amplification* attacks possible: a small spoofed request triggers a large reply aimed at the victim.

## Common mistakes

- **Assuming delivery or order.**
- **Datagrams larger than the path allows**, which get fragmented or dropped.
- **Trusting the source address.**

## Where you'll meet it

The UDP lessons in C networking, DNS and protocol work in Go, packet parsing in the security courses, and port scanning in ethical hacking, where silence from a UDP port is hard to interpret.
