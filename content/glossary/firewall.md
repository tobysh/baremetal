---
related: packet, tcp, udp, socket, lateral-movement
---
A firewall filters network traffic according to rules, allowing some connections and blocking others. It can be a dedicated device at the edge of a network, software on each machine (Linux's `nftables`/`iptables`, Windows Defender Firewall), or a cloud service's security groups. It's one of the most basic layers of network defence.

## What rules look at

Most rules match on fields from packet headers:

- source and destination IP address (or range)
- protocol (TCP, UDP, ICMP)
- source and destination port
- direction (inbound or outbound) and network interface
- for TCP, connection state: is this a new connection, or part of one already allowed?

Each rule says what to do with a match: **accept**, **drop** silently, or **reject** with an error. Rules are checked in order, and the first match usually wins.

## Default deny

The safest policy blocks everything by default and allows only what's needed:

```
# nftables: allow established traffic, SSH from the office, and web traffic; drop the rest
table inet filter {
  chain input {
    type filter hook input priority 0; policy drop;
    ct state established,related accept
    iif lo accept
    ip saddr 203.0.113.0/24 tcp dport 22 accept
    tcp dport { 80, 443 } accept
  }
}
```

The `established,related` line is what makes it *stateful*: once an outgoing connection is allowed, its replies are let back in automatically, without needing a rule for every possible reply port.

## Kinds of firewall

| Kind | Looks at | Example |
|---|---|---|
| packet filter | individual packet headers | basic router ACLs |
| stateful | headers plus connection state | `nftables`, most host firewalls |
| application layer (proxy, WAF) | the content: HTTP requests, DNS queries | web application firewalls |
| next-generation | applications, users and threat signatures | enterprise appliances |

## What firewalls can't do

A firewall that allows port 443 can't tell a legitimate HTTPS request from malware's command-and-control traffic over HTTPS, or from an attack against the web application itself. Once an attacker is inside the network, a perimeter firewall doesn't stop them moving between machines. Hence *defence in depth*: host firewalls on every machine, segmentation between network zones, and monitoring of what *is* allowed. **Egress filtering** (limiting outbound traffic) also matters: it can stop malware calling home and data being exfiltrated.

## Common mistakes

- **Allow-all outbound**, which gives malware a free channel out.
- **Broad rules** ("allow any from the internal network") that make lateral movement easy.
- **Rule order:** an early broad accept makes later specific denies useless.
- **Locking yourself out** of a remote machine by dropping SSH before allowing it.

## Where you'll meet it

Firewall rule lessons in the detection course, network scanning in ethical hacking, egress and C2 traffic in malware analysis, and packet fields in the networking lessons.
