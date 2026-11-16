---
title: Capstone: Replay a Metadata Journal
summary: Recover committed metadata transactions idempotently after every modeled crash point.
minutes: 40
difficulty: hard
id: go-filesystems/journal-recovery
---
The last lessons ordered single writes so a crash is never harmful. Many real operations touch several blocks that must change **together**: creating a file updates a bitmap, an inode and a directory. Ordering alone cannot make three writes atomic. A **journal** can.

## Redo journaling

Before changing the real ("home") locations, write a record of the intended changes to a separate journal area, and only then write a **commit marker**. After the marker is durable, install the changes at their home locations. If the machine crashes:

- **before the commit marker**: the transaction never happened, and the home locations are untouched. Recovery discards the journal.
- **after the commit marker**: the transaction is promised. Some home writes may not have happened, so recovery **replays** the records, and the result is the complete transaction.

A record means "set block `B` to value `V`". Because it assigns instead of adding, replaying it twice gives the same result. This is **idempotence**, and it is what lets recovery itself survive a crash and run again.

## A crash during recovery

Recovery performs home writes, and writes can fail. Take `Home = [1, 2]` and a committed journal with records `(0 → 9)` and `(1 → 8)`. The disk's fault injection makes its second write fail:

```
Recover → crash     Home = [9 2]   journal still {Committed, [(0,9) (1,8)]}   attempts = 2
```

Block 0 was updated, block 1 was not. The journal **must stay**, because it is the only record that block 1 still needs its value. Run recovery again, with no fault:

```
Recover → nil       Home = [9 8]   journal cleared                           attempts = 4
Recover → nil       Home = [9 8]   (nothing left to do)
```

Block 0 was written a second time, which is harmless. Clearing the journal is the **last** step, only after every write succeeded. If you cleared it first and then crashed, block 1 would be lost for good.

## Validate before writing

A journal read from disk can be damaged. If a record names a block outside `Home`, return `ErrJournal`, and check **every** record **before** applying the first, so you never apply half of a bad transaction. With records `(0 → 9)` and `(5 → 8)` on a two-block disk, `Home` must stay `[1 2]`, and the journal stays too, as evidence.

## Rules for this model

- If the journal is not committed, do nothing.
- Replay in order. If two records name the same block, the **last** value wins.
- Call `d.Write` for each record. On the first error, return it immediately and keep the whole journal.
- Do not reset the disk's fault-injection counters: the tests depend on them counting across restarts.

## What this model assumes

Records and the commit marker are atomic and ordered, which real journals have to *earn* with checksums over the records and a commit block written after a flush. It also ignores journal wrap-around and reuse, concurrent transactions and torn writes. Real filesystems such as ext4 journal metadata in much the same way, and the details above are where most of the engineering goes.

## Your turn

Implement `Recover(d *Disk) error`. Check each rule against the traces above.
