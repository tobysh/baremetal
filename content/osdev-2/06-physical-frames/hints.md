The whole pool is one `uint64_t`: bit `i` is frame `i`, which lives at `BASE + 4096 * i`. `frame_take` scans `i` from 0 to 63 for a clear bit, sets it, and returns that address. If every bit is set it returns 0.
===
`frame_reserve(first, count)`: do nothing when `first >= 64`; otherwise clamp `count` to `64 - first` *before* you compute `first + count`, so the sum can never wrap. Then set each bit with `used |= 1ULL << i`. Setting a bit twice is harmless, which is what makes reserve idempotent.
===
`frame_release(addr)`: reject `addr < BASE`, an address at or beyond `BASE + 64 * 4096`, and any `(addr - BASE) % 4096 != 0`, and only then compute the index. Return -1 without changes if that bit is already clear; otherwise clear it with `used &= ~(1ULL << i)` and return 0. Test release of a free frame, of a misaligned address, and a double release.
