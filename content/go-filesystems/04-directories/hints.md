Write one helper that decides whether a name is acceptable (length 1 to 12, no `/`, no NUL, every byte below 128) and use it from both `EncodeDir` and `DecodeDir`. Then both functions agree on what is valid.
===
Decoding a record: the name is the first 12 bytes up to the first zero byte. Every byte after that first zero, up to byte 12, must also be zero. The inode number is `binary.BigEndian.Uint32(record[12:])`. Check the whole length is a multiple of 16 before reading anything.
===
Keep a `map[string]bool` of names seen so far and fail on the first repeat. Build the result in a new slice, and return `nil, err` as soon as anything is wrong so a caller can never use a half-decoded directory. Test an empty input, which must return an empty result and no error.
