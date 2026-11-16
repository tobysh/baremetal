---
title: Directories Name Inodes
summary: Encode bounded directory records and reject ambiguous or malformed names.
minutes: 40
difficulty: hard
id: go-filesystems/directories
---
A file's inode says *what* the file is (its size, its blocks). It does not say what the file is *called*. Names live in **directories**, and a directory is itself just a file whose data is a list of `(name, inode number)` records. Keeping names out of the inode is what lets one inode have several names (hard links), and what lets you rename a file by editing the directory without touching the file.

## The record format

This lesson fixes a simple on-disk format. Every record is exactly **16 bytes**:

```
bytes 0..11   name, ASCII, padded with zero bytes up to 12
bytes 12..15  inode number, big-endian uint32
```

So a directory with `notes -> 3` and `a -> 7` is 32 bytes:

```
6e6f746573 00000000000000 00000003    "notes", padding, inode 3
61 0000000000000000000000 00000007    "a", padding, inode 7
```

Records keep their order. An empty directory is valid: it is zero bytes.

## Why the rules are so strict

A parser for data read from disk must assume that data is corrupt, damaged or hostile. Each rule closes a specific hole:

- **Length divisible by 16.** Otherwise the last record is cut off, and you would read past the end of the slice.
- **Padding must be all zero after the first NUL.** The name `a\0x` would otherwise decode as `a` while carrying a hidden byte. Two different byte strings that mean the same name make comparisons and checksums unreliable.
- **No `/`, no NUL, ASCII only.** A path is split on `/`, so a name containing one could never be reached again. Non-ASCII bytes have more than one encoding, which opens spoofing and normalisation problems that this format avoids by refusing them.
- **Inode number zero is invalid.** Zero commonly means "no inode"; a record pointing at it is an error.
- **Names must be unique.** If `a` appeared twice, a lookup would need an arbitrary rule to choose one.

Encoding applies exactly the same validation, so you cannot write what you could not read back. When anything is wrong, return `nil` and an error and never a partly built result.

## Checks by hand

- `Encode([{"a",1},{"a",2}])` fails: duplicate name.
- Decoding the 32 bytes above with the last byte removed fails: 31 is not divisible by 16.
- Setting a padding byte after `notes` (byte 6, say) to a nonzero value fails: a nonzero byte after the name has ended.
- Decoding zero bytes returns an empty list and no error.

## What this skips

There are no `.` and `..` entries, no paths (only single names), and no variable-length records. Real filesystems use variable-length or indexed directories (ext4 uses a hashed tree) because scanning a flat list is slow for large directories. The skill you are practising is the careful decode of untrusted bytes.

## Your turn

Implement `EncodeDir` and `DecodeDir`. The starter runs the public example. Write the validation once and use it from both functions.
