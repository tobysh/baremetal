Walk the heap with `first_block()` and `next_block()`, exactly as `heap_stats` does. Do not call `heap_alloc`, `heap_free` or `find_block`: the map must leave every counter untouched.
===
Keep one counter `n` of characters the full map needs. For each block, emit one `H`, then `b->size / 16` characters (`.` if `b->is_free`, otherwise `U`). Add to `n` for every character, written or not, and return `n`.
===
Write a character only when `cap != 0 && n < cap - 1` (leave room for the NUL). After the loop, if `cap` is not zero, store the NUL at `out[n < cap ? n : cap - 1]`. Check your function with `cap = 0`, `cap = 1` and a cap that is shorter than the map.
