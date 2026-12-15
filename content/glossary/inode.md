---
related: file-descriptor, wal, checksum, setuid, offset
---
An inode is the record a Unix file system keeps for each file, describing everything about it except its name: its size, owner, permissions, timestamps, link count, and where on disk its data blocks are. The name lives separately, in a directory, which maps names to inode numbers.

## Names and files are separate

A directory is just a list of entries, each pairing a name with an inode number:

```
directory "/home/ana":
  notes.txt   → inode 4182
  photo.jpg   → inode 5530
  backup.txt  → inode 4182    (a hard link: same file, second name)
```

`ls -i` shows inode numbers, and `stat file` shows the inode's contents. Because names only point at inodes:

- **Hard links** are several names for one inode. The inode's *link count* tracks how many.
- **Renaming** within a file system just edits directory entries; the data never moves.
- **Deleting** (`unlink`) removes a name and decrements the link count. The data is freed only when the count reaches zero **and** no process still has the file open. That's why deleting a huge log file that a program still writes to doesn't free any space.

## What an inode contains

| Field | Example |
|---|---|
| type and permissions | regular file, `rw-r--r--`, plus setuid/setgid/sticky bits |
| owner and group | uid 1000, gid 1000 |
| size | 18,204 bytes |
| timestamps | modified, accessed, inode changed |
| link count | 2 |
| block pointers or extents | where the data is on disk |

In the classic design, the inode holds 12 *direct* pointers to data blocks, then a *single indirect* pointer to a block full of pointers, then double and triple indirect pointers for very large files. Modern file systems such as ext4 use *extents* instead: (start block, length) runs, which describe large contiguous files compactly.

## Running out

Many file systems create a fixed number of inodes when formatted. Millions of tiny files can exhaust them while plenty of disk space remains: `df -i` shows inode usage, and the error is still "No space left on device".

## Common mistakes

- **Assuming deleting a file frees space immediately.** Not while it's still open.
- **Confusing hard and symbolic links.** A symlink is its own small file containing a path; a hard link is another name for the same inode, and can't cross file systems.

## Where you'll meet it

The Go file systems course, where you build inode and block allocation yourself, `stat` and file metadata in Linux internals, and forensics, where inode timestamps help reconstruct events.
