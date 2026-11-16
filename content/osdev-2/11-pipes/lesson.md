---
title: A Bounded Pipe
summary: Move bytes through a circular pipe buffer and distinguish empty from EOF.
minutes: 35
difficulty: medium
tags: kernel, systems
id: osdev-2/pipes
mode: harness
---
A **pipe** is a one-way channel: one side writes bytes in, the other reads them out in the same order. It is how `a | b` connects two programs in a shell. The kernel keeps a small buffer between the two sides, and the interesting part is what happens at the edges: when the buffer is empty, when it is full, and when the writer goes away.

## A circular buffer

Capacity is 16 bytes, stored in `data[16]` with `head` (the index of the oldest byte) and `count` (how many bytes are buffered). To write a byte, store it at `(head + count) % 16` and increment `count`. To read a byte, take `data[head]`, move `head` to `(head + 1) % 16` and decrement `count`. The modulo makes the array wrap, so neither side ever shifts data around. A trace:

```
write 20 bytes "0123456789abcdefghij"  -> 16   only 16 fit; "ghij" is not accepted
write 1 byte                           -> 0    full: nothing transferred
read 5                                 -> 5    "01234", head = 5, count = 11
write 8 bytes "ABCDEFGH"               -> 5    room for 5: "ABCDE" wraps to slots 0..4
```

Both calls returned **less than requested**. That is normal and not an error: callers must loop over short writes and short reads.

## Three kinds of "nothing"

Reading 0 bytes of data can mean three different things, and the return value has to tell them apart:

| Situation | `pipe_read` returns |
|---|---|
| bytes are buffered | the number transferred (at least 1) |
| empty, writer still open | **-1**: nothing now, try again later |
| empty, writer closed | **0**: end of file |

A real blocking pipe would put the reader to sleep in the first empty case and wake it when data arrives (the previous lessons' wait queue and lock). This lesson uses nonblocking calls so the scheduler is not needed, and returns -1 instead of waiting.

## Closing the writer

`pipe_close_writer` marks the pipe closed. It **does not discard buffered bytes**: the reader must still receive everything that was written before the close, and only then sees end of file. In the trace above, after closing, a read of 32 bytes returns the 16 buffered bytes `56789abcdefABCDE` (including the wrapped part), and the next read returns 0.

A write after the close fails with -1, even a zero-length one (there is no one left to be sure the data reaches). A zero-length read on an open pipe returns 0 without checking anything else.

## What this model leaves out

There is one reader and one writer and no concurrency, so no lock is needed (a real pipe protects `head` and `count` under a lock and wakes sleepers). Real pipes also signal the writer when the **reader** goes away (`SIGPIPE`), guarantee that writes up to a size such as `PIPE_BUF` are not interleaved with other writers', and grow beyond 16 bytes.

## Your turn

Implement `pipe_init`, `pipe_write`, `pipe_read` and `pipe_close_writer`. Write the copy loops byte by byte, stopping when the request is satisfied or the buffer is full (or empty).
