---
title: Capstone: Choose a Query Plan
summary: Choose scan and join strategies with a deterministic cost model and explicit tie-breaking.
minutes: 40
difficulty: hard
id: go-query-execution/cost-planner
---
A query can often be answered several ways, and the ways differ enormously in work. A **planner** (optimizer) estimates the cost of each candidate and picks the cheapest. It never runs them to find out; it compares *estimates* built from table sizes. This lesson builds the smallest honest version.

## The model

Each unit of cost stands for one row access or comparison. Given the sizes of the left and right tables, `L` and `R`:

| Join | Cost | Why |
|---|---|---|
| `nested` | `L * R` | compare every left row with every right row |
| `hash` | `3 * (L + R)` | build a hash table from one side, probe with the other (the 3 stands for hashing, inserting and probing) |
| `merge` | `L + R`, plus `4 * L` if the left is not sorted, plus `4 * R` if the right is not sorted | walk two sorted inputs together; sorting costs extra |
| `index` | `L * (2 + Matches)` | for each left row, probe an index on the right (only if `IndexRight`) |

The numbers are invented to be simple, not measured. A real optimizer uses statistics and learned constants, and the constants matter: change the 3 to a 6 and different plans win.

## Worked examples

`L = 1000, R = 2000`, an index on the right, one match per probe, nothing sorted:

- nested = 2,000,000
- hash = 3 * 3000 = 9,000
- merge = 3000 + 4000 + 8000 = 15,000
- index = 1000 * 3 = **3,000**

The index plan wins, so the result is `index` with cost 3000. Now remove the index but keep both inputs sorted: merge costs only 3000 and wins over hash at 9000.

**Ties.** With `L = R = 6`, nested is 36 and hash is also 36. The task says ties prefer nested, then hash, merge, index, so the answer is `nested`. Tie rules look pedantic, but without one the planner's output would depend on code order and its tests would be flaky.

**Size.** With a million rows on each side, nested costs 10^12, which does not fit in a 32-bit integer. Use `int64` for every cost. An empty table is fine: `L = 0` makes nested cost 0.

## Access path: separate decision

How the *left* table is read is chosen on its own: use `index` when a left index exists and `2 + Selected < L` (the index lookup costs about two reads plus one per selected row, which must beat reading all `L` rows), otherwise `scan`. With `L = 1000`, `Selected = 997` gives `999 < 1000` so it uses the index, while `Selected = 998` gives `1000 < 1000`, false, so it scans. The access choice does not depend on the join cost.

## What a plan can and cannot claim

The chosen plan is the cheapest **among the candidates you supplied, under these estimates**. It is not "the fastest query". Estimates of how many rows match come from statistics that can be wrong, often by orders of magnitude when data is skewed or columns are correlated, and a good optimizer is judged by how it copes with that, not only by its arithmetic. The model also ignores memory limits, disk locality and parallelism.

## Your turn

Implement `Choose(s Stats) Plan`. Compute each candidate's cost, then replace the current best **only when a cost is strictly smaller**, trying them in the tie order. The starter runs the first example above.
