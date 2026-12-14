---
title: Branch-Free Code with cmov and setcc
summary: Turn a comparison into a value instead of a jump. cmovcc picks between two registers, setcc stores 0 or 1, and neither can be mispredicted.
minutes: 35
difficulty: medium
tags: flags, branching, instructions
id: asm-intermediate/cmov-and-setcc
mode: harness
---
So far, every `cmp` you have written was followed by a jump. You met `cmovl` once, in [the absolute-value lesson](/learn/asm-first-steps/absolute-value). This lesson makes the idea general: two instruction families read the same flags as the conditional jumps, but instead of choosing *where to go next* they choose *a value*.

## Why avoid a jump?

A modern CPU doesn't run one instruction at a time. It fetches and starts dozens of instructions ahead of the one that is finishing. When it reaches a conditional jump whose flags aren't ready yet, it can't wait, so it **predicts** which way the jump will go and keeps working down that path. A correct guess costs nothing. A wrong guess means throwing away all the work done on the wrong path and starting again, which typically costs 15 to 20 cycles.

Prediction works well for loops (the jump back is almost always taken) and for checks that nearly always go one way. It works badly for decisions that depend on unpredictable data: "is this random element bigger than the current maximum?" A **branch-free** version computes both candidates and picks one with an instruction that simply waits for the flags like any other input. There is nothing to predict and nothing to throw away.

This is not automatically faster. A `cmov` always waits for both of its inputs, while a well-predicted branch lets the CPU run ahead. Compilers weigh this up; you will see both styles in real code.

## Condition codes, once more

Every `jcc` has a `cmovcc` and a `setcc` twin with the same suffix and the same test:

| Suffix | Flags tested | Meaning after `cmp a, b` | Kind |
|---|---|---|---|
| `e` / `z` | ZF = 1 | `a == b` | either |
| `ne` / `nz` | ZF = 0 | `a != b` | either |
| `l` | SF ≠ OF | `a < b` | signed |
| `le` | ZF = 1 or SF ≠ OF | `a <= b` | signed |
| `g` | ZF = 0 and SF = OF | `a > b` | signed |
| `ge` | SF = OF | `a >= b` | signed |
| `b` / `c` | CF = 1 | `a < b` | unsigned |
| `be` | CF = 1 or ZF = 1 | `a <= b` | unsigned |
| `a` | CF = 0 and ZF = 0 | `a > b` | unsigned |
| `ae` / `nc` | CF = 0 | `a >= b` | unsigned |
| `s` / `ns` | SF = 1 / 0 | result negative / not | sign only |

Here are the actual flags after a few comparisons, measured on real hardware:

| `cmp a, b` | CF | ZF | SF | OF | signed says | unsigned says |
|---|---|---|---|---|---|---|
| `-1, 1` | 0 | 0 | 1 | 0 | less (SF ≠ OF) | above (CF = 0, ZF = 0) |
| `1, -1` | 1 | 0 | 0 | 0 | greater | below |
| `5, 5` | 0 | 1 | 0 | 0 | equal | equal |
| `LONG_MAX, -1` | 1 | 0 | 1 | 1 | greater (SF = OF) | below |

The last row shows why signed "less" is not just "SF is set". `LONG_MAX - (-1)` overflows, so the result *looks* negative (SF = 1), but OF = 1 says that sign is wrong. `l` tests SF ≠ OF, which handles exactly this case.

## cmovcc

`cmovcc dst, src` copies `src` into `dst` if the condition holds, and otherwise leaves `dst` alone. The rules:

- `dst` is a 16-, 32- or 64-bit **register**. There is no 8-bit `cmov`.
- `src` is a register or memory, **never an immediate**. `cmovl rax, 5` is an assembler error, so put the constant in a spare register first.
- It does not change the flags, so one `cmp` can feed several `cmov`s.
- With a 32-bit destination, the upper half of the 64-bit register is zeroed **even when the condition is false**. It counts as a write to `eax` either way.
- A memory source is **read even when the condition is false**. `cmovnz rax, [rdi]` does not protect you from a null `rdi`: the load happens anyway and faults.

```asm
# unsigned long umin(unsigned long a, unsigned long b)
umin:
    mov rax, rdi            # assume a
    cmp rsi, rdi            # b vs a
    cmovb rax, rsi          # b below a (unsigned)? take b
    ret
```

The pattern is always the same: put one candidate in the destination, compare, and conditionally overwrite it with the other.

## setcc

`setcc r/m8` writes **1** if the condition holds and **0** if not, into a single byte. Like `cmov`, it leaves the flags alone. Because it writes only 8 bits, the other 56 bits of the register still hold whatever was there. You can clean that up in two ways:

```asm
    xor eax, eax        # 1) zero first ...
    cmp rdi, rsi
    setl al             #    ... rax is now exactly 0 or 1

    cmp rdi, rsi        # 2) or extend afterwards
    setl al
    movzx eax, al
```

Option 1 has an ordering trap: **`xor` writes the flags too** (it clears CF and OF and sets ZF, because the result is zero). The `xor` must come *before* the `cmp`. If you write `cmp` then `xor`, the `setl` tests the flags of the `xor`, not of your comparison, and always gives 0.

Write `setl al`, not `setl eax`. Recent versions of GNU as accept the second spelling as a different instruction from the new APX extension, which most CPUs don't have. The program would assemble and then die with "Illegal instruction".

### A worked example: three-way compare

`cmp3(a, b)` returns -1, 0 or 1 for less, equal or greater. Two `setcc`s and a subtraction do it:

```asm
# int cmp3(long a, long b)
cmp3:
    xor eax, eax            # zeros first: xor clobbers the flags
    xor ecx, ecx
    cmp rdi, rsi            # flags from a - b
    setg al                 # al = 1 if a > b (signed)
    setl cl                 # cl = 1 if a < b (signed)
    sub eax, ecx            # 1 - 0 = 1, 0 - 0 = 0, or 0 - 1 = -1
    ret
```

The result is an `int`, so only `eax` counts. `sub eax, ecx` turns 0 - 1 into `0xFFFFFFFF`, which is -1 as a 32-bit value. Trace for `cmp3(-1, 1)`: the table above gives SF = 1 and OF = 0, so `setg` writes 0 and `setl` writes 1, and the function returns 0 - 1 = -1.

## Saturating arithmetic

"Saturating" means clamping to the limit instead of wrapping around. It is common in audio, graphics and counters that must never wrap. Unsigned addition overflows exactly when the 65th bit would be needed, and that bit is the carry flag:

```asm
# unsigned long sat_add(unsigned long a, unsigned long b)
sat_add:
    mov rcx, -1             # the limit, 0xFFFF...FFFF, prepared before the add
    mov rax, rdi
    add rax, rsi            # CF = 1 if the true sum does not fit
    cmovc rax, rcx          # on carry, use the limit instead
    ret
```

`sat_add(~0, 1)` gives `0xFFFF...FFFF` instead of 0. Subtraction is the mirror image: `sub` sets CF when it has to **borrow**, which happens exactly when the unsigned subtrahend is larger. That makes `c`/`b` the condition that "this would go below zero".

## How C compiles to this

`gcc -O2` turns `return a > b ? a : b;` for two `long`s into:

```asm
    cmp rsi, rdi
    mov rax, rdi            # mov does not touch the flags, so it can sit here
    cmovge rax, rsi
    ret
```

and `return a < b;` into `xor eax, eax` / `cmp rdi, rsi` / `setl al`, which is option 1 from above with the zero first.

## Common mistakes

- **The wrong family.** `cmovl` on unsigned data treats `0xFFFF...` as -1. The test `sat_sub treats values as unsigned` subtracts 1 from the largest unsigned value to catch this.
- **Zeroing after the compare.** Any `xor`, `add`, `sub`, `and` or `test` between the comparison and the `setcc`/`cmov` replaces the flags you meant to use.
- **A `setcc` result with garbage above it.** Returning `al` without clearing the rest of `eax` gives values like `0x7F3A01`.
- **Testing only 32 bits.** `test edi, edi` looks at bit 31 as the sign bit and ignores the top half. `sign_of 2^40` exists to catch it.
- **An immediate in `cmov`.** Load the constant into a register before the `cmp`.

## Your task

`max3` is the `max2` pattern applied twice. `sign_of` is a three-way comparison against zero, so think about which instruction sets the flags from a single register. `sat_sub` is the mirror of `sat_add`: what replaces the result on a borrow? Conditional jumps are allowed, but try to solve all three without them.
