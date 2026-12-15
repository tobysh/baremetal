---
title: The operating system and the kernel
summary: What sits between your program and the hardware.
minutes: 30
difficulty: easy
tags: basics, concepts
id: concepts/operating-system-and-kernel
mode: stdout
---
An **operating system** manages the computer so that many programs can share it safely. Its core is the **kernel**, the only part with full access to the hardware.

## What the kernel does

- Decides which program runs on the processor, and for how long (**scheduling**).
- Gives each program its own memory.
- Controls disks, the network, the keyboard and the screen through **drivers**.
- Enforces who may access what.

## Two levels of privilege

The processor runs ordinary programs in **user mode**, where dangerous instructions are refused. The kernel runs in **kernel mode**, where everything is allowed.

A program that needs something protected asks the kernel with a **system call**:

```
your program -> write() system call -> kernel -> driver -> screen
```

In C, `printf` collects text and then calls `write` for you:

```c
printf("hello\n");
```

A crash in one program ends that program. A crash in the kernel takes down the whole machine.

## How programs take turns

A processor core runs one thing at a time. A hardware timer interrupts it many times a second, which hands control back to the kernel. The kernel saves the state of the running program and picks the next. The switching is fast enough that programs seem to run at once. The simplest rule, **round robin**, gives each in turn a fixed slice of time.
