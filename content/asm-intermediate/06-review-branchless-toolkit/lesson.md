---
title: "Review: A Branch-Free Toolkit"
summary: A consolidation exercise. Combine cmov, setcc, sign extension and shifts in three small routines. No new instructions.
minutes: 30
difficulty: medium
kind: review
tags: flags, bit-manipulation, arrays
id: asm-intermediate/review-branchless-toolkit
mode: harness
---
This is a **review lesson**. Nothing here is new. Each function combines two or three tools from the last five lessons, and the twist is in how they fit together. Read the reminders, then plan each function on paper before you write it.

## The tools, side by side

| Tool | What to remember |
|---|---|
| `movsx r32/r64, byte ptr [...]` | Widens a signed byte. `movzx` would turn -5 into 251. |
| `cmovcc reg, reg` | Register or memory source, no immediate. Doesn't change the flags. |
| `setcc r8` | Writes one byte, 0 or 1. Clear the rest of the register, but do it *before* the compare, or with `movzx` afterwards. |
| `test rax, rax` | Sets SF from bit 63 and ZF if zero. A one-instruction "is it negative?". |
| Signed conditions | `l`, `le`, `g`, `ge`, `s` |
| Unsigned conditions | `b`, `be`, `a`, `ae` |
| `lea` | A free `a + b*{1,2,4,8} + c`. Doesn't touch the flags. |
| Shift counts | Only in `cl`, masked to 6 bits for 64-bit operands. |
| Argument registers | `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9`. `rcx` is the 4th argument *and* the shift-count register. |

## clamp_byte: two cmovs in a row

You want `x < 0 ? 0 : x > 255 ? 255 : x` for a signed 64-bit `x`. That's the clamp from [the first course](/learn/asm-first-steps/clamp), but without jumps. The plan:

1. Put the two possible replacement values, 0 and 255, in spare registers **first**, because `cmov` can't take immediates (and a `xor` to make the zero would wreck flags if it came later).
2. Start with `x` in `rax`. Ask "is it negative?" and conditionally replace it with 0.
3. Ask "is it above 255?" (signed, although after step 2 the value can't be negative) and conditionally replace it with 255.

Trace it for three inputs:

| `x` | after step 2 | after step 3 |
|---|---|---|
| -5 | 0 (negative, replaced) | 0 (not above 255) |
| 100 | 100 | 100 |
| 2^40 | 2^40 | 255 |

The tests include `1L << 40` and `-(1L << 40)`. Their low 32 bits are zero, so a version that tests only `edi` sees 0 and returns 0 for both. Use the full 64-bit register.

## count_in_range: compare, combine, add

For each signed byte `p[i]`, add 1 to the count if `lo <= p[i] <= hi`. Without branches, each element contributes `(p[i] >= lo) & (p[i] <= hi)`, which is two `setcc`s combined with `and`.

Plan the registers before writing anything, because four arguments are live:

| Value | Register on entry |
|---|---|
| `p` | `rdi` |
| `n` | `rsi` |
| `lo` | `edx` (a 32-bit `int`) |
| `hi` | `ecx` (a 32-bit `int`) |

So the loop index and the scratch values can't use `rcx` or `rdx`. `r8` to `r11` are free and caller-saved, a good place for them.

**What width to compare in?** `lo` and `hi` are `int`s, 32 bits. The ABI leaves the upper 32 bits of `rdx` and `rcx` **unspecified** for 32-bit arguments, so don't compare against `rdx` as a 64-bit value. Either sign-extend the byte to 32 bits and compare with `edx` and `ecx`, or widen all three to 64 bits with `movsx`/`movsxd` and compare those. Both work. Mixing the two doesn't.

Why not compare as bytes? Because `lo` and `hi` may lie outside the byte range. With `lo = 200`, no signed byte qualifies (the largest is 127). Truncated to a byte, 200 would be `0xC8` = -56, and many bytes would wrongly qualify. The test `out-of-byte range matches none` uses exactly this.

A quick check of the sign handling: the byte `0xFB` is -5 as `int8_t`. With `lo = -10` and `hi = -1`, `movsx` gives -5 and it counts. `movzx` would give 251 and it wouldn't. The test `negative range (signed bytes)` expects 2 for its array.

The flags are a one-at-a-time resource: each `cmp` replaces the previous flags, so each `setcc` must come straight after *its own* compare. Then combine the two bytes with `and`, widen the result with `movzx`, and add it to a 64-bit count (the return type is `size_t`).

When `lo > hi` nothing can satisfy both conditions, and the `and` takes care of that without any special case.

## nibble_at: a computed shift

A hexadecimal digit is 4 bits, so digit `idx` occupies bits `4*idx` to `4*idx + 3`. That is the `get_bits` extraction from [the shifts lesson](/learn/asm-intermediate/shifts-and-bit-fields) with `len = 4` fixed and `lo` computed:

- `idx * 4` is one `lea` (scale 4, no base), written straight into the count register.
- Shift `x` right by `cl`, then keep the low 4 bits with `and`.

For `x = 0x123456789abcdef0`: digit 0 is `0`, digit 8 is `8`, digit 15 is `1`. The largest shift is 60, well below the 64 where the count would wrap.

## Common mistakes

- Making a zero with `xor` *between* a compare and the `cmov`/`setcc` that needs its flags.
- Using unsigned conditions (`cmova`, `setae`) on signed values. -1 becomes "above" 255.
- Putting the loop index in `rcx` or `rdx` in `count_in_range` and overwriting `hi` or `lo`.
- Loading bytes with `movzx`, or comparing as bytes when the bounds are ints.
- Forgetting to widen the `setcc` result before adding it to a 64-bit count.

## Your task

Implement `clamp_byte`, `count_in_range` and `nibble_at`. Conditional jumps are allowed for the loop in `count_in_range`, but the decisions inside the loop and in the other two functions can all be made with `cmov` and `setcc`.
