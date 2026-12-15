---
related: idempotent, wal, backpressure, tcp, checksum
---
A quorum is the minimum number of replicas in a distributed system that must take part in an operation for it to count. With data copied to several machines, requiring a quorum, usually a majority, means the system keeps working when some machines fail, yet never ends up with two conflicting versions both believed to be correct.

## Why a majority

Any two majorities of the same group must share at least one member. With 5 replicas, a majority is 3; any two groups of 3 overlap. So if a write was acknowledged by a majority, any later majority read must include at least one replica that saw it.

| Replicas (N) | Majority | Failures tolerated |
|---|---|---|
| 3 | 2 | 1 |
| 5 | 3 | 2 |
| 7 | 4 | 3 |

To tolerate *f* failures you need 2*f* + 1 replicas. Even numbers add cost without adding tolerance: 4 replicas need 3 for a majority and still only survive 1 failure.

## Read and write quorums

Systems such as Dynamo and Cassandra let you choose a write quorum *W* and a read quorum *R*. If

```
R + W > N
```

then every read set overlaps every write set, so reads see the latest acknowledged write (using version numbers or timestamps to pick it). With *N* = 3, *W* = 2 and *R* = 2 is the common balanced choice; *W* = 3 and *R* = 1 makes reads fast and writes fragile.

## Split brain

Quorums are what stop *split brain*. If a network failure splits a 5-node cluster into groups of 3 and 2, only the side with 3 can reach a quorum, so only it accepts writes. The minority side refuses rather than diverging. Without this rule, both halves could accept conflicting writes, and there would be no way to merge them correctly afterwards.

## Consensus

Consensus protocols such as **Raft** and **Paxos** are built on majority quorums. A leader is elected by a majority vote, and a log entry is *committed* once a majority has stored it. Because any two majorities overlap, a new leader always has every committed entry. etcd, Consul and many databases use Raft for exactly this.

## The trade-off

Quorums buy consistency at the price of availability during partitions (a minority side stops accepting writes) and latency (every write waits for the slowest replica in the quorum). This is the trade-off the CAP theorem describes.

## Common mistakes

- **An even number of replicas**, paying for a node that adds no fault tolerance.
- **Counting the coordinator twice**, or counting replies from stale replicas.
- **R + W ≤ N** while expecting reads to see the latest writes.

## Where you'll meet it

The quorum, replication and leader-election lessons in the Go distributed systems course, and replicated logs built on write-ahead logs.
