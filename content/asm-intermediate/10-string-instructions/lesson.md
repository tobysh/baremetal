---
title: The rep String Instructions
summary: stos, movs and scas work on strings of bytes with rdi and rsi as cursors, repeated by rep. Direction decides whether copies can overlap safely.
minutes: 50
difficulty: hard
tags: strings, memory, instructions
id: asm-intermediate/string-instructions
mode: harness
---
`memset`, `memcpy`, `memcmp` and `strlen` are loops over bytes, and x86 has had dedicated instructions for them since the 8086. They look strange at first, because their operands are **implied** rather than written. Once you know which registers they use, they become some of the most compact code you can write.

## The five string instructions

Each one handles **one element** and then moves its pointer(s) on to the next. The registers are fixed:

| Instruction | Does (with DF = 0) | Uses |
|---|---|---|
| `stosb` | `[rdi] = al`; `rdi += 1` | `al`, `rdi` |
| `lodsb` | `al = [rsi]`; `rsi += 1` | `al`, `rsi` |
| `movsb` | `[rdi] = [rsi]`; `rsi += 1`; `rdi += 1` | `rsi`, `rdi` |
| `scasb` | compare `al` with `[rdi]` (like `cmp al, [rdi]`); `rdi += 1` | `al`, `rdi` |
| `cmpsb` | compare `[rsi]` with `[rdi]` (flags as for `[rsi] - [rdi]`); both `+= 1` | `rsi`, `rdi` |

The register names are the clue: `rsi` is the **source index**, `rdi` the **destination index**. That's also why `memcpy(dst, src, n)` lists its arguments in that order: `dst` arrives in `rdi` and `src` in `rsi`, exactly where `movsb` wants them.

Each instruction comes in four sizes: `b` (1 byte, `al`), `w` (2, `ax`), `d` (4, `eax`) and `q` (8, `rax`). `stosq` stores all 8 bytes of `rax` and moves `rdi` by 8. `scasb` and `cmpsb` set the flags like a `cmp`. The others don't change the flags.

## rep: the loop in the prefix

On its own, a string instruction handles one element. A **prefix** repeats it, with `rcx` as the counter:

| Prefix | Meaning |
|---|---|
| `rep` | while `rcx != 0`: do the instruction, `rcx -= 1` |
| `repe` / `repz` | the same, but also stop after an element that compared **unequal** (ZF = 0) |
| `repne` / `repnz` | the same, but also stop after an element that compared **equal** (ZF = 1) |

`rep` goes with `movs` and `stos`. `repe` and `repne` go with `scas` and `cmps`, the two that compare. Three things follow from the definition:

- **The count is checked first.** With `rcx = 0` nothing happens at all: no memory is touched, the pointers don't move and the flags stay as they were.
- **Afterwards the registers say where it stopped.** `rdi` (and `rsi`) point just past the last element handled, and `rcx` holds the count not yet used.
- **Every register it uses is overwritten.** If you still need the original `rdi`, for example as a return value, copy it first.

So `memset(dst, c, n)` is nearly just a `rep stosb`:

```asm
mov rcx, rdx            # n
mov eax, esi            # c: stosb stores al, the low byte
rep stosb               # n times: [rdi] = al, rdi++
```

Running `rep stosb` with `rdi = buf` and `rcx = 5` leaves `rdi = buf + 5` and `rcx = 0`.

## The direction flag

The cursors move **forward** (`+1`) when the **direction flag DF** is 0, and **backward** (`-1`) when it is 1. `cld` clears DF and `std` sets it.

The System V ABI requires **DF = 0 on entry to every function and on return**. That rule is what lets any function use `rep movsb` without a `cld` first. It also means that if *you* execute `std`, you must execute `cld` before you `ret`, and before you call anything. A function that returns with DF set breaks its caller in strange ways: any later string instruction runs backwards, including the `rep movsb` and `rep stosb` the C library uses inside `memcpy` and `memset` for large sizes. The tests check DF after `move_bytes` returns.

## Overlapping copies: why direction matters

`memcpy` may assume the source and destination don't overlap. `memmove` must work when they do. Here's what goes wrong with a forward copy when the destination starts **inside** the source. Copying 7 bytes from `t` to `t + 3`, with `t = "abcdefghij"`:

```
start:          a b c d e f g h i j
copy t[0]->t[3] a b c a e f g h i j
copy t[1]->t[4] a b c a b f g h i j
copy t[2]->t[5] a b c a b c g h i j
copy t[3]->t[6] a b c a b c a h i j     t[3] was already overwritten!
...
result:         a b c a b c a b c a     (measured with rep movsb)
```

The copy reads source bytes that it has already overwritten. Copying **backwards**, from the last byte down to the first, reads each source byte before anything is written over it, and produces the correct `"abcabcdefg"`.

So the decision is:

| Situation | Safe direction |
|---|---|
| `dst <= src` | forward (writes stay at or behind the reads) |
| `dst >= src + n` | forward (no overlap at all) |
| `src < dst < src + n` | **backward** only |

Pointers are addresses, so compare them **unsigned** (`jb`, `jae`, `jbe`, ...).

For a backward copy both cursors must start at the **last** byte, not one past it: `base + n - 1`. A single `lea` computes that (`lea rdi, [rdi + rcx - 1]`, for instance). After the copy, clear DF.

## repe cmpsb: a worked example

Here's a function that tells whether two buffers hold the same `n` bytes. It isn't one of your tasks, but it uses the other repeat prefix:

```asm
# int mem_equal(const void *a, const void *b, size_t n)
mem_equal:
    mov rcx, rdx                # count
    mov eax, 1                  # assume equal
    test rcx, rcx               # ZF = 1 if n == 0 (an empty range is equal)
    repe cmpsb                  # compare [rsi] and [rdi] while equal and rcx != 0
    je .Lsame                   # ZF from the last comparison made
    xor eax, eax
.Lsame:
    ret
```

The `test` line is there for `n = 0`. Then `repe cmpsb` does nothing and leaves the flags alone, so the `je` would test whatever flags were around before. Making ZF = 1 explicitly gives the right answer. When `n > 0` the comparisons overwrite the flags anyway. Measured: `("abc", "abc", 3)` gives 1, `("abc", "abd", 3)` gives 0, `n = 0` gives 1.

## repne scasb as strlen

To find a string's NUL, search for the byte 0 with no length limit:

```asm
xor eax, eax            # al = 0: the byte to look for
mov rcx, -1             # "unlimited" count: 2^64 - 1
repne scasb             # step rdi until [rdi - 1] == 0
```

`rcx` goes down by one for **every byte examined, including the NUL**. A string of length `L` examines `L + 1` bytes, so `rcx` ends at `-1 - (L + 1) = -(L + 2)`. Measured:

| String | `rcx` afterwards |
|---|---|
| `""` | -2 |
| `"ab"` | -4 |
| `"hello"` | -7 |

Recovering `L` takes two's-complement algebra. Since `~x = -x - 1`, we get `~rcx = L + 1`, and one more subtraction gives `L`. Check it with `"ab"`: `~(-4) = 3`, and 3 - 1 = 2.

## Are they fast?

`rep movsb` and `rep stosb` are **very** fast for larger sizes on modern CPUs. They're implemented in microcode that moves whole cache lines at a time, and the C library uses them for big copies. `repne scasb` and `repe cmpsb` get no such help and run about one byte per cycle or slower, which is why real `strlen` implementations use SSE or AVX instead. Here they are about learning how the instructions work, not about speed.

## Common mistakes

- **Returning the wrong pointer.** `rep stosb` and `rep movsb` advance `rdi`, so return the copy you made on entry. The tests check the return value.
- **Leaving DF set.** `direction flag is clear after move_bytes` fails, and later code that uses string instructions may corrupt memory or crash.
- **The wrong start for a backward copy.** `base + n` instead of `base + n - 1` copies one byte too far at both ends.
- **Copying backwards whenever `dst > src`.** That's correct but unnecessary. Copying forward whenever they overlap is the real bug: `overlap, dst above src` shows the repeating pattern from above.
- **Signed pointer comparisons.** Use the unsigned jumps for addresses.
- **An uninitialised `rcx`.** `rep` with a garbage count runs until it crashes.

## Your task

`fill_bytes` is `memset`: set up the three implicit registers and keep the return value safe. `move_bytes` is `memmove`: decide the direction with the table above, copy, and leave DF clear. `str_length` uses `repne scasb` and the `rcx` arithmetic from the strlen section.
