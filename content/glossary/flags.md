---
related: bit-mask, bit, register, carry-flag, page-table
---
Flags are individual bits inside one integer, each acting as an on/off switch for a separate property. Packing many yes/no answers into a single number is compact, fast to test and easy to store, so it is everywhere in systems code: file permissions, protocol headers, CPU status, page-table entries.

## How flags are defined

Each flag gets its own bit, usually written as a power of two or a shift:

```c
#define FLAG_READ   (1u << 0)   // 0b001
#define FLAG_WRITE  (1u << 1)   // 0b010
#define FLAG_EXEC   (1u << 2)   // 0b100
```

Because each uses a different bit, any combination fits in one value: `FLAG_READ | FLAG_WRITE` is `0b011`.

## Working with them

| Task | Code |
|---|---|
| set a flag | `f \|= FLAG_WRITE;` |
| clear a flag | `f &= ~FLAG_WRITE;` |
| test a flag | `if (f & FLAG_WRITE)` |
| test several at once | `if ((f & (FLAG_READ \| FLAG_WRITE)) == (FLAG_READ \| FLAG_WRITE))` |

Go has `&^` for clearing (`f &^= FlagWrite`). Rust code often uses the `bitflags` crate for a typed version of the same idea.

## Real examples

- **Unix permissions:** `0755` is three groups of read/write/execute flags for owner, group and others.
- **`open()`:** `O_WRONLY | O_CREAT | O_TRUNC` combines three flags into one argument.
- **TCP header:** SYN, ACK, FIN and RST are single bits in one byte of every segment.
- **The CPU's RFLAGS register:** zero, carry, sign and overflow flags are set by each arithmetic instruction and read by conditional jumps.
- **Page-table entries:** present, writable, user-accessible and no-execute are bits in each 64-bit entry.

## Common mistakes

- **Testing a combination with `&` alone.** `if (f & (A | B))` is true if *either* is set. To require both, compare the result with `(A | B)`.
- **Using `==` to test one flag.** `f == FLAG_WRITE` fails as soon as any other flag is also set.
- **Defining flags that overlap.** `#define FLAG_X 3` uses two bits and collides with others. Every flag should be a single power of two.

## Where you'll meet it

Bit mask lessons in C memory, `open` and `mmap` arguments in the Linux internals course, the flags register in every assembly course, PE and ELF header flags in malware analysis, TCP flags in packet work, and page-table bits in the OS course.
