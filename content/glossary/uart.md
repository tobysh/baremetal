---
related: port-i-o, interrupt, pic, stdout, freestanding
---
A UART (Universal Asynchronous Receiver/Transmitter) is the hardware behind a serial port. It turns bytes into a stream of bits sent one after another over a single wire, and turns incoming bits back into bytes. On a PC the classic UART is the 16550, and the first serial port, COM1, sits at I/O port `0x3F8`.

## Why a kernel loves the serial port

When you write a kernel there's no terminal, no `printf` and no debugger output. The serial port is the simplest possible output device: initialise a few registers, then write a byte to a port. QEMU connects COM1 to your terminal or a file, so anything your kernel sends appears as text. In the OS course it is your kernel's stdout.

## The registers

The UART exposes eight registers at `base + 0` to `base + 7`:

| Offset | Register (DLAB = 0) | Use |
|---|---|---|
| +0 | data | write to send, read to receive |
| +1 | interrupt enable | which events raise an interrupt |
| +2 | FIFO control | enable and clear the 16-byte buffers |
| +3 | line control | data bits, parity, stop bits; bit 7 is DLAB |
| +4 | modem control | control lines; bit 4 is *loopback* |
| +5 | line status | bit 5: ready to send; bit 0: data received |

Setting DLAB (divisor latch access bit) in the line control register turns offsets 0 and 1 into the low and high bytes of the baud rate divisor (115200 / divisor = baud).

## Initialising and sending

```c
#define COM1 0x3F8
void serial_init(void) {
    outb(COM1 + 1, 0x00);   // no interrupts
    outb(COM1 + 3, 0x80);   // DLAB on
    outb(COM1 + 0, 0x03);   // divisor 3 → 38400 baud
    outb(COM1 + 1, 0x00);
    outb(COM1 + 3, 0x03);   // DLAB off, 8 data bits, no parity, 1 stop bit (8N1)
    outb(COM1 + 2, 0xC7);   // enable and clear FIFOs
}
void serial_putc(char c) {
    while (!(inb(COM1 + 5) & 0x20)) { }   // wait until the transmitter is empty
    outb(COM1, c);
}
```

## Loopback testing

Setting bit 4 of the modem control register connects the UART's output to its own input. Send a byte, read it straight back, and you know the chip is present and configured, without any cable. The OS course's tests use this to check your initialisation.

## Receiving with interrupts

Instead of polling for input, set the interrupt enable register; COM1 then raises IRQ 4 when data arrives, and your handler reads the data register.

## Common mistakes

- **Not waiting for "transmitter empty".** Bytes are dropped when written faster than the UART sends them.
- **Leaving DLAB set**, so writes to the data port change the baud rate instead of sending.
- **Line endings:** terminals expect `\r\n`; send a `\r` before each `\n`.

## Where you'll meet it

The serial output lessons at the start of the OS course, loopback tests, `bm_printf` in the kernel runtime, and receiving input with interrupts later on.
