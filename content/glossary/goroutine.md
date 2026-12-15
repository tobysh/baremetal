---
related: channel, thread, scheduler, data-race, deadlock
---
A goroutine is a lightweight task managed by the Go runtime rather than the operating system. You start one by putting `go` in front of a function call, and it runs concurrently with the rest of the program. Goroutines are cheap enough that a program can run hundreds of thousands of them at once.

## Starting one

```go
func fetch(url string, results chan<- string) {
    resp, err := http.Get(url)
    if err != nil {
        results <- url + ": " + err.Error()
        return
    }
    resp.Body.Close()
    results <- url + ": " + resp.Status
}

results := make(chan string)
for _, u := range urls {
    go fetch(u, results)       // each fetch runs concurrently
}
for range urls {
    fmt.Println(<-results)     // collect one result per URL
}
```

## Why they're cheap

An OS thread typically reserves megabytes of stack and every switch goes through the kernel. A goroutine starts with a stack of a few kilobytes that grows and shrinks as needed, and the Go runtime switches between goroutines itself in user space. Its scheduler multiplexes many goroutines onto a small number of OS threads (by default one per CPU core, set by `GOMAXPROCS`), using per-thread run queues and work stealing. When a goroutine blocks on a channel, a lock or the network, the runtime simply runs another one on that thread.

## Waiting for them

`main` returning ends the program, including any goroutines still running. To wait, use a channel as above, or a `sync.WaitGroup`:

```go
var wg sync.WaitGroup
for _, job := range jobs {
    wg.Add(1)
    go func() {
        defer wg.Done()
        process(job)
    }()
}
wg.Wait()
```

The `errgroup` package adds error propagation and cancellation through a `context.Context`.

## Goroutine leaks

A goroutine blocked forever on a channel that nobody will ever send to or receive from is never collected: its stack and everything it references stay alive. Servers that leak one goroutine per request slowly run out of memory. Give every goroutine a way to stop, usually a `context` that's cancelled, or a channel that's closed.

## Common mistakes

- **Sharing variables without synchronisation.** Goroutines run in parallel; use channels, mutexes or atomics, and run tests with `-race`.
- **Forgetting to wait**, so `main` exits before the work is done.
- **Starting unbounded numbers** of goroutines for unbounded input; use a worker pool or a semaphore.

## Where you'll meet it

The Go concurrency course, worker pools and pipelines, servers in the Go services course, and scheduling concepts in the OS course.
