---
title: Capstone: A Replicated Key-Value Store
summary: Apply only committed log entries, preserve retry identities, and reconstruct a store after a simulated restart.
minutes: 50
difficulty: hard
tags: distributed-systems, replication, capstone
id: go-distributed/capstone-replicated-kv
---
This capstone joins the pieces of the track. Earlier lessons built a leader that replicates a log and a follower that accepts it. Replication only gets the same list of commands onto several machines. A **key-value store** is what you get when each machine **applies** those commands, in order, to its own state.

## Three positions in the log

At any moment the log has three boundaries, and the whole lesson is about not confusing them:

```
index:      1    2    3    4    5    6
log:       [a]  [b]  [c]  [d]  [e]  [f]
            |_________|    |____|     |__|
             applied        committed   uncommitted
                 ^              ^
              Applied          commit
```

- **Committed** means a majority of servers have the entry, so no future leader can lose it. Only committed entries are safe to act on.
- **Applied** is how many entries this state machine has already executed.
- The tail beyond `commit` may be discarded when leadership changes. If you applied it, a client could read a value that later vanishes.

Indices here are **counts**, so `commit = 4` means "the first four entries are committed". `Apply(log, commit)` runs entries `[Applied, commit)` and then sets `Applied = commit`.

## Retries and request identity

Clients retry after timeouts, and a timeout does not mean the request failed. The first copy may have been committed already, so the retry becomes a **second log entry** for the same request. Without protection, the command runs twice, which is harmless for "set x to a" but not for an increment, or for a "set" that arrives after a newer write.

The fix is a stable **request ID** carried inside each command. The state machine remembers which IDs it has applied and ignores a repeat. Two details matter:

- The **first committed** command with an ID wins, even when the retry has a different payload, because the retry is by definition the same request.
- The record of IDs must be part of the replicated state, rebuilt from the log, and not a cache that lives only on the leader. Otherwise a new leader would have forgotten which requests had run.

## A worked example

Four log entries (`ID: key = value`): `r1: x=a`, `r2: y=b`, `r1: x=zzz` (a retry of r1 with a different value), `r3: x=c`.

- `Apply(log, 2)`: `x=a`, `y=b`, `Applied = 2`.
- `Apply(log, 4)`: entry 3 is a retry of `r1`, so it does nothing. Entry 4 is a new request (r3) and overwrites `x`. Result `x=c`, `y=b`, `Applied = 4`. Different IDs may update the same key.
- `Apply(log, 4)` again changes nothing: repeating a commit is safe.
- `Apply(log, 3)` after reaching 4 fails: commit counts never go backwards. So does `Apply(log, 5)`, which is beyond the log.

## Invalid calls change nothing

If entry 3 were malformed JSON, `Apply(log, 4)` must fail **and leave the store exactly as it was**, with `Applied` still at the old value and no half-applied entries. So decode every newly committed command into a temporary slice first, check each ID and key, and only then touch the maps. That is the same validate-then-commit habit as the journal in the filesystem track.

Note one subtlety: a duplicate entry still counts as applied. `Applied` advances by the number of log entries consumed, not by the number of values written.

## Restart

A restarted server begins with an empty store and rebuilds it by replaying the committed prefix. Because application is deterministic, `NewStore().Apply(log, 4)` gives `x=c`, `y=b`, with the seen-IDs set rebuilt as well, which is why retry protection survives the restart.

## What the exercise leaves out

The caller supplies the commit boundary. There is no election recovery, no discovery of the commit index after a restart, no client network transport, and no linearizable reads (a read must itself be ordered with respect to writes, or a stale server can answer). Real systems also snapshot the state and truncate the log, so the log does not grow forever.

## Your turn

Implement `Store.Apply(log, commit)`. The starter runs the public example. The hidden tests replicate commands through the supplied leader, withhold a majority, retry requests, advance the commit in stages and rebuild a fresh store from the log.
