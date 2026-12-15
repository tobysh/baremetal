---
related: checksum, idempotent, inode, quorum, crc-32
---
A write-ahead log (WAL) is a file that records every change *before* the change is applied to the main data. If the program or machine crashes halfway through an update, the log on restart says exactly what was intended, so the system can finish or undo the change instead of being left half-updated. Nearly every database and many file systems rely on one.

## The problem it solves

Updating data in place is dangerous. A bank transfer changes two balances; if power fails after the first write but before the second, money vanishes. Even a single page write can be *torn*: half old bytes, half new. A WAL makes the update safe by separating "decide what to do" from "do it".

## The rule

1. Append a record describing the change to the log.
2. **Force it to stable storage** (`fsync`) so it survives a crash.
3. Only now acknowledge the write to the client, and apply the change to the main data files, whenever convenient.

On restart, *recovery* replays the log: every change that reached the log is reapplied, so the data reflects everything that was acknowledged.

## A log record

```go
type Record struct {
    LSN     uint64 // log sequence number, increasing
    Key     []byte
    Value   []byte
    Deleted bool
}
// On disk: [length u32][crc32 u32][payload], appended sequentially.
```

The checksum lets recovery detect a torn last record, where the crash interrupted the append: it stops at the first record whose checksum fails, treating everything after as never written.

## Why it's fast as well as safe

Appending to the end of one file is the cheapest kind of write a disk can do, and many small changes can be grouped into one `fsync` (*group commit*). The scattered, expensive updates to the main data structures can then happen lazily in the background, batched together.

## Checkpoints

The log can't grow forever. Periodically the system writes all changes recorded so far into the main data files and notes a *checkpoint*. Log records before the checkpoint are no longer needed for recovery and can be deleted.

## Replaying must be safe to repeat

A crash can also happen *during* recovery, so replaying the same record twice must give the same result: applying records must be **idempotent**. "Set key K to V" is naturally idempotent; "add 10 to K" isn't, unless each page records the last LSN applied to it, so recovery can skip records already applied.

## Common mistakes

- **Acknowledging before `fsync`** (the data isn't durable yet).
- **No checksums**, so a torn final record is replayed as garbage.
- **Non-idempotent replay.**
- **Forgetting to `fsync` the directory** after creating a new log file.

## Where you'll meet it

The write-ahead log lessons in the Go database course, crash recovery in fault injection, journaling in the file systems course, and replicated logs in distributed systems.
