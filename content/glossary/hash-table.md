---
related: hash, linked-list, bloom-filter, binary-search, hmac
---
A hash table stores key–value pairs and finds a value by its key in roughly constant time, however many entries it holds. It runs a hash function over the key to compute an index into an array of *buckets*, and looks only there. Python's `dict`, Go's `map`, Rust's `HashMap` and the symbol tables inside compilers are all hash tables.

## How a lookup works

1. Hash the key to a number: `h = hash("apple")`.
2. Reduce it to a bucket index: `i = h % capacity` (or `h & (capacity - 1)` when capacity is a power of two).
3. Search that bucket for the key, comparing it in full, since different keys can land in the same bucket.

## Collisions

Two keys mapping to the same bucket is a *collision*, and it's unavoidable. Two classic ways to handle it:

**Separate chaining:** each bucket holds a linked list of entries.

```c
struct entry { const char *key; int value; struct entry *next; };
struct entry *buckets[1024];

int *lookup(const char *key) {
    for (struct entry *e = buckets[hash(key) % 1024]; e; e = e->next)
        if (strcmp(e->key, key) == 0) return &e->value;
    return NULL;
}
```

**Open addressing:** everything lives in the array itself. On a collision, probe the next slot (*linear probing*) until you find the key or an empty slot. It's cache-friendly; Rust's `HashMap` uses a sophisticated variant (SwissTable).

## Load factor and resizing

The *load factor* is entries ÷ buckets. As it rises, chains grow or probes get longer and lookups slow down. Tables therefore grow, usually doubling, when the load factor passes a threshold (often 0.75), *rehashing* every entry into the larger array. The occasional resize is expensive, but averaged over all inserts the cost stays constant (*amortised* O(1)).

## Choosing the hash function

It must be deterministic and spread keys evenly. It also matters for security: if attackers can predict the hash, they can send thousands of keys that all collide, turning every lookup into a slow linear search (*hash flooding*, a denial-of-service attack). Rust's default `SipHash` and Go's per-process random seed exist for this reason. Cryptographic strength isn't needed, only unpredictability.

## Common mistakes

- **Comparing only hashes.** Equal hashes don't mean equal keys.
- **Mutating a key after inserting it**, so it now hashes to a different bucket and can't be found.
- **Relying on iteration order.** It's unspecified, and Go deliberately randomises it.

## Where you'll meet it

The hash table lessons in C data structures, `HashMap` in Rust, `map` in Go, symbol tables in the interpreter course, and indexes in the Go database course.
