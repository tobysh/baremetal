---
related: buffer-overflow, bounds-check, ring-buffer, heap, nul
---
A buffer is a block of memory set aside to hold data temporarily, usually while it moves from one place to another. Reading a file, receiving from a socket, building a string, decoding an image: all of these pass bytes through buffers.

## A buffer has a capacity and a length

The most important thing to know about any buffer is two numbers:

- its **capacity**: how many bytes it can hold
- its **length**: how many of those bytes currently hold real data

In C neither is stored with the buffer. You keep them yourself, and every function that touches the buffer needs them passed in:

```c
char buf[256];                                 // capacity 256
ssize_t n = read(fd, buf, sizeof buf);         // n = how many bytes arrived
if (n > 0) fwrite(buf, 1, (size_t)n, stdout);  // use only the first n
```

Rust's `Vec<u8>` and Go's slices carry both numbers with them (`len` and `cap`), and indexing is bounds-checked.

## Why buffers exist

System calls are relatively expensive, so reading one byte at a time is slow. Buffering collects data into larger chunks: `stdio`'s `FILE` keeps an internal buffer so that many `fputc` calls turn into one `write`. The cost is that buffered output only appears when the buffer is flushed (on newline for a terminal, when full, or with `fflush`), which surprises people whose program crashes before the flush.

## Growing a buffer

When data doesn't fit, a dynamic buffer grows, usually by doubling its capacity, so appending stays cheap on average:

```c
if (len == cap) {
    size_t ncap = cap ? cap * 2 : 16;
    char *p = realloc(buf, ncap);
    if (!p) return -1;      // keep the old buffer on failure
    buf = p; cap = ncap;
}
buf[len++] = c;
```

## Common mistakes

- **Using the capacity instead of the length.** After `read` returns 10, only 10 bytes are valid; the rest is old data.
- **Writing without checking the capacity**, which is a buffer overflow.
- **Assuming a read fills the buffer.** `read` on a pipe or socket can return fewer bytes than asked. Loop until you have what you need.
- **`buf = realloc(buf, n)`.** If it fails you lose the only pointer to the old block.

## Where you'll meet it

`calloc`/`realloc` lessons in C memory, I/O in the Linux and networking courses, `Vec` and slices in Rust and Go, ring buffers in the data structures course, and overflow bugs in the security courses.
