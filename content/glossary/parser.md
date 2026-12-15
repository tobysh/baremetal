---
related: malformed, bounds-check, header, magic-number, stdin
---
A parser is code that reads raw input, such as text, bytes or tokens, and turns it into structured values the rest of the program can use. Reading a number from a line of text, decoding a packet header, loading a configuration file and understanding a programming language all start with parsing.

## Parse, don't validate

A good parser does two jobs at once: it *extracts* the values and it *rejects* input that doesn't fit the format. The output should be data that is known to be valid, so the rest of the program never has to wonder:

```rust
struct Port(u16);

fn parse_port(s: &str) -> Result<Port, String> {
    let n: u32 = s.trim().parse().map_err(|_| format!("not a number: {s:?}"))?;
    if n == 0 || n > 65535 {
        return Err(format!("port out of range: {n}"));
    }
    Ok(Port(n as u16))
}
```

Anything holding a `Port` can trust it is in range.

## Parsing numbers in C

`atoi` returns 0 for both `"0"` and `"banana"`, so it can't report errors. `strtol` can:

```c
errno = 0;
char *end;
long v = strtol(s, &end, 10);
if (end == s || *end != '\0' || errno == ERANGE || v < 0 || v > 65535) {
    return -1;   // empty, trailing junk, overflow or out of range
}
```

## Binary parsers

For bytes, a parser walks a buffer with a cursor and checks the remaining length before every read. It's often cleanest to write small helpers, `read_u16`, `read_u32`, `read_bytes(n)`, that each fail if not enough data is left, so the checks can't be forgotten.

## Recursive descent

For structured text such as arithmetic expressions or a small programming language, a *recursive descent* parser has one function per grammar rule, each calling the others. The Rust interpreter course builds one: a tokenizer turns characters into tokens, and the parser turns tokens into a syntax tree.

## Why parsers are a security hotspot

Parsers sit at the boundary where untrusted data enters a program. Most memory-corruption exploits in file viewers, browsers and network services start with a malformed input that the parser handled wrongly. Strict, simple, well-tested parsers, and fuzzing them with random inputs, prevent whole classes of bugs.

## Common mistakes

- **Accepting partial input.** `"80abc"` is not port 80; check that all input was consumed.
- **Not checking lengths before reading.**
- **Being lenient by default.** Each accepted oddity is something the rest of the program must handle.

## Where you'll meet it

The formatting and parsing lessons in C practice, header parsing in malware analysis, malformed input in Go protocols, the tokenizer and parser in the Rust interpreter course, and every lesson that reads stdin.
