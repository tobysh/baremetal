Ask of every write: "if the machine stopped right after this, is everything the inode points at already durable?" Publication is the inode write, so anything it exposes must come before it.
===
The order is reserve the new block, fill it, switch the pointer, then release the old block. The first two writes target `fresh`, the pointer write names `fresh`, and only the last write names `old`.
===
Return a slice literal with four `Write` values: kinds `"alloc"`, `"data"`, `"inode"`, `"free"`. Only the `"data"` write has a nonzero `Value`; use `value` there and `0` everywhere else. Run the starter with `Replacement(3, 7, 42)` and compare with the table in the lesson.
