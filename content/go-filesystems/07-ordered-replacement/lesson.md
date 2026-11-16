---
title: Order a Safe File Replacement
summary: Publish initialized data before freeing the previous file blocks.
minutes: 40
difficulty: medium
id: go-filesystems/ordered-replacement
---
You overwrite a file with new contents. The simplest implementation modifies the existing blocks in place, and a crash halfway leaves a file that is part old and part new. A safer pattern never touches the live data until the replacement is complete: write the new version somewhere else, then **switch** to it with one small step.

## The ordering

With one block, the replacement is four writes, in this order:

1. **alloc**: mark a fresh block as allocated (reserve it so nobody else takes it).
2. **data**: write the new contents into the fresh block.
3. **inode**: change the file's inode pointer from the old block to the fresh one. This is the **publication point**: before it, readers see the old file; after it, the new one.
4. **free**: mark the old block free so its space can be reused.

Every crash cut is then safe:

| crash after | inode points at | consequence |
|---|---|---|
| nothing | old block (allocated, initialised) | unchanged |
| alloc | old block | fresh block leaked |
| data | old block | fresh block leaked, holding unreferenced data |
| inode | fresh block (allocated, initialised) | old block leaked |
| free | fresh block | complete |

Compare a wrong order. If `free old` came before `inode`, a crash between them leaves the inode pointing at a freed block. If `inode` came before `data`, a crash between them publishes a block full of whatever the disk held before: **uninitialised data**, which can be another file's old contents. Both are exactly what the previous lesson's crash enumeration is designed to catch.

## Safe is not atomic

Look at the table again: after a crash you may have a **leaked** block, and a reader sees either the entire old file or the entire new one but never a mix. That is *write ordering*. It does not guarantee all-or-nothing recovery of larger changes (several files, or a directory plus its file); that needs a journal, which is the next lesson.

## The real-world version

Applications do the same thing with files: write the new contents to a temporary file in the same directory, `fsync` it, `rename` it over the old name (rename within one filesystem replaces the target atomically), then `fsync` the directory so the rename itself is durable. Each step maps to a step above: the temp file is the fresh block, `fsync` makes the data durable before publication, and `rename` is the inode write.

Two warnings the model hides. A `write` call returns once the kernel has accepted the data, not once it is on disk, and drives may reorder writes unless the system issues cache flushes, so without `fsync` the order here is not guaranteed. Also, the pattern costs extra space and a second copy while it runs.

## Your turn

Implement `Replacement(old, fresh, value)` returning exactly four writes in this order. `Block` names the target, and `Value` is `value` only for the data write and zero for the rest. The hidden tests cut after every write and check that the pointer always names initialised, allocated data.
