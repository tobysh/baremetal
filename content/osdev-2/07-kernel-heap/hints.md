Start with one descriptor `{0, 256, free}` in `heap_init`. Keep the descriptors in address order, so the blocks next to block `i` are `i - 1` and `i + 1`.
===
`heap_alloc`: return NULL if `n == 0` or `n > 256` *before* rounding, then round up with `(n + 7) & ~7`. Find the first free block with `len >= n`. If it is larger than `n`, insert a new free descriptor after it holding the remainder (shift later entries up) and shrink it; if the table already has 32 descriptors, return NULL without changing anything.
===
`heap_free(p)`: find the descriptor whose start equals `p` **and** is busy, else return -1. Mark it free. If the previous descriptor is free, add this length to it and remove this entry (shift later entries down); then check the next descriptor the same way, remembering that your index may have changed. Draw the table after each call; it should match the trace in the lesson.
