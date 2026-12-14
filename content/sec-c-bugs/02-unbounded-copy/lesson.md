---
title: Copying untrusted bytes
summary: Repair an unbounded copy by checking the destination capacity before changing memory.
minutes: 28
difficulty: easy
tags: security, defensive-programming
id: sec-c-bugs/unbounded-copy
mode: harness
---
An unbounded `memcpy(dst, src, n)` trusts the caller's length. A packet length or file field is a claim, not proof that the destination has that much room. An oversized copy can overwrite a neighbouring object even when the source contains no zero bytes.

## Two lengths, two owners

Every copy involves how much there is to read and how much room there is to write. The first often comes from the input. The second is a fact about your own program. A bug appears when the first is used as if it were the second.

## Why `memcpy` cannot help

It receives two addresses and a count. It has no way to know how big either object is.

## Reject or truncate?

Truncating keeps going with altered data. Rejecting tells the caller that something is wrong. For binary records, rejecting is usually right, because half a record means something else.

## This exercise

Here the interface has two independent bounds: the source contains `n` readable bytes, and the destination has `cap` writable bytes. A byte copy differs from a string copy: there is no terminator and embedded zeros are ordinary data. Decide whether the entire request fits before copying anything. This exercise rejects an oversized request rather than silently truncating it.

Treat zero length as a successful no-op, including when either pointer is NULL. For a nonempty request, both pointers must be non-NULL. The buffers do not overlap; overlapping moves would need `memmove`. A failed operation must leave every destination byte unchanged, so validation belongs before the write. In review, look for every route from an external length to a memory operation and identify the actual destination capacity.
