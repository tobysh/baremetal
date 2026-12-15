---
related: entropy, entry-point, section, xor, static-analysis
---
A packed executable stores its real code in compressed or encrypted form, together with a small unpacking stub. When the program runs, the stub restores the original code in memory and jumps to it. Legitimate software sometimes uses packing to save space, but in malware its purpose is concealment: the code on disk looks like random data, so signature-based antivirus and static analysis see almost nothing.

## How a packer works

```
on disk:                                in memory, after unpacking:
┌──────────────┐                        ┌──────────────┐
│ headers      │                        │ headers      │
├──────────────┤  stub runs first,      ├──────────────┤
│ unpack stub  │ ─ decrypts and ──────▶ │ original code│ ← jump to the
├──────────────┤  decompresses          │ original data│   original entry point
│ packed blob  │                        │ imports fixed│
│ (high        │                        └──────────────┘
│  entropy)    │
└──────────────┘
```

The stub typically allocates memory, decodes the blob into it (often with XOR or a simple cipher, then decompression), rebuilds the import table by looking up the functions the real program needs, and transfers control to the *original entry point* (OEP).

## Signs a file is packed

- **High entropy** (close to 8 bits per byte) in one large section
- **unusual section names** (`UPX0`, `UPX1`, `.aspack`, random strings) or very few sections
- a section with **tiny raw size but large virtual size**, to be filled at run time
- a section that is **writable and executable**
- the **entry point** outside the normal code section, often in the last one
- **very few imports**, often just functions for loading libraries and allocating memory, such as `LoadLibraryA`, `GetProcAddress` and `VirtualAlloc`
- **few readable strings**

## Unpacking

- **Known packers:** common ones such as UPX can be identified and reversed with their own tools (`upx -d`).
- **Generic approach:** run the sample in a sandbox or debugger, let the stub do its work, and dump the process memory once the original code is in place, then repair the imports.
- **Static approach:** reverse-engineer the decoding routine and reimplement it to decode the blob without running anything.

The course's exercises use harmless, purpose-built samples with a simple XOR packer.

## Common mistakes

- **Treating packing alone as proof of malice.** Some commercial software is packed or protected.
- **Analysing only the stub** and concluding the file is harmless.
- **Running unknown samples outside an isolated environment.**

## Where you'll meet it

The XOR unpacking and entropy lessons in malware analysis, section and entry-point checks, and the detection course.
