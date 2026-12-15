---
related: hash, hash-table, bit-mask, binary-search, wal
---
A Bloom filter is a compact data structure that answers "might this item be in the set?" It can say **definitely not**, or **probably yes**. It never gives a false negative, but it sometimes gives a false positive. In return it uses a tiny fraction of the memory a full set would need.

## How it works

A Bloom filter is an array of *m* bits, all initially 0, plus *k* different hash functions.

- **Add** an item: hash it *k* ways, and set the *k* bits those hashes point to.
- **Check** an item: hash it the same *k* ways. If any of those bits is 0, the item was never added. If all are 1, it probably was, though other items might have set those bits between them.

```go
type Bloom struct {
    bits []uint64
    k    uint
}

func (b *Bloom) positions(key []byte) []uint {
    h1, h2 := fnv64a(key), murmur64(key)            // two base hashes
    m := uint(len(b.bits) * 64)
    pos := make([]uint, b.k)
    for i := uint(0); i < b.k; i++ {
        pos[i] = uint(h1+uint64(i)*h2) % m          // double hashing gives k hashes
    }
    return pos
}

func (b *Bloom) Add(key []byte) {
    for _, p := range b.positions(key) { b.bits[p/64] |= 1 << (p % 64) }
}

func (b *Bloom) MayContain(key []byte) bool {
    for _, p := range b.positions(key) {
        if b.bits[p/64]&(1<<(p%64)) == 0 { return false }  // definitely absent
    }
    return true                                            // probably present
}
```

## Tuning it

The false-positive rate depends on bits per item and the number of hash functions. With about 10 bits per item and *k* = 7, it's roughly 1%. Each halving of the rate costs a little under 5 more bits per item. You choose the size from how many items you expect and the error rate you can tolerate.

## Where it's used

The idea is to avoid expensive work for things that are almost certainly not there:

- **Databases and LSM-tree storage engines** (LevelDB, RocksDB, Cassandra) keep a Bloom filter per file on disk. A lookup skips every file whose filter says "definitely not", avoiding most disk reads.
- **Caches** check whether something is worth looking up at all.
- **Network systems** test membership in huge blocklists cheaply.

## Its limits

- You **can't remove** items: clearing a bit might erase evidence of another item. *Counting* Bloom filters use small counters instead of bits to allow deletion.
- You **can't list** the items in it.
- As it fills beyond its design size, the false-positive rate climbs steeply.

## Common mistakes

- **Treating "probably yes" as yes.** Always confirm with the real data.
- **Correlated hash functions**, which make the bits cluster and raise the error rate.
- **Undersizing**: size it for the maximum item count, not today's.

## Where you'll meet it

The Bloom filter lessons in the Go database and storage courses, and LSM-tree storage engines in the query execution course.
