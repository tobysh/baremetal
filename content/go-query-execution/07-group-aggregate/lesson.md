---
title: Grouping with NULL Values
summary: Group nullable keys, distinguish COUNT(*) from COUNT(value), and compute nullable sums.
minutes: 40
difficulty: medium
id: go-query-execution/group-aggregate
---
`SELECT key, COUNT(*), COUNT(value), SUM(value) FROM t GROUP BY key` collapses many rows into one result row per distinct key. It looks simple, and NULL changes the rules in three places.

## NULL in the key: one shared group

In SQL, `NULL = NULL` is not true (it is unknown), so two NULL keys are never "equal" in a comparison. `GROUP BY` is the exception: it treats all NULL keys as **one group**. If your code stores keys in a Go map, a `Value{N, Valid}` struct has a trap: two NULL keys with different leftover `N` fields are different map keys. **Normalise a NULL key** (set `N` to zero) before using it as a map key.

## NULL in the value: skipped by COUNT(value) and SUM

- `COUNT(*)` counts every row in the group.
- `COUNT(value)` counts only rows whose value is not NULL.
- `SUM(value)` adds only the non-NULL values, and when there are **none** the result is **NULL, not 0**. Zero would claim "we added up some numbers and got nothing", while NULL says "there was nothing to add". The `Sum.Valid` field carries that difference.

## A worked example

Rows as `(key, value)`:

```
(1, 7)   (NULL, 2)   (1, NULL)   (NULL, 3)   (2, NULL)
```

Groups appear in order of first appearance: key 1, then NULL, then key 2.

| Key | Rows | Count | Sum |
|---|---|---|---|
| 1 | 2 | 1 | 7 |
| NULL | 2 | 2 | 5 |
| 2 | 1 | 0 | NULL |

Key 2 has one row but no usable value, so its sum is NULL, not 0. Empty input produces no groups at all, and not one group with zero rows: `SELECT COUNT(*) FROM t` without a `GROUP BY` returns a row of zero, but a grouped query over nothing returns nothing.

## Keeping the output deterministic

A Go map iterates in random order, so you cannot build the result by ranging over it. Keep an ordered slice of groups and a map from key to **slice position**: look the key up, append a new group the first time you see it, then update the group in place. Real databases usually hash-aggregate and then sort, or sort first and aggregate runs. This model fixes "first seen" so tests are exact.

## What the model skips

Values are signed 64-bit integers and the inputs are guaranteed not to overflow (real systems must decide what `SUM` does on overflow). There is no `AVG`, `MIN`/`MAX`, `HAVING`, or `DISTINCT` aggregate, and everything lives in memory. A real executor also has to spill to disk when the number of groups exceeds memory.

## Your turn

Implement `Aggregate(rows) []Group`. Run the starter for the public example, then check yourself against the table above, including the all-NULL-value group. Do not mutate the input.
