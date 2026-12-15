---
related: buffer, bounds-check, stack-frame, use-after-free, undefined-behaviour
---
A buffer overflow happens when a program writes past the end of a buffer, into whatever memory comes next. In C nothing stops this: the language has no built-in bounds checking, so the write simply lands on neighbouring data. It is one of the oldest and most exploited classes of security bug.

## How it happens

```c
void greet(const char *name) {
    char buf[16];
    strcpy(buf, name);      // copies until the NUL, however long name is
    printf("Hello, %s\n", buf);
}
```

If `name` is 40 bytes long, `strcpy` writes 24 bytes past `buf`. Other usual suspects are `gets` (removed from the C standard for this reason), `sprintf` without a size, `scanf("%s")`, hand-written loops with `<=` instead of `<`, and lengths taken from untrusted input.

## What gets overwritten

- **On the stack**, a local buffer sits below the saved frame pointer and the return address. Overwriting the return address lets an attacker choose where the function "returns" to.
- **On the heap**, the overflow runs into the next allocation or the allocator's own headers, corrupting data or the free lists.
- **In globals**, it hits neighbouring variables, such as a flag that says whether the user is an administrator.

Reading past the end (an *over-read*) is also serious: Heartbleed leaked server private keys by returning memory beyond a buffer.

## Defences

1. **Bounds-check every write.** Use `snprintf`, `strlcpy`-style helpers or explicit length checks; never trust a length from input.
2. **Compiler and OS hardening:** stack canaries detect a smashed frame before `ret`, non-executable stacks stop injected code from running, and ASLR makes addresses hard to guess.
3. **Memory-safe languages:** Rust and Go check every index and panic instead of corrupting memory.
4. **Testing tools:** AddressSanitizer (`-fsanitize=address`) catches overflows the moment they happen.

## Common mistakes

- **Off-by-one in the terminator.** A 16-byte buffer holds 15 characters plus `'\0'`.
- **Checking the source size instead of the destination size.**
- **Signed lengths.** A negative length passes `if (len < sizeof buf)` and becomes huge in `memcpy`.

## Where you'll meet it

The unbounded-copy, off-by-one and stack-smashing lessons in the C security course, `snprintf` and safe string handling in C, sanitizers in the debugging course, and the reasons behind Rust's ownership rules.
