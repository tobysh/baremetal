---
related: channel, ring-buffer, pipe, semaphore, tcp
---
Backpressure is a way for a receiver to slow down a sender when it can't keep up. Without it, a fast producer feeding a slow consumer either fills memory with an ever-growing queue or starts silently dropping data. With it, the slowness propagates backwards to the source, and the whole pipeline settles at the speed of its slowest stage.

## The problem

```
producer: 10,000 items/s ──▶ [ queue ] ──▶ consumer: 2,000 items/s
```

The queue grows by 8,000 items every second. With an unbounded queue, memory use climbs until the process is killed, and latency grows as items wait longer and longer. That's often worse than refusing work up front.

## The tools

1. **Bounded buffers that block.** The simplest and most common form. When the buffer is full, the producer waits.
   ```go
   jobs := make(chan Job, 100)   // at most 100 waiting
   jobs <- j                     // blocks when the consumers fall behind
   ```
   Unix pipes do the same: a writer blocks when the 64 KiB pipe buffer is full, which is why `producer | slow_consumer` uses bounded memory.
2. **Flow control in protocols.** TCP's receiver advertises a *window*: how many more bytes it can buffer. The sender may never have more than that in flight, so a slow application automatically slows the remote sender down. HTTP/2 and QUIC have per-stream windows.
3. **Rejecting work (load shedding).** A server at capacity answers `503 Service Unavailable` or `429 Too Many Requests` immediately instead of queueing. Clients back off and retry later.
4. **Limiting concurrency.** A semaphore caps in-flight requests, so excess callers wait or fail fast.
5. **Dropping deliberately.** For data where only the latest matters, such as metrics, video frames or sensor readings, overwrite or discard the oldest items, and count the drops.

## Choosing a policy

When a queue is full you must choose to **block** (propagate the slowness), **reject** (fail fast, let the caller decide) or **drop** (lose data on purpose). An unbounded queue is just a delayed, uncontrolled version of failure.

## Common mistakes

- **Unbounded queues anywhere in the pipeline**, which hide backpressure until memory runs out.
- **Blocking in the wrong place**, such as a network read loop that blocks on a full queue and stalls unrelated connections.
- **Retrying immediately after rejection**, which turns overload into a retry storm. Use exponential back-off with jitter.

## Where you'll meet it

Bounded channels and worker pools in Go concurrency, flow control in the protocols course, load shedding in Go services, pipes in the shell course, and TCP windows in networking.
