---
title: lea as a Calculator
summary: lea computes base + index*scale + offset without touching memory or flags. Compilers use it for multiplication by small constants.
minutes: 30
difficulty: easy
tags: instructions, arithmetic, pointers
id: asm-intermediate/lea-arithmetic
mode: harness
---
`lea` was a one-liner in [the popcount lesson](/learn/asm-first-steps/popcount) (`lea rcx, [rdi - 1]`). It deserves a closer look. It's one of the most common instructions in compiled code, and most of the time it has nothing to do with addresses.

## What an addressing mode really is

Every memory operand on x86-64 has the same general shape:

```
[ base + index * scale + displacement ]
```

- **base**: any 64-bit register (optional),
- **index**: any 64-bit register except `rsp` (optional),
- **scale**: 1, 2, 4 or 8,
- **displacement**: a signed constant that fits in 32 bits (optional).

The scale is limited to four values because the instruction encoding stores it in just **two bits** (a "SIB" byte holds scale, index and base). Two bits give four choices, and 1, 2, 4 and 8 are the sizes of `char`, `short`, `int` and `long`/pointers: exactly what you need to index an array. `[rdi + rdi*3]` is not a valid operand. GNU as rejects it with "is not a valid base/index expression".

The CPU has dedicated adders, the **address generation units**, that compute this sum for every load and store.

## lea: the address without the access

`lea dst, [expression]` ("load effective address") runs the address calculation and puts the **result** in `dst`. It doesn't read memory:

```asm
mov rax, [rdi + rsi*8 + 16]     # rax = the 8 bytes stored AT that address
lea rax, [rdi + rsi*8 + 16]     # rax = the address itself: rdi + rsi*8 + 16
```

That has three useful consequences:

1. **It can't fault.** No memory is touched, so any values are fine, including ones that would be nonsense as addresses.
2. **It doesn't change the flags.** You can compute between a `cmp` and its jump.
3. **It has a separate destination and up to three inputs.** `add` destroys one of its operands; `lea rax, [rdi + rsi]` leaves both `rdi` and `rsi` intact.

So `lea` is really a small calculator for `a + b*{1,2,4,8} + constant`, and compilers use it for exactly that.

The arithmetic is plain 64-bit addition modulo 2^64, the same wraparound as `add` and `imul`. Signed and unsigned don't matter: the low 64 bits of a product are the same either way. That is why multiplying `LONG_MAX` by 10 with `lea` gives the same wrapped result as C's `x * 10`.

## Multiplying by constants

Using the same register as base and index gives you `x + x*scale`:

| Expression | Value |
|---|---|
| `lea rax, [rdi + rdi*1]` | 2x |
| `lea rax, [rdi + rdi*2]` | 3x |
| `lea rax, [rdi + rdi*4]` | 5x |
| `lea rax, [rdi + rdi*8]` | 9x |
| `lea rax, [rdi*4]` | 4x (no base: legal, the encoding uses a zero displacement) |
| `lea rax, [rdi + rdi*8 + 7]` | 9x + 7 |

Other constants are built by **factoring** them, or by mixing in shifts and adds:

```asm
# x * 6 = (x * 3) * 2
lea rax, [rdi + rdi*2]      # 3x
add rax, rax                # 6x

# x * 100 = 5 * 5 * 4
lea rax, [rdi + rdi*4]      # 5x
lea rax, [rax + rax*4]      # 25x   (the base and index can be the new value)
shl rax, 2                  # 100x

# x * 17 = x * 16 + x
mov rax, rdi
shl rax, 4                  # 16x
add rax, rdi                # 17x   (needs the original x, still safe in rdi)
```

All of these were run on real inputs: `times100(-3)` is -300 and `times17(-2)` is -34. Negative numbers need no special care, because two's-complement addition doesn't care about signs.

The thing to watch in multi-step recipes is **keeping the intermediate value you need later**. `shl rax, 4` destroys the old `rax`. If you still need it, copy it to a spare register first.

### Tracing x * 10

For `x = 7`, using `lea rax, [rdi + rdi*4]` then `add rax, rax`:

| Instruction | `rdi` | `rax` |
|---|---|---|
| (entry) | 7 | ? |
| `lea rax, [rdi + rdi*4]` | 7 | 7 + 28 = 35 |
| `add rax, rax` | 7 | 70 |

## Is lea faster than imul?

`imul rax, rdi, 10` also works. On current CPUs it takes about 3 cycles, while a simple `lea` takes 1. On some CPUs a `lea` that uses all three parts (base, index *and* displacement) is slower than a two-part one. Compilers know these costs per CPU model. `gcc -O2` produces:

```asm
# x * 10
lea rax, [rdi + rdi*4]
add rax, rax
# x * 9 + 5
lea rax, [rdi + rdi*8 + 5]
# x * 85 and x * 100
imul rax, rdi, 85
imul rax, rdi, 100
```

So recipes of two cheap instructions win, and longer ones lose to `imul`. Either way you will see `lea` everywhere in disassembly, and now you can read it.

## Real addresses: arrays and structs

When `lea` *is* used for addresses, it is C's `&`:

| C | Assembly (`p` in `rdi`, `i` in `rsi`) |
|---|---|
| `&p[i]` with `long *p` | `lea rax, [rdi + rsi*8]` |
| `&p[i]` with `int *p` | `lea rax, [rdi + rsi*4]` |
| `&p[i + 2]` with `long *p` | `lea rax, [rdi + rsi*8 + 16]` |
| `&s->y` where `y` is at offset 8 | `lea rax, [rdi + 8]` |

For an array of 16-byte structs `struct { long x, y; }`, the scale would need to be 16, which doesn't exist. So `&pts[i].y` takes a shift first: `shl rsi, 4` then `lea rax, [rdi + rsi + 8]`.

A negative index works without change. If `rsi` holds -3, then `rsi*8` is -24 in two's complement, and the addition moves the pointer backwards. That is just how C's `p[-3]` behaves.

### 32-bit lea

`lea eax, [rdi + rdi*2]` computes the full 64-bit sum and keeps the low 32 bits (zero-extending into `rax`, as every 32-bit write does). Compilers use it for `int` arithmetic. For example, `lea eax, [rdi + rdi*2]` with `rdi = 0x100000001` gives 3. In this lesson everything is `long`, so use the 64-bit forms.

## Common mistakes

- **Using `mov` instead of `lea`.** `mov rax, [rdi + rdi*4]` *reads memory* at address `5x` and almost always crashes with a segmentation fault.
- **An invalid scale.** `[rdi*10]` or `[rdi + rdi*3]` won't assemble. Factor the constant.
- **Expecting flags.** `lea` sets none, so a `jz` after it tests whatever an older instruction left.
- **Losing the value you needed.** In a shift-and-add recipe, the shift overwrites its register. Check each step with a small number like 1 or 7.
- **Scaling the pointer instead of the index.** `&p[i]` is `p + i*8`, not `p*8 + i`.

## Your task

`times10` and `nine_plus_five` follow directly from the tables above. `times85` needs a recipe: factor 85 and decide which steps are `lea` and which are a shift and an add, keeping a copy where you need one. `elem_addr` is C's `&base[i]` for `long`. The tests include negative numbers, `LONG_MAX` and `LONG_MIN`, and every result must wrap exactly like C's 64-bit multiplication.
