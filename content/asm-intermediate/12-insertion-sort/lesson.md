---
title: Insertion Sort
summary: Sort an array in place with nested loops, shifting elements right to open a gap. Practice scaled addressing with two live indices.
minutes: 45
difficulty: medium
tags: algorithms, arrays, loops
id: asm-intermediate/insertion-sort
mode: harness
---
This lesson has no new instructions. It is about **structure**: two nested loops, a `while` with two conditions, two indices into the same array, and a clear split between unsigned values (indices and sizes) and signed ones (the data). Insertion sort is a good algorithm to practise this on, and it is used in real libraries: fast sorts like introsort switch to insertion sort for small ranges, where its simplicity beats cleverer algorithms.

## The algorithm

Think of sorting a hand of playing cards. The cards on the left are already in order. Take the next card, slide it left past every card that's bigger, and drop it into the gap.

In array terms, the **invariant** is: before step `i`, the prefix `a[0..i)` is sorted. Step `i` lifts `a[i]` out as `key`, shifts each larger element of the prefix one slot right, and writes `key` into the gap. Now `a[0..i+1)` is sorted. Start with `i = 1` (a one-element prefix is sorted by definition) and stop at `i = n`.

```c
void isort(long *a, size_t n) {
    for (size_t i = 1; i < n; i++) {
        long key = a[i];
        size_t j = i;
        while (j > 0 && a[j - 1] > key) {
            a[j] = a[j - 1];
            j--;
        }
        a[j] = key;
    }
}
```

### Tracing it

Sorting `{5, 2, 9, 1}`:

| `i` | `key` | Shifts | Array afterwards |
|---|---|---|---|
| 1 | 2 | 5 moves right | `2 5 9 1` |
| 2 | 9 | none (5 is not bigger) | `2 5 9 1` |
| 3 | 1 | 9, 5 and 2 move right | `1 2 5 9` |

That's four shifts in total. Keep the number in mind for later.

**Why `>` and not `>=`?** With `>`, the inner loop stops at an *equal* element, so equal keys keep their original order. That makes the sort **stable**, and it also does less work on data with many duplicates.

## Translating the while loop

`while (j > 0 && a[j - 1] > key)` has two conditions joined by C's short-circuit `&&`: if `j == 0`, the second test **must not run**, because `a[-1]` is outside the array. In assembly, `&&` becomes **two exits to the same label**. Each test jumps out of the loop when *its* condition fails:

```asm
.Linner:
    # exit 1: j == 0           -> .Lplace
    # load a[j - 1]
    # exit 2: a[j - 1] <= key  -> .Lplace   (signed!)
    # body: a[j] = a[j - 1], j--
    jmp .Linner
.Lplace:
    # a[j] = key
```

The order of the two exits is the short-circuit: the `j == 0` test comes first, so the load never happens with `j = 0`.

## Two indices, one addressing mode

`a[j - 1]` and `a[j]` are neighbours, 8 bytes apart. You don't need to compute `j - 1` in a register, because the displacement does it:

```asm
mov rdx, [rdi + rcx*8 - 8]      # a[j - 1]   (rcx = j)
mov [rdi + rcx*8], rdx          # a[j] = a[j - 1]
```

Here's the same addressing in a complete small function, which checks whether an array is already sorted:

```asm
# int is_sorted(const long *a, size_t n)
is_sorted:
    mov eax, 1                  # assume sorted (also the answer for n < 2)
    mov ecx, 1                  # i = 1
.Lloop:
    cmp rcx, rsi                # i < n ? sizes: unsigned
    jae .Ldone
    mov rdx, [rdi + rcx*8 - 8]  # a[i - 1]
    cmp rdx, [rdi + rcx*8]      # compare with a[i]: values, signed
    jg .Lno                     # a[i - 1] > a[i]: out of order
    inc rcx
    jmp .Lloop
.Lno:
    xor eax, eax
.Ldone:
    ret
```

Measured: `{-9, -1, 0, 0, 7}` is sorted, `{1, 3, 2}` isn't, `{LONG_MAX, -1}` isn't, `{-1, LONG_MAX}` is, and `n = 0` and `n = 1` both give 1. Look at which jump compares what: `jae` for the index against `n`, `jg` for two array values. `cmp` can take one memory operand, which saves a load.

## Signed values, unsigned sizes

The data is `long`, so comparisons **between elements** use the signed jumps: `jl`, `jle`, `jg`, `jge`. With an unsigned jump, -1 (`0xFFFF...FFFF`) sorts **after** every positive number. Arrays of small positive numbers sort correctly either way, which hides the bug until negative data arrives. The test `extreme values (signed compare)` sorts `LONG_MAX`, `LONG_MIN`, 0 and -1 to catch it.

Comparisons **between indices and `n`** use the unsigned jumps (`jb`, `jae`), because `size_t` is unsigned. Watch out for expressions like `n - 1`: with `n = 0` it is `0xFFFF...FFFF`, so a loop "while `i <= n - 1`" runs through all of memory. Writing it as `i < n` avoids the subtraction.

## Register plan

The function calls nothing, so it can use caller-saved registers freely and needs no stack frame:

| Register | Holds |
|---|---|
| `rdi` | `a` (never changes) |
| `rsi` | `n` (never changes) |
| `r8` | `i`, the outer index |
| `rcx` | `j`, the gap position |
| `rax` | `key` |
| `rdx` | the element being compared or shifted |

A plan like this, written as a comment at the top of the function, is worth more than any trick. Most bugs in nested loops come from two values sharing a register.

## Counting inversions

An **inversion** is a pair of positions `i < j` with `a[i] > a[j]`, two elements in the wrong order. A sorted array has none. A reversed array of `n` distinct elements has every pair inverted: `n(n-1)/2` of them.

There's a neat connection to the sort: **each shift in insertion sort fixes exactly one inversion.** When `key` moves left past a bigger element, that bigger element was before `key` and larger than it, which is one inversion. No other pair changes order. So the number of shifts equals the number of inversions. `{5, 2, 9, 1}` has the pairs (5,2), (5,1), (2,1) and (9,1): four, exactly the four shifts in the trace.

Counting them directly is two nested loops over all pairs `i < j`, and each comparison adds 0 or 1. That's a job for `setcc` from [the cmov lesson](/learn/asm-intermediate/cmov-and-setcc): clear a register, compare, `setg` into its low byte and add the register to the total. Equal elements aren't inversions, so the condition is strict.

For `{2, 4, 1, 3}`: (2,1), (4,1) and (4,3) are inversions, and (2,4), (2,3) and (1,3) are not. The answer is 3.

## Common mistakes

- **`ja`/`jbe` between elements.** Negative numbers sort to the end.
- **Reading `a[j - 1]` before checking `j > 0`.** It reads the element before the array, and can shift it into the array.
- **Placing `key` at the wrong index.** When the inner loop stops, the gap is at `j`, not `j - 1`. Writing to `j - 1` overwrites a sorted element.
- **Overwriting `key`.** If `key` and the shifted element share a register, the first shift destroys it.
- **Writing outside `[0, n)`.** `elements outside [0, n) are not touched` places guard values around the array.
- **`setg` into a register that wasn't cleared**, or `setge`, which counts equal pairs (`equal elements are not inversions`).

## Your task

`isort` is the C function above, translated with the register plan. `count_inversions` is a read-only double loop over all pairs. Neither calls anything, so stick to caller-saved registers. Trace your code on `n = 0`, `n = 1` and a reversed array before you submit.
