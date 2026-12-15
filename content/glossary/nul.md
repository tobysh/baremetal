---
related: ascii, buffer, buffer-overflow, byte, printable
---
NUL is the byte with value 0, written `'\0'` in C. It is not the digit `'0'` (which is 48) and not a null pointer. Its main job in C is to mark where a string ends.

## NUL-terminated strings

C has no string type that knows its own length. A "string" is just a pointer to the first character, and the convention is that the characters continue until a NUL byte:

```
"Hi" in memory:  'H'  'i'  '\0'
                  72  105    0
```

Every standard string function relies on this: `strlen` counts bytes until it finds the NUL, `strcpy` copies up to and including it, and `printf("%s")` prints until it reaches it. A string of *n* characters therefore needs *n + 1* bytes of storage.

## What goes wrong without it

If the NUL is missing, these functions keep reading past the end of your buffer into whatever memory follows, until they happen to hit a zero byte. That might print garbage, leak secrets from neighbouring memory, or crash. The most common causes:

```c
char name[4];
strncpy(name, "Toby", sizeof name);  // copies 4 bytes, no room for '\0': NOT terminated
name[sizeof name - 1] = '\0';        // the usual fix, truncating to "Tob"
```

`strncpy` is notorious for this: if the source is as long as the limit, it doesn't add a terminator. `snprintf` always terminates, which is why lessons prefer it.

## NUL padding

Fixed-size fields in file formats and structs are often *NUL-padded*: a 16-byte name field holding `"main"` stores the four letters followed by twelve zero bytes. When reading such a field you must not assume it is terminated, because a name using all 16 bytes has no room for one. Copy it with an explicit length and add your own terminator.

## Common mistakes

- **Allocating `strlen(s)` bytes.** You need `strlen(s) + 1`.
- **Treating binary data as a string.** Binary data may contain zero bytes anywhere, so `strlen` stops early. Track lengths explicitly.
- **Confusing NUL and NULL.** NUL is a byte value; `NULL` is a pointer that points nowhere.

## Where you'll meet it

Character arrays and string handling in C data, the off-by-one and unbounded-copy bugs in the C security course, fixed-size name fields in executable headers, and the boundary between C and Rust, where `CString` adds the terminator Rust strings don't have.
