---
related: byte, printable, nul, hexadecimal, base64
---
ASCII (American Standard Code for Information Interchange) is the character encoding that assigns the numbers 0 to 127 to letters, digits, punctuation and a set of control codes. It dates from the 1960s, but it is still the foundation of text in every language you'll use here: UTF-8, the encoding used almost everywhere today, is identical to ASCII for those first 128 values.

## The layout

ASCII is organised so that useful operations are cheap:

| Range | Contents |
|---|---|
| 0–31 | control codes: `\0` (0), tab (9), newline (10), carriage return (13), escape (27) |
| 32 | space |
| 48–57 | digits `'0'` to `'9'` |
| 65–90 | upper case `'A'` to `'Z'` |
| 97–122 | lower case `'a'` to `'z'` |
| 127 | delete |

Because the digits are consecutive, `c - '0'` turns a digit character into its value. Because upper and lower case differ by exactly 32 (one bit, `0x20`), `c | 0x20` lower-cases a letter and `c & ~0x20` upper-cases it.

## Characters are numbers

In C a character literal like `'A'` is just the integer 65, so you can do arithmetic on characters directly:

```c
int value_of(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;  // hex digit
    return -1;
}
```

Rust distinguishes `b'A'` (a `u8`, 65) from `'A'` (a Unicode `char`). Go's `'A'` is a `rune`, and indexing a string gives bytes.

## ASCII and UTF-8

UTF-8 encodes every character outside ASCII as two to four bytes, each with the top bit set (128–255). That design means ASCII text is already valid UTF-8, and byte-oriented code that only looks for ASCII delimiters (spaces, commas, newlines) works on UTF-8 unchanged.

## Common mistakes

- **Assuming one character is one byte.** That is only true for ASCII. `"café"` is five bytes in UTF-8.
- **Using `toupper` on raw bytes in C.** It takes an `int` that must be `EOF` or an `unsigned char` value; passing a negative `char` is undefined. Cast to `unsigned char` first.
- **Forgetting Windows line endings.** Text from Windows ends lines with `\r\n` (13, 10); a trailing `\r` breaks comparisons.

## Where you'll meet it

Character arrays and parsing in C, hex and Base64 encoding in the crypto course, string extraction and printable checks in malware analysis, and protocol parsing anywhere text is sent as bytes.
