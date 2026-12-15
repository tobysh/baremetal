---
related: parser, bounds-check, header, offset, integer-overflow
---
Malformed input breaks the rules of its format. It might be truncated, contain impossible values, have lengths that don't match the data, or be crafted specifically to confuse the program reading it. Every program that reads data from outside has to decide what to do with it.

## Accidental and deliberate

- **Accidental:** a file cut off by a failed download, a packet corrupted in transit, a config file with a typo, a newer version of a format your code doesn't know.
- **Deliberate:** an attacker builds input that is *almost* valid, with one field set to exactly the value that makes the parser misbehave: a length of `0xFFFFFFFF`, a negative count, an offset pointing outside the buffer, nested structures a million levels deep.

Your parser can't tell the two apart, and doesn't need to. The response is the same: reject it cleanly.

## Things that go wrong

| Malformation | What a careless parser does |
|---|---|
| declared length larger than the data | reads past the end of the buffer |
| length × count overflows | allocates a tiny buffer, then writes a huge amount |
| offset outside the file | dereferences a wild pointer |
| missing terminator | `strlen` runs off the end |
| deeply nested data | recursion exhausts the stack |
| zero where a divisor is expected | crashes on division by zero |
| two length fields that disagree | different code paths use different ones |

## Handling it well

1. **Check before you use.** Every length, count and offset is verified against what's actually available, with overflow-safe arithmetic.
2. **Fail early and completely.** Return a clear error and don't keep partially parsed state.
3. **Don't try to repair.** Guessing what the sender meant creates ambiguity that attackers exploit.
4. **Limit resources:** maximum sizes, nesting depth and item counts.
5. **Fuzz it.** Tools such as `go test -fuzz`, `cargo fuzz` and AFL generate millions of malformed inputs automatically and find crashes you'd never think of.

```go
if hdr.Count > maxItems || int(hdr.Count)*itemSize > len(body) {
    return nil, fmt.Errorf("item count %d does not fit in %d bytes", hdr.Count, len(body))
}
```

## Common mistakes

- **Assuming the other end is your own code.** Even internal services receive malformed data.
- **Panicking or crashing on bad input.** A crash on malformed input is a denial-of-service bug.

## Where you'll meet it

The malformed input lessons in Go protocols, header parsing in malware analysis and Go formats, packet parsing in the security courses, and fuzzing in the Go fault injection course.
