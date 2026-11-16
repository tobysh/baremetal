Write one range check and use it in both functions. Test `offset > 512` first; only then is `512 - offset` safe to compute, and the request fits when `len <= 512 - offset`. Avoid `offset + len`: it can wrap around.
===
Do the check before copying anything, and return -1 straight away on failure, so a request that does not fit leaves the disk untouched. Then copy `len` bytes with a simple loop (`disk[offset + i]`). `disk_init` sets all 512 bytes to zero.
===
Try these by hand: `(500, 8)` succeeds, `(505, 8)` fails and changes nothing, `(512, 0)` succeeds, `(513, 0)` fails, and `(10, (size_t)-1)` fails without crashing.
