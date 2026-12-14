---
title: Networks and packets
summary: How data travels between computers.
minutes: 10
difficulty: easy
tags: basics, concepts
id: concepts/network-packets
mode: stdout
---
Data sent over a network is cut into pieces called **packets**. Each piece carries **headers** saying where it came from and where it is going.

## Layers

Each layer wraps the one above, like envelopes inside envelopes:

```
[ Ethernet header [ IP header [ TCP header [ your data ] ] ] ]
```

| Layer | Question it answers |
|---|---|
| Ethernet | Which device on this local network? |
| IP | Which computer, anywhere? |
| TCP or UDP | Which program on it? (the **port**) |
| Application (HTTP, DNS) | What is being said? |

## TCP and UDP

**TCP** sets up a connection, resends lost pieces and keeps them in order. **UDP** just sends, which is quicker and may lose some.

**DNS** turns a name such as `example.test` into an IP address. A **firewall** allows or blocks traffic using rules about addresses and ports.
