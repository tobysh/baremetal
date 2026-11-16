---
title: Find Orphans and Duplicate Owners
summary: Audit a block ownership graph without trusting inode pointers or bitmap state.
minutes: 40
difficulty: hard
id: go-filesystems/consistency-check
---
After a crash, or after a bug, a filesystem's metadata can disagree with itself. A checker (`fsck`) compares independent views of the same facts and reports where they disagree. This lesson gives you two views of every data block:

- the **allocation bitmap**: "is this block marked in use?"
- the **ownership graph**: "which inodes actually point at this block?"

In a healthy filesystem they agree: a block is marked used exactly when something points at it, and exactly one thing does.

## The four disagreements

For each block in the data region `[DataStart, NBlocks)`:

| Bitmap | Pointers | Name | Meaning |
|---|---|---|---|
| used | none | **Orphan** | allocated but unreachable, so space is leaked |
| free | at least one | **Dangling** | a file points at a block the allocator may hand out again |
| any | two or more | **Duplicate** | two owners (or one inode listing it twice) will overwrite each other |
| n/a | outside the region | **Invalid** | a pointer to a metadata block or past the end of the device |

They are not equally dangerous. An orphan only wastes space. A dangling pointer or a duplicate can cause **data loss**: the next file written may land in a block another file still believes it owns.

## A worked example

Five blocks, data region starting at block 2. Bitmap: blocks 0 to 2 used, block 3 free, block 4 used. Inode A points at `[2, 3]` and inode B at `[2]`.

Count the references per data block: block 2 has two, block 3 has one, block 4 has none.

```
Orphan:    [4]   used, nobody points at it
Dangling:  [3]   somebody points at it, but it is marked free
Duplicate: [2]   A and B both claim it
Invalid:   []
```

A second image: four blocks, data from block 1, everything marked used, one inode listing `[9, 9, -1, 1]`. Blocks 2 and 3 are used with no owner, so they are orphans. The pointers 9, 9 and -1 are outside the data region, and **each occurrence is reported**: `Invalid: [-1 9 9]`, sorted.

## Report, do not repair

The checker returns evidence and changes nothing. Automatically "fixing" a duplicate by freeing the block would delete another file's data. A real tool decides based on policy: clone the block for one owner, ask the administrator, or move orphans to `lost+found`.

## Never trust the input

The image comes from a possibly damaged disk. Check the geometry first: `len(Used)` must equal `NBlocks`, and `0 <= DataStart <= NBlocks`. If not, return `BadGeometry` and no findings, because indexing with bad numbers would panic or read the wrong thing. The bitmap bits for metadata blocks are ignored.

## What the model leaves out

Real checkers also verify directory trees, link counts, superblock copies and journal state, and they run on multi-gigabyte structures with their own memory limits. Here the graph is already decoded so you can focus on the counting.

## Your turn

Implement `Check(image) Report`. Count valid references into a slice first, then compare against the bitmap block by block. Do not mutate the input.
