---
related: uart, pic, pit, kernel, freestanding
---
Port I/O is one of the two ways x86 software talks to hardware devices. Besides normal memory, x86 CPUs have a separate *I/O address space* of 65,536 ports. Devices listen on particular port numbers, and the special instructions `in` and `out` read and write them.

## The instructions

```nasm
mov dx, 0x3F8     ; port number (COM1's data register)
mov al, 'A'
out dx, al        ; send one byte to the port
in  al, dx        ; read one byte from the port
```

Port numbers below 256 can be written as an immediate (`out 0x80, al`); higher ones must be in `dx`. Byte, word and doubleword versions exist (`al`, `ax`, `eax`).

In a C kernel you wrap them in tiny inline-assembly helpers, like the ones in the OS course's runtime:

```c
static inline void outb(uint16_t port, uint8_t v) {
    __asm__ volatile ("outb %0, %1" : : "a"(v), "Nd"(port));
}
static inline uint8_t inb(uint16_t port) {
    uint8_t v;
    __asm__ volatile ("inb %1, %0" : "=a"(v) : "Nd"(port));
    return v;
}
```

`volatile` stops the compiler from removing or reordering the access, since the device has side effects the compiler can't see.

## Classic port assignments on a PC

| Ports | Device |
|---|---|
| `0x20`–`0x21`, `0xA0`–`0xA1` | the two PICs (interrupt controllers) |
| `0x40`–`0x43` | the PIT (timer) |
| `0x60`, `0x64` | the PS/2 keyboard controller |
| `0x3F8`–`0x3FF` | COM1 serial port (UART) |
| `0x3D4`–`0x3D5` | VGA CRT controller (cursor position) |
| `0xE9` | QEMU's debug console (used by the course's tests) |

## Port I/O versus memory-mapped I/O

The other approach, memory-mapped I/O (MMIO), puts device registers at ordinary memory addresses: the VGA text buffer at `0xB8000` is one example, and modern devices (the APIC, PCIe devices) use MMIO almost exclusively. Port I/O remains for legacy PC devices and is simple to use in a small kernel.

## Who may use it

`in` and `out` are privileged: in ring 3 they fault unless the kernel has explicitly granted access. That's why a normal Linux program can't poke the keyboard controller directly.

## Common mistakes

- **Reading a status register once.** Devices take time; poll until the "ready" bit is set.
- **Missing `volatile`.** The compiler may merge or drop accesses.
- **Wrong operand size.** Some registers must be accessed as bytes, others as words.

## Where you'll meet it

The serial port, PIC, PIT and VGA cursor lessons in the OS course, and the runtime helpers your kernel is linked with.
