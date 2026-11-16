State is the 16-byte array, `head`, `count` and a `closed` flag. Write at `(head + count) % 16`; read from `head`. Never look at array slots outside the live range.
===
`pipe_write`: if `closed`, return -1 (even for length 0). Otherwise copy bytes while there is input left and `count < 16`, and return how many you copied. A full pipe copies none and returns 0.
===
`pipe_read`: if `n == 0` return 0. If `count == 0`, return 0 when `closed` (EOF) and -1 when still open. Otherwise copy up to `n` bytes from `head`, advancing `head` modulo 16 and decrementing `count`. Closing must not clear the buffer, so drain the buffered bytes before EOF. Test a write that wraps past the end of the array.
