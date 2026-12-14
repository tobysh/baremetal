---
title: Sign and Zero Extension
summary: Bytes and 32-bit ints must be widened before you add them to a 64-bit total. movzx widens unsigned values, movsx and movsxd widen signed ones.
minutes: 30
difficulty: easy
tags: instructions, arrays, signed-unsigned
id: asm-intermediate/sign-and-zero-extend
mode: harness
---
In [the first course](/learn/asm-first-steps/sum-array) every array held `long`s, so each element was exactly as wide as a register. Real data is rarely that tidy. Text is bytes, pixels are bytes, network headers are 16-bit words, and most C code uses 32-bit `int`. Sooner or later you load something narrow into a 64-bit register, and the CPU needs you to answer one question: **what goes in the bits the value does not fill?**

## Why there is a choice at all

A register has 64 bits. A byte has 8. When you load a byte, the top 56 bits of the register must be filled with *something*, and the bits in memory do not say what they mean. The byte `0xC8` (binary `1100 1000`) is 200 if you read it as `uint8_t`, and -56 if you read it as `int8_t`. Only your C type knows which.

Recall two's complement from [the absolute-value lesson](/learn/asm-first-steps/absolute-value): in 8 bits, -56 is stored as 256 - 56 = 200 = `0xC8`. In 64 bits, -56 is stored as 2^64 - 56 = `0xFFFFFFFFFFFFFFC8`. So to keep the *value* the same when you widen:

- an **unsigned** value gets zeros on top: `0xC8` becomes `0x00000000000000C8` = 200. This is **zero extension**.
- a **signed** value gets copies of its top bit (the sign bit) on top: `0xC8` becomes `0xFFFFFFFFFFFFFFC8` = -56, and `0x48` (72) becomes `0x0000000000000048` = 72. This is **sign extension**.

Sign extension works because a negative two's-complement number is "all ones above the interesting part". Copying the sign bit upward adds exactly the right run of ones (or zeros, for a positive number), and the value does not change.

## The instructions

| Instruction | Source sizes | Fills the top with | C type it suits |
|---|---|---|---|
| `movzx` | 8 or 16 bits | zeros | `uint8_t`, `uint16_t`, `unsigned char` |
| `movsx` | 8 or 16 bits | the sign bit | `int8_t`, `int16_t`, `signed char` |
| `movsxd` | 32 bits | the sign bit | `int32_t`, `int` |
| `mov r32, ...` | 32 bits | zeros (automatically) | `uint32_t`, `unsigned` |

Two details in that table matter.

**There is no `movzx` from 32 bits.** It is not needed: in 64-bit mode, every instruction that writes a 32-bit register (`eax`, `edx`, `r8d`, ...) zeroes the upper 32 bits of the full register. So `mov edx, dword ptr [rdi]` *is* the 32-to-64 zero extension. The assembler rejects `movzx rax, dword ptr [rdi]` with "operand size mismatch".

**Writes to 8- and 16-bit registers do not do this.** `mov al, [rdi]` changes only the low byte and keeps the other 56 bits of `rax`. The asymmetry is history: the 8- and 16-bit rules come from the 8086 and 386 and had to stay compatible, while AMD chose the zeroing rule when it designed the 64-bit extension. Here is the difference on real hardware, starting from `rax = 0x1122334455667788` and `cl = 0xC8`:

| Instruction | `rax` afterwards |
|---|---|
| `mov al, cl` | `0x11223344556677C8` (old bits kept) |
| `movzx rax, cl` | `0x00000000000000C8` |
| `movsx rax, cl` | `0xFFFFFFFFFFFFFFC8` |
| `mov eax, -56` | `0x00000000FFFFFFC8` (zero-extended: 4294967240, not -56) |
| then `movsxd rax, eax` | `0xFFFFFFFFFFFFFFC8` |

The fourth line is worth staring at. A negative 32-bit number in `eax` is *not* a negative 64-bit number in `rax`. To use a signed 32-bit value in 64-bit arithmetic, extend it with `movsxd` first.

### Size keywords

With a register source, the register name tells the assembler the source size. With a memory source it can't know, so you must say it:

```asm
movzx edx, byte ptr [rdi]       # 8-bit load, zero-extended
movsx rdx, word ptr [rdi]       # 16-bit load, sign-extended
movsxd rdx, dword ptr [rdi]     # 32-bit load, sign-extended
```

Leave out `byte ptr` and GNU as stops with "ambiguous operand size for `movzx'".

`movzx edx, ...` and `movzx rdx, ...` give the same 64-bit result (writing `edx` clears the top half anyway). The `edx` form is one byte shorter, which is why compilers prefer it. You can't take the same shortcut for `movsx`: `movsx edx, byte ptr [rdi]` sign-extends only to 32 bits and then zeroes the top 32, so -1 would become `0x00000000FFFFFFFF`.

You may also meet the old one-register forms: `cbw`, `cwde` and `cdqe` sign-extend `al`, `ax` and `eax` in place (`cdqe` is `movsxd rax, eax`). Their cousin `cqo` appears in the division lesson.

## Operand sizes must match

Arithmetic instructions need both operands the same size. `add rax, edx` is an assembler error ("register type mismatch"), and that's helpful: it forces you to decide how `edx` should be widened. The fix is never to change `rax` to `eax`. That would make the total 32 bits wide, and it would wrap around above about 4 billion.

## A worked example: summing `int16_t`

Here is the loop for an array of **signed 16-bit** values. Your task uses different element types, but the structure is the same:

```asm
# long sum_i16(const int16_t *p, size_t n)
sum_i16:
    xor eax, eax                        # total = 0 (clears all of rax)
    xor ecx, ecx                        # i = 0
.Lloop:
    cmp rcx, rsi                        # i < n ? n is a size_t, so unsigned
    jae .Ldone
    movsx rdx, word ptr [rdi + rcx*2]   # p[i], sign-extended 16 -> 64
    add rax, rdx                        # total += p[i]
    inc rcx
    jmp .Lloop
.Ldone:
    ret
```

Two things change with the element type:

1. **The extension.** Signed or unsigned, and from which width.
2. **The scale.** The address of `p[i]` is `p + i * sizeof(element)`, so the scale is 1 for bytes, 2 for 16-bit words and 4 for 32-bit ints. With scale 1 you can just write `[rdi + rcx]`.

### Tracing the wrong extension

Take the bytes `{200, 100}` in memory (`0xC8`, `0x64`):

| Step | Loaded with `movzx` | Total | Loaded with `movsx` | Total |
|---|---|---|---|---|
| `p[0]` = `0xC8` | 200 | 200 | -56 | -56 |
| `p[1]` = `0x64` | 100 | 300 | 100 | 44 |

Both columns are "correct", but for different C types. If the array is `uint8_t` the answer is 300; if it is `int8_t` (the same bits!) it is 44. The bug where you pick the wrong one is sneaky: it only shows up when an element has its top bit set. An array of small positive numbers sums correctly either way.

## What the compiler does

`gcc -O1` compiles `long s = 0; for (size_t i = 0; i < n; i++) s += p[i];` with `const int8_t *p` to a loop whose heart is:

```asm
.L3:
    movsx rcx, byte ptr [rax]    # p[i], sign-extended
    add rdx, rcx
    add rax, 1                   # walks a pointer instead of an index
    cmp rax, rdi                 # rdi was set to p + n
    jne .L3
```

Change the type to `uint8_t` and the only difference is `movzx ecx, byte ptr [rax]`. Change it to `int32_t` and you get `movsxd rcx, dword ptr [rax]` and `add rax, 4`. The C type picks the instruction, and that's why disassembly is full of `movzx` and `movsx`.

## Common mistakes

- **`movsx` and `movzx` swapped.** The tests `sum_u8 {200,100} = 300` and `sum_i8 treats 200 as -56` check exactly the trace above. A result of 44 where 300 was expected (or the reverse) means the extension is wrong.
- **`mov edx, dword ptr [...]` for a signed `int32_t`.** Negative elements become numbers near 4 billion. The fixed tests may pass, but `sum_i32 random arrays` will not.
- **A 32-bit total.** Adding into `eax` wraps at 32 bits; `sum_i32 does not wrap at 32 bits` adds two 2,000,000,000s to catch it.
- **Wrong scale.** `[rdi + rcx]` for 4-byte elements reads overlapping bytes from the middle of neighbouring ints.
- **Loading a byte with `mov dl, [..]` and adding `rdx`.** The top 56 bits of `rdx` are whatever was there before.

## Your task

You will write three sums that differ only in the load: signed bytes, unsigned bytes and signed 32-bit ints, each into a 64-bit total. For each one, ask the two questions from the example: how wide is an element (the scale), and is it signed (`movsx`/`movsxd`) or unsigned (`movzx`)? Remember that `n` can be 0, so test before the first load.
