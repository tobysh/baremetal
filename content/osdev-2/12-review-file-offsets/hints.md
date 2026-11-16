Keep each descriptor's state (`open` and `offset`) in its own struct, apart from the 32 bytes of file data. `files_init` fills the file with `0..31` and closes all four slots.
===
`file_open`: find the lowest slot that is not open, set it to open with offset 0, and return its index (or -1 if none). `file_close`: check `0 <= fd < 4` and that the slot is open before touching it; mark it closed and return 0, else return -1.
===
`file_read`: validate the descriptor the same way, then compute `left = 32 - offset`, shorten `n` to `left` if it is larger, copy `n` bytes starting at `file_data[offset]`, add the number actually copied to the offset, and return it. A read at EOF returns 0, not -1. Test a closed descriptor, a reopened slot (offset must restart at 0) and reading to the end with one big request.
