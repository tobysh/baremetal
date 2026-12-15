---
related: malware, lateral-movement, firewall, sandbox-evasion, payload
---
Command and control (C2, or C&C) is the communication channel malware uses to receive instructions from its operator and send results back. Once malware is running, C2 is how the attacker steers it: run this command, upload that file, download a new module, spread to these hosts, go quiet for a week.

## How it typically works

Most malware *beacons*: it periodically contacts a server, asks whether there are new tasks, carries them out, and reports back.

```
infected host ── "any tasks for host 7f3a?" ──▶ C2 server
              ◀─ "run: collect documents" ────
              ── results (encrypted) ────────▶
              ... sleeps for a random interval, then asks again ...
```

Polling outward like this works through most firewalls, because outbound connections are usually allowed.

## Common channels

- **HTTPS:** the most common. It blends in with normal web traffic, and encryption hides the content.
- **DNS:** commands and data encoded in DNS queries and responses. Slow, but DNS is almost never blocked.
- **Legitimate services:** cloud storage, chat platforms, code repositories and social media, so the traffic goes to trusted domains.
- **Peer-to-peer:** infected machines relay commands to each other, with no single server to take down.

Attackers make the infrastructure resilient with many domains, *domain generation algorithms* (DGAs) that compute new domain names each day, and redirectors placed in front of the real server.

## Detecting C2

Defenders look for patterns rather than content:

- **beaconing:** regular connections at near-fixed intervals, even with some random jitter, to the same destination
- **unusual DNS:** very long or random-looking subdomains, high volumes of queries to one domain, many failed lookups (a DGA trying candidate domains)
- **rare destinations:** a host talking to a domain that nobody else in the organisation uses, especially one registered very recently
- **mismatched traffic:** TLS fingerprints that don't match the claimed browser, uploads larger than downloads from a workstation
- **threat intelligence:** known C2 domains, IP addresses and certificate fingerprints

## Disrupting C2

- **Egress filtering:** allow outbound traffic only where needed, ideally through a proxy that logs and inspects it.
- **DNS filtering and monitoring:** route all DNS through resolvers you control, and block known-bad and newly registered domains.
- **Isolate** a host found beaconing, then investigate rather than simply blocking the domain, since the malware may have fallback channels.

## Where you'll meet it

The DNS command-and-control lesson in the malware course, traffic analysis and beaconing detection in the detection course, and egress firewall rules.
