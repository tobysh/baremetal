---
title: Calling Function Pointers
summary: An indirect call jumps through a register. Write map and fold over arrays with callbacks, and keep your loop state safe in callee-saved registers.
minutes: 50
difficulty: hard
tags: function-pointers, calling-convention, stack
id: asm-intermediate/function-pointers
mode: harness
---
`qsort` takes a comparison function. `pthread_create` takes the function to run. A device driver is a table of function pointers. In C a **callback** is a parameter like `long (*f)(long)`. In machine code it is nothing special: a function is just an address where its instructions start, so a function pointer is a 64-bit number in a register.

## Calling through a register

`call f` pushes the return address and jumps to the fixed label `f`. An **indirect call** gets the target from a register or from memory instead:

```asm
call r13                # call the function whose address is in r13
call [rbx + 8]          # call the address stored at rbx + 8 (e.g. a table entry)
```

Everything else is unchanged: `call` still pushes the return address, the callee still ends with `ret`, and arguments and results follow the same System V rules (`rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9` in, `rax` out). `gcc -O2` compiles `long apply(long (*f)(long), long x) { return f(x) + 1; }` to:

```asm
apply:
    sub rsp, 8          # alignment, see below
    mov rax, rdi        # the function pointer, moved out of the way
    mov rdi, rsi        # x becomes f's first argument
    call rax
    add rsp, 8
    add rax, 1
    ret
```

The compiler had to move `f` out of `rdi` because `rdi` is needed for `f`'s argument. That is the first of several register puzzles in this lesson.

## Unknown code may destroy anything caller-saved

When you call a function you wrote yourself, you know which registers it touches. A callback could be **any** function, so you must assume the worst case the calling convention allows:

| Survives a call (callee-saved) | May be destroyed (caller-saved) |
|---|---|
| `rbx`, `rbp`, `r12`, `r13`, `r14`, `r15`, `rsp` | `rax`, `rcx`, `rdx`, `rsi`, `rdi`, `r8`, `r9`, `r10`, `r11`, all `xmm` registers |

So **every value your loop needs after a `call`** (the array cursor, the remaining count, the accumulator, the function pointer itself) must live in a callee-saved register or in memory on the stack. Your argument registers are only good until the first `call`. Move what you need out of them at the start.

Using a callee-saved register comes with an obligation: **your** caller expects it to survive your function as well. So you `push` its old value on entry and `pop` it back before `ret`. That is the bargain from [the factorial lesson](/learn/asm-first-steps/factorial), now with several registers.

The test callbacks really do overwrite every caller-saved register with garbage before returning. A loop that keeps its cursor in `r9` passes a hand test against a callback that happens not to touch `r9`, and then crashes here.

## Stack alignment, counted

The ABI requires `rsp` to be a **multiple of 16 at every `call` instruction**. Your function was entered by a `call` that pushed 8 bytes, so on entry `rsp ≡ 8 (mod 16)`. Every `push` subtracts 8:

| Pushes on entry | `rsp` mod 16 | Ready to call? |
|---|---|---|
| 0 | 8 | no, needs `sub rsp, 8` |
| 1 | 0 | yes |
| 2 | 8 | no, needs `sub rsp, 8` |
| 3 | 0 | yes |
| 4 | 8 | no, needs `sub rsp, 8` |

An **odd** number of pushes aligns the stack, and an even number needs an extra 8 bytes. Why does it matter? Compiled code uses SSE instructions such as `movaps` that **require** 16-byte-aligned memory and fault otherwise. Those instructions often work on stack variables, which the compiler aligns by assuming `rsp` was aligned at the call. One of the test callbacks does exactly this, so a misaligned call crashes it with a segmentation fault.

## A worked example: count_if

`count_if(a, n, pred)` counts the elements for which `pred` returns non-zero. It needs four values across each call (cursor, remaining count, `pred` and the running count), so it pushes four registers and fixes the alignment:

```asm
# size_t count_if(const long *a, size_t n, int (*pred)(long))
count_if:
    push rbx                # cursor
    push r12                # remaining count
    push r13                # pred
    push r14                # running count
    sub rsp, 8              # 4 pushes + 8 bytes: aligned again
    mov rbx, rdi            # rescue the arguments before any call
    mov r12, rsi
    mov r13, rdx
    xor r14d, r14d
.Lloop:
    test r12, r12
    jz .Ldone
    mov rdi, [rbx]          # pred's argument: the element
    call r13                # all caller-saved registers are now garbage
    test eax, eax           # the result is an int: test eax only
    setnz al
    movzx eax, al
    add r14, rax            # count += (result != 0)
    add rbx, 8
    dec r12
    jmp .Lloop
.Ldone:
    mov rax, r14
    add rsp, 8              # undo everything in reverse order
    pop r14
    pop r13
    pop r12
    pop rbx
    ret
```

This was tested with a predicate that returns `0x100` for "true" (any non-zero `int` counts, not only 1), scribbles over all the caller-saved registers, and uses `movaps` on its stack. On `{-1, 2, -3, 4, -5, 0}` with "is negative" it returns 3. With `n = 0` it returns 0 without calling `pred`.

### The frame, drawn

At the `call r13`, the stack looks like this (each line 8 bytes, higher addresses on top):

```
| return address into the caller |   rsp was 16k + 8 here on entry
| saved rbx                      |
| saved r12                      |
| saved r13                      |
| saved r14                      |
| 8 bytes of padding             |   <- rsp = 16k - 32: a multiple of 16
```

The epilogue undoes it from the bottom up: `add rsp, 8` removes the padding, and the `pop`s run in the **reverse** order of the pushes. Pop them in the same order instead and you swap the caller's registers around, which the tests detect.

### Arguments for the callback

The callback's arguments go in `rdi`, `rsi`, ... like any other call, and you must load them **fresh before every call**, since the previous call destroyed them. For a two-argument callback, the order matters: `f(acc, x)` means `acc` in `rdi` and `x` in `rsi`. Getting them backwards still works for a symmetric function like `+`, so the tests also use one where the order changes the answer.

## Every path out goes through the epilogue

Once you've pushed registers, an early `ret` (for example a quick exit when `n == 0`) must still pop them and undo the padding. The simplest rule: have one exit label that runs the epilogue, and jump there from everywhere. Or do the cheap checks *before* the prologue, while nothing has been pushed yet.

## Common mistakes

- **State in caller-saved registers.** A cursor in `rdi` or `r9`, or the function pointer in `rcx`, is destroyed by the first callback. The usual symptom is a segmentation fault on the second element.
- **An even number of pushes without `sub rsp, 8`.** `stack is 16-byte aligned at the call` crashes.
- **Pops in the wrong order, or a forgotten pop.** `preserves callee-saved registers` fails, or `ret` jumps to a saved register value and crashes.
- **Forgetting to rescue an argument.** `fold`'s fourth argument, the function pointer, arrives in `rcx`, which nothing will preserve for you.
- **Swapped callback arguments.** `fold is applied left to right` uses `acc * 10 + x` to show the order.
- **Not calling at all for `n = 0`**, which is required, versus calling once with garbage. `map_inplace with n = 0 calls nothing` counts the calls.

## Your task

`map_inplace` replaces each element with `f(element)`. It needs three values across each call, so count your pushes. `fold` threads an accumulator through a two-argument callback and needs four values across each call, like `count_if` above. Decide for each value which callee-saved register holds it, rescue the arguments first, and check the alignment table before writing the first `call`.
