---
related: syscall, process, interrupt, ring-3, scheduler
---
The kernel is the core of an operating system: the one program that runs with full control of the hardware. Everything else, including shells, browsers and servers, runs as ordinary processes that must ask the kernel whenever they want to touch hardware, memory they don't own, or other processes.

## What a kernel does

- **Manages memory:** gives each process its own virtual address space and decides which physical pages back it.
- **Schedules the CPU:** decides which process or thread runs next, and switches between them many times a second.
- **Handles interrupts:** responds to the timer, the keyboard, the network card and every other device.
- **Provides system calls:** the fixed set of operations programs can request: open a file, send data, create a process, map memory.
- **Drives devices:** contains (or loads) drivers that know how to talk to each piece of hardware.
- **Enforces protection:** stops one process from reading another's memory or using resources it isn't allowed to.

## Kernel mode and user mode

The CPU itself enforces the boundary. Kernel code runs in the most privileged mode (ring 0 on x86), where it can execute any instruction, access any memory and program devices. User code runs in ring 3, where privileged instructions fault and only the memory the kernel has mapped is reachable. The only ways from ring 3 into the kernel are system calls, interrupts and exceptions, all of which jump to entry points the kernel chose in advance.

## Kernel designs

- **Monolithic kernels** (Linux, the BSDs) run all core services, including drivers and file systems, in kernel mode. That's fast, but a bug anywhere can crash the whole system.
- **Microkernels** (seL4, QNX, MINIX 3) keep only the essentials in the kernel and run drivers and services as user processes. That's more robust, at the cost of extra communication.
- **Hybrids** (Windows NT, macOS's XNU) mix the two.

## Building one

The OS course builds a small monolithic kernel step by step: boot into 64-bit mode, print to the serial port and screen, install a GDT and IDT, handle interrupts from the PIC and PIT, set up paging and page faults, then run tasks with a scheduler and context switches. Each step corresponds to one of the kernel's jobs above, with no operating system underneath to fall back on.

## Common misunderstandings

- **"The kernel is a process."** It isn't scheduled like one; it's the code that runs when a process makes a system call or an interrupt arrives.
- **"Root runs in kernel mode."** Root is a user-level permission; root processes still run in ring 3 and still use system calls.

## Where you'll meet it

The kernel and operating system concepts lessons, system calls in the Linux internals course, and every lesson of the OS courses.
