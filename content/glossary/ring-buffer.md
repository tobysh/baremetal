---
related: buffer, channel, backpressure, uart, atomic
---
A ring buffer (or circular buffer) is a fixed-size queue stored in an array, where reading and writing positions wrap around to the start when they reach the end. It never allocates or moves data after creation, which makes it ideal for streams of data flowing between a producer and a consumer: keyboard input in a kernel, audio samples, log records, network packets.

## How it works

Keep two indexes: `head`, where the next item is written, and `tail`, where the next item is read. Both move forwards and wrap around:

```
capacity 8, holding 4 items:
index:  0   1   2   3   4   5   6   7
        .   .   C   D   E   F   .   .
                ↑ tail          ↑ head
```

## A simple version

Using free-running counters and a power-of-two capacity avoids the classic "is it full or empty?" ambiguity:

```c
#define CAP 256                     // must be a power of two
struct ring { uint8_t data[CAP]; size_t head, tail; };   // counters only ever increase

int ring_push(struct ring *r, uint8_t b) {
    if (r->head - r->tail == CAP) return -1;   // full
    r->data[r->head & (CAP - 1)] = b;          // mask = cheap modulo
    r->head++;
    return 0;
}

int ring_pop(struct ring *r, uint8_t *out) {
    if (r->head == r->tail) return -1;         // empty
    *out = r->data[r->tail & (CAP - 1)];
    r->tail++;
    return 0;
}
```

The number of items is always `head - tail`, even after the counters wrap around their own maximum, because unsigned subtraction wraps too.

## Full or empty?

If you store wrapped indexes instead of counters, `head == tail` could mean either completely empty or completely full. The usual fixes are to keep a separate count, to always leave one slot empty, or to use free-running counters as above.

## When it's full

You have to choose a policy:

- **Reject** the new item (as above), pushing back on the producer: *backpressure*.
- **Overwrite** the oldest item, which is right for "the most recent N log lines" or audio where stale data is worthless.
- **Block** the producer until there's room.

## Lock-free with one producer and one consumer

If exactly one thread writes `head` and exactly one writes `tail`, the buffer needs no lock, only atomic loads and stores with acquire/release ordering so the data is visible before the index moves. Interrupt handlers use this to pass bytes to the main kernel loop, and Linux's `io_uring` shares ring buffers between user space and the kernel.

## Common mistakes

- **Non-power-of-two capacities with masking**: `& (CAP - 1)` only works for powers of two; otherwise use `%`.
- **The full/empty ambiguity.**
- **Updating the index before writing the data** in a concurrent buffer.

## Where you'll meet it

The ring buffer lessons in C data structures, keyboard and serial input buffers in the OS course, buffered channels in Go (which are ring buffers inside), and streaming in the networking and protocols courses.
