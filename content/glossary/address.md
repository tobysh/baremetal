---
related: pointer, virtual-memory, page-table, alignment, byte
---
A memory address is the number that identifies one location in memory. Memory behaves like a very long array of bytes, and the address is the index into it: byte 0, byte 1, and so on. On x86-64 addresses are 64-bit numbers, usually written in hexadecimal such as `0x7ffd5e3c1a2c`.

## One byte per address

Each address names exactly one byte. A value larger than a byte occupies several consecutive addresses, and the value's address is the lowest of them. A 4-byte `int` at `0x1000` uses `0x1000` to `0x1003`; the order of its bytes within that range is the machine's endianness.

## Addresses are virtual

On a modern operating system, the addresses your program sees are **virtual**. Two processes can both use address `0x400000` and see completely different data, because the CPU translates each virtual address to a physical one through page tables the kernel maintains. That's what stops one program from reading another's memory, and what lets the kernel put a program's pages anywhere in RAM.

A typical Linux x86-64 process lays out its address space roughly like this, from low to high:

| Region | Typical address |
|---|---|
| unmapped page 0 (catches null pointers) | `0x0` |
| program code and data | `0x400000` or `0x55…` with PIE |
| heap, growing upwards | just above the data |
| shared libraries, `mmap` | `0x7f…` |
| stack, growing downwards | `0x7ffc…` to `0x7fff…` |

Address space layout randomisation (ASLR) shifts these regions on every run, so exact values change.

## Seeing addresses

```c
int global;
int main(void) {
    int local;
    int *heap = malloc(sizeof *heap);
    printf("global %p\nheap   %p\nstack  %p\n", (void *)&global, (void *)heap, (void *)&local);
}
```

In the OS course there is no operating system underneath, so you'll work with *physical* addresses too: the VGA text buffer lives at the fixed address `0xb8000`.

## Common mistakes

- **Storing an address in an `int`.** It is 32 bits and truncates a 64-bit address. Use a pointer type, or `uintptr_t` if you must treat it as a number.
- **Expecting the same address each run.** ASLR changes them; never hard-code one in user programs.
- **Printing a pointer with `%x`.** Use `%p` with a `(void *)` cast.

## Where you'll meet it

The memory concepts lesson, pointers in C, memory operands and `lea` in assembly, and the OS course, where you map virtual addresses to physical ones yourself.
