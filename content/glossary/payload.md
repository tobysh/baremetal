---
related: malware, packet, packed-executable, xor, command-and-control
---
A payload is the meaningful content carried inside a wrapper. In networking it's the data inside a packet, after the headers. In file formats it's the content a container holds. In security it's the part of an attack or a piece of malware that does the actual work, as opposed to the delivery mechanism that gets it there.

## In networking and formats

Every protocol layer wraps the layer above it: an Ethernet frame's payload is an IP packet, whose payload is a TCP segment, whose payload is part of an HTTP message. Parsing means reading each header, finding where the payload starts and how long it is, and passing it on:

```go
hdrLen := int(b[12]>>4) * 4        // TCP data offset, in 32-bit words
if hdrLen < 20 || hdrLen > len(b) { return nil, errMalformed }
payload := b[hdrLen:]
```

## In attacks

The split between *delivery* and *payload* is fundamental:

- A phishing email (delivery) carries a malicious attachment (payload).
- An exploit (delivery) takes advantage of a vulnerability, then runs a payload, often called *shellcode*.
- A loader (delivery) downloads and decrypts the real malware (payload).

Separating them lets attackers reuse one delivery method with many payloads, and swap payloads without changing the rest. It's also why defenders look at both: the same payload may arrive by different routes, and the same delivery may bring different payloads.

## Hidden payloads

Malware rarely leaves its payload in plain sight. It's typically:

- **encrypted or XOR-encoded** inside the file, decoded only at run time
- **compressed** by a packer
- **embedded** in a resource, an image, or appended after the end of a legitimate file
- **downloaded** later from command-and-control servers, so the initial file contains none of it

Analysts look for the decoding routine and the data it works on. High-entropy blobs, large resources, and data after the end of the declared file structure (*overlays*) are common places to find payloads.

## Common mistakes in analysis

- **Treating the first stage as the whole story.** Droppers are often harmless-looking; the payload arrives later.
- **Assuming a payload is static.** The same campaign may deliver different payloads by region or target.

## Where you'll meet it

Malware structure in the concepts lessons, unpacking and decoding exercises in malware analysis, packet parsing in the networking and detection courses, and attack chains in ethical hacking.
