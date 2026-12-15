---
related: wal, quorum, backpressure, tcp, malformed
---
An operation is idempotent if doing it twice has the same effect as doing it once. Setting a light switch to "on" is idempotent; flipping it is not. In systems where messages can be lost, duplicated or retried, idempotency is what makes "just try again" safe.

## Examples

| Idempotent | Not idempotent |
|---|---|
| `x = 5` | `x += 5` |
| `DELETE /orders/42` | `POST /orders` (creates another order each time) |
| `PUT /users/7 {name: "Ana"}` | "append this line to the log" |
| "mark invoice 19 as paid" | "charge the card £20" |
| `mkdir -p dir` | `mkdir dir` (fails the second time) |

HTTP defines `GET`, `PUT`, `DELETE` and `HEAD` as idempotent; `POST` is not.

## Why retries need it

Across a network you often can't tell whether a request failed or only its *reply* was lost:

```
client ── charge £20 ──▶ server   (charges the card)
client ◀── ✗ reply lost ─ server
client ── charge £20 ──▶ server   (retry: charges again!)
```

If the operation isn't idempotent, a retry may do it twice. If you never retry, it may never happen. Making it idempotent lets you retry freely.

## Idempotency keys

The standard technique for operations that aren't naturally idempotent: the client generates a unique ID per *logical* request and sends it with every attempt. The server records which IDs it has processed, along with their results, and for a repeated ID returns the stored result instead of acting again:

```go
func (s *Server) Charge(ctx context.Context, req ChargeRequest) (Receipt, error) {
    if r, ok := s.store.ResultFor(req.IdempotencyKey); ok {
        return r, nil                      // already done: same answer, no new charge
    }
    r, err := s.payments.Charge(req.Card, req.Amount)
    if err != nil {
        return Receipt{}, err
    }
    s.store.SaveResult(req.IdempotencyKey, r)  // must be atomic with the charge in real systems
    return r, nil
}
```

Payment APIs such as Stripe use exactly this.

## Other places it matters

- **Message queues** usually guarantee *at-least-once* delivery, so consumers must tolerate duplicates.
- **Crash recovery:** a write-ahead log may be replayed more than once.
- **Infrastructure tools** such as configuration management describe *desired state* ("this file should contain X") precisely so that running them repeatedly is safe.

## Common mistakes

- **Generating a new key per retry**, which defeats the purpose. One key per logical operation.
- **Checking and acting non-atomically**, so two concurrent retries both pass the check.
- **Assuming "it's a PUT" makes the handler idempotent.** The implementation has to honour it.

## Where you'll meet it

Retries and idempotency keys in the Go services and distributed courses, WAL replay in the database course, and failure handling in the fault injection course.
