---
title: Shifts, Rotates and Bit Fields
summary: Variable shifts take their count in cl. Use them to extract and replace bit fields and to rotate words, the way hashes, flags and protocols pack data.
minutes: 40
difficulty: medium
tags: bit-manipulation, instructions
id: asm-intermediate/shifts-and-bit-fields
mode: harness
---
Hardware and protocols pack many small values into one word. A page-table entry holds a 40-bit frame number plus a dozen 1-bit flags. An IPv4 header keeps the version (4 bits) and header length (4 bits) in a single byte. A hash function mixes its state by rotating words. Reading or writing one of those **bit fields** comes down to the shifts and masks you met in [the popcount lesson](/learn/asm-first-steps/popcount). This lesson adds the variable shift amount, rotates, and one important hardware quirk.

## Picturing a field

Number the bits from 0 (least significant) to 63. A field is described by its lowest bit `lo` and its width `len`. Here is an 8-bit field at `lo = 4` in a 16-bit value:

```
bit:     15  12 11   8 7    4 3    0
x      = 1010  1011  1100  1101          0xABCD
field  =       ^^^^  ^^^^                bits 4..11 = 1011 1100 = 0xBC
```

**Extracting** a field moves it down to bit 0 and throws away everything else:

```
x >> 4             = 0000 1010 1011 1100     0x0ABC
mask = (1<<8) - 1  = 0000 0000 1111 1111     0x00FF
(x >> 4) & mask    = 0000 0000 1011 1100     0x00BC
```

**Replacing** a field is three steps: clear the old bits, line the new value up with the field, and OR it in:

```
clear:  x & ~(mask << lo)
place:  (v & mask) << lo
result: clear | place
```

The `v & mask` part is easy to forget and it matters. If `v` has bits set above `len`, shifting them left puts them on top of the neighbouring fields and corrupts them.

The **mask of `len` ones** is `(1 << len) - 1`: one 1-bit shifted up to position `len`, minus one, gives the `len` bits below it all set. For `len = 0` it gives 0, an empty field, which is correct.

## Shift counts live in cl

Shifts and rotates take their count either as an immediate (`shr rax, 12`) or **in the register `cl`** (`shr rax, cl`). No other register works: `shl rax, dl` is an assembler error ("operand type mismatch"). This dates back to the 8086, whose shift-by-variable instructions were wired to `CL`, and the encoding has never changed. (CPUs with the BMI2 extension add `shlx`, `shrx` and `sarx`, which take the count from any register, but you can't rely on every machine having them.)

This causes trouble in one common situation: **`rcx` is also the fourth argument register.** A function like `set_bits(x, lo, len, v)` receives `v` in `rcx`, so the first `mov ecx, ...` destroys `v` unless you have already copied it somewhere else, such as `r8`.

The usual move is `mov ecx, esi` (a 32-bit copy is enough, since only `cl` is used). A small `lo` or `len` arrives as an `unsigned`, a 32-bit argument, so `esi` and `edx` are the right registers to read anyway.

## The count is masked

Here is the quirk. The CPU doesn't shift by `cl`. It shifts by **`cl` modulo the operand width**:

- 64-bit operands use the low 6 bits of the count (0 to 63),
- 32-bit operands use the low 5 bits (0 to 31).

Measured on real hardware:

| Code | Count | Result |
|---|---|---|
| `mov eax, 1` / `shl rax, cl` | 3 | `0x8` |
| same | 64 | `0x1` (64 mod 64 = 0: no shift at all!) |
| same | 65 | `0x2` |
| `mov eax, 1` / `shl eax, cl` | 32 | `0x1` |
| same | 40 | `0x100` (40 mod 32 = 8) |

Two consequences:

1. **`(1 << len) - 1` can't produce a 64-bit mask of 64 ones**, because `shl rax, 64` doesn't shift. That's why the task keeps `len` below 64. It's also why C calls a shift by the full width or more *undefined behaviour*: different CPUs do different things, and x86 does this.
2. **Build 64-bit masks in a 64-bit register.** `shl eax, cl` with `len = 40` gives `1 << 8`, so the "mask" is only 8 bits wide. The bug is silent for narrow fields and only shows for wide ones.

One more detail: a shift by a count that masks to 0 changes **no flags at all**. A shift by a nonzero count sets ZF and SF from the result, and puts the last bit shifted out in CF.

## Rotates

`rol` and `ror` are shifts where the bits that fall off one end come back in at the other:

```
rol (8 bits) by 1:   1011 0100  ->  0110 1001
                     ^ top bit wraps round to bit 0
```

The operand size decides where the wraparound happens. `rol eax, cl` rotates the 32 bits of `eax` (the top bit 31 comes back at bit 0), and as with any 32-bit write the upper half of `rax` becomes zero. `rol rax, cl` rotates all 64. The count is masked in the same way (mod 32 or mod 64), and for a rotate that's exactly the "`n % 32`" a rotate should do.

C has no rotate operator. You write it with two shifts, and compilers recognise the pattern. `gcc -O2` compiles

```c
uint32_t rotl(uint32_t x, unsigned n) { return (x << (n & 31)) | (x >> (-n & 31)); }
```

to

```asm
    mov eax, edi
    mov ecx, esi
    rol eax, cl
    ret
```

(The `& 31` forms avoid C's undefined shift by 32 when `n` is 0.)

## A worked example: a page-table frame

An x86-64 page-table entry keeps a physical frame number in **bits 12 to 51**, a 40-bit field. Because the position is fixed, every shift can be an immediate:

```asm
# uint64_t pte_frame(uint64_t pte)
pte_frame:
    mov rax, rdi
    shr rax, 12                 # field down to bit 0
    movabs rcx, 0xFFFFFFFFFF    # 40 ones: too wide for a 32-bit immediate
    and rax, rcx
    ret

# uint64_t pte_set_frame(uint64_t pte, uint64_t frame)
pte_set_frame:
    movabs rcx, 0xFFFFFFFFFF    # mask at bit 0
    and rsi, rcx                # trim the new value to 40 bits
    shl rsi, 12                 # move it into position
    shl rcx, 12                 # move the mask into position
    not rcx                     # ones everywhere except the field
    and rdi, rcx                # clear the old frame
    or rdi, rsi                 # insert the new one
    mov rax, rdi
    ret
```

On `pte = 0x8000000123456063`, `pte_frame` returns `0x123456`, and `pte_set_frame(pte, 0xABCDE)` gives `0x80000000ABCDE063`. The flag bits at both ends are untouched. Passing `frame = ~0` gives `0x800FFFFFFFFFF063`: the trimming step stops the extra bits from spilling into bits 52 to 63.

Recall from the popcount lesson that `and` takes at most a 32-bit immediate, sign-extended. A wide constant like 40 ones must go through a register (`movabs` or `mov` loads a full 64-bit constant). In your task the field position and width arrive in registers, so you build the mask at run time with `shl` by `cl` instead.

## Common mistakes

- **The count in the wrong register.** Only `cl` works. Copy the count with `mov ecx, ...` immediately before the shift that needs it.
- **Destroying the fourth argument.** In a four-argument function, save `rcx` before the first `mov ecx, ...`.
- **A 32-bit mask.** Building the mask in `eax` and shifting `eax` gives a wrong mask for `len >= 32`. The test `get_bits of 63 ones` catches it.
- **Not trimming `v`.** `set_bits ignores high bits of v` checks this.
- **`sar` on unsigned data.** `sar` copies the sign bit down, so extracting a field near bit 63 gives extra ones. Use `shr` (`get_bits top bit` catches this).
- **A 64-bit rotate for a 32-bit value.** `rol rax, cl` sends the top bits up into bits 32 to 63 instead of back round to bit 0.

## Your task

`get_bits` is the extract recipe with `lo` and `len` in registers. `rotl32` is short once you have chosen the right operand size. `set_bits` is the replace recipe, and it is the four-argument function: plan where `v` goes before you touch `cl`, and note that the mask is needed twice (to trim `v` and, shifted and inverted, to clear the field).
