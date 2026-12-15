---
related: hash-table, recursion, integer-overflow, bloom-filter, iterator
---
Binary search finds a value in *sorted* data by repeatedly halving the range it could be in. Look at the middle element: if it's the target, you're done; if the target is smaller, discard the upper half; if larger, discard the lower half. Each step throws away half the remaining candidates, so even a billion items take at most about 30 comparisons.

## The algorithm

```c
// Returns the index of key in a[0..n), or -1.
long bsearch_int(const int *a, size_t n, int key) {
    size_t lo = 0, hi = n;                 // search the half-open range [lo, hi)
    while (lo < hi) {
        size_t mid = lo + (hi - lo) / 2;   // not (lo + hi) / 2: that can overflow
        if (a[mid] < key)      lo = mid + 1;
        else if (a[mid] > key) hi = mid;
        else                   return (long)mid;
    }
    return -1;
}
```

## Why it's fast

| Items | Linear search (worst case) | Binary search (worst case) |
|---|---|---|
| 1,000 | 1,000 comparisons | 10 |
| 1,000,000 | 1,000,000 | 20 |
| 1,000,000,000 | 1,000,000,000 | 30 |

It runs in O(log n) time. The price is that the data must be sorted, and kept sorted as it changes.

## Famous for being hard to get right

Binary search is short, but its edge cases have tripped up professionals for decades:

- **Overflow in the midpoint:** `(lo + hi) / 2` overflowed in Java's standard library for years once arrays passed a billion elements. `lo + (hi - lo) / 2` can't overflow.
- **Off-by-one bounds:** mixing inclusive and exclusive ends loops forever or skips the last element. Pick a convention, such as half-open `[lo, hi)`, and stick to it.
- **Infinite loops:** setting `lo = mid` instead of `mid + 1` can stop the range from shrinking.

## Searching for a boundary

Often you want not "is it here?" but "where would it go?": the first element ≥ the key (*lower bound*). The same loop without the equality case gives exactly that, which is useful for insertion points, ranges and duplicates. Binary search also works on *answers*: find the smallest buffer size that works, the first bad commit (`git bisect`), the largest load a server can take.

## In the standard libraries

C has `bsearch`, Rust has `slice::binary_search` (returning `Ok(index)` or `Err(insertion_point)`) and `partition_point`, and Go has `sort.Search` and `slices.BinarySearch`.

## Common mistakes

- **Searching unsorted data**, which gives wrong answers without any error.
- **Signed/unsigned mix-ups** with `mid - 1` when `mid` is 0 and unsigned.

## Where you'll meet it

The binary search lessons in C data structures, sorted indexes and B-trees in the Go database course, and boundary-finding problems in the practice courses.
