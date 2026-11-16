The queue is a circular array of 8 slots plus `head` (the oldest entry) and `count`. Only the `count` entries starting at `head` (wrapping modulo 8) are live; anything else in the array is stale.
===
`sleep_on`: return -1 if the task is not `READY` or `count == 8`, without touching anything. Otherwise store the task at `items[(head + count) % 8]`, increment `count`, set the task `BLOCKED`, and return 0.
===
`wake_one`: if `count == 0` return NULL. Otherwise take `items[head]`, set `head = (head + 1) % 8`, decrement `count`, mark the task `READY`, and return it. Test with more than 8 operations in total so the indices wrap, and with two queues at once.
