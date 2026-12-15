---
related: goroutine, deadlock, backpressure, mutex, ring-buffer
---
A channel is a typed queue for passing values safely between concurrent tasks. One goroutine sends a value in; another receives it out. Channels are Go's central concurrency tool, summed up in its proverb: *don't communicate by sharing memory; share memory by communicating.* Rust has them too (`std::sync::mpsc`, `crossbeam`, Tokio's channels).

## The basics in Go

```go
ch := make(chan int)        // unbuffered
go func() { ch <- 42 }()    // send
v := <-ch                   // receive: v == 42
```

- **Unbuffered** channels make the sender and receiver meet: a send blocks until a receiver takes the value. This synchronises the two goroutines as well as passing data.
- **Buffered** channels (`make(chan int, 100)`) hold up to that many values. Sends block only when the buffer is full, and receives only when it's empty, which gives natural backpressure.

## Closing and ranging

The sender closes a channel to say "no more values". Receivers can loop until it's closed:

```go
func produce(n int) <-chan int {
    out := make(chan int)
    go func() {
        defer close(out)
        for i := 0; i < n; i++ {
            out <- i * i
        }
    }()
    return out
}

for sq := range produce(5) {
    fmt.Println(sq)   // 0 1 4 9 16
}
```

A receive on a closed channel returns the zero value immediately; `v, ok := <-ch` reports `ok == false` to tell you it's closed.

## select

`select` waits on several channel operations and runs whichever is ready first. It's how you add timeouts and cancellation:

```go
select {
case res := <-results:
    handle(res)
case <-ctx.Done():
    return ctx.Err()          // cancelled or timed out
case <-time.After(2 * time.Second):
    return errors.New("timeout")
}
```

## Rules that prevent panics and deadlocks

- Only the **sender** closes, and only once. Sending on a closed channel panics, and closing twice panics.
- A **nil** channel blocks forever, which is useful in `select` to disable a case.
- If every goroutine is blocked on channels, the runtime reports a deadlock.

## Channels or mutexes?

Use channels to pass ownership of data, distribute work and signal events. Use a mutex for protecting a piece of shared state, such as a cache or a counter. Both are idiomatic Go.

## Common mistakes

- **Sending with no receiver** on an unbuffered channel, which blocks forever.
- **Closing from the receiver side** while senders are still sending.
- **Forgetting to close**, so `range` loops never end.

## Where you'll meet it

The Go concurrency course (pipelines, fan-out, worker pools), the Go services and distributed courses, and `mpsc` in Rust concurrency.
