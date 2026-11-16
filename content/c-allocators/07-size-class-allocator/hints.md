Treat this as two allocators behind one interface: fixed-slot pools (one flag per slot) and the heap you already have. Decide which one owns a request, or a pointer, before you do anything else with it.
===
In `classes_alloc`: return NULL for size 0. A size up to 16 prefers the small pool, a size up to 64 the large pool. Scan that one pool's flags for the lowest free slot and mark it used. If that pool has no free slot, or the size is above 64, return `heap_alloc(n)`. Do not try the other pool.
===
In `classes_free`: NULL returns 0. Convert the pointer with `(uintptr_t)p` and test whether it lies inside each pool's array. Inside a pool, it must satisfy `off % slot_size == 0` and that slot's flag must be set; otherwise return -1 and change nothing. Clear the flag to free. Everything outside both pools goes to `heap_free`. Test: fill a pool, free one slot, allocate again, and expect that same address back.
