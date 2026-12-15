---
title: How a CPU runs a program
summary: What a CPU does, how registers differ from memory, and the fetch-decode-execute cycle that runs every program.
minutes: 12
difficulty: easy
tags: cpu, basics
id: concepts/how-a-cpu-runs-a-program
kind: theory
---
Every program you will ever write ends up as a long list of tiny steps that a chip carries out one after another. Knowing what that chip does makes later topics, such as memory, the stack and assembly, much easier to picture.

## The CPU and its registers

The **CPU** (central processing unit) is the part of the computer that carries out instructions. An **instruction** is one very small command, such as "add these two numbers", "copy this value" or "compare these two values". A CPU does nothing clever by itself: it only follows instructions, very quickly.

To work on a number, the CPU keeps it in a **register**. Registers are a small set of storage slots built into the CPU itself, each holding one number (on a modern 64-bit CPU, 8 bytes). There are only a few dozen you can use directly.

**Memory** (RAM) is the large store outside the CPU that holds the program's instructions and data. It holds billions of bytes, but a value in memory has to be brought into the CPU before it can be used, and at most one operand of an instruction can be in memory, so work normally happens in registers.

Think of registers as the few items on your desk, and memory as the shelves across the room.

<!-- check -->

## Fetch, decode, execute

A program's instructions sit in memory, one after another. The CPU repeats the same three-step cycle for each one:

1. **Fetch**: read the next instruction from memory.
2. **Decode**: work out what the instruction means and which values it uses.
3. **Execute**: do it, for example adding two registers, and store the result.

Then it goes back to step 1 for the next instruction. A running program is this cycle repeating, billions of times a second.

A common misconception is that the CPU "understands" your C or Rust code. It does not. A compiler first translates your code into **machine code**, the numeric form of instructions that the CPU can decode.

<!-- check -->

## The instruction pointer and jumps

How does the CPU know which instruction is next? A special register called the **instruction pointer** (also called the program counter) holds the address in memory of the next instruction. After each fetch it normally moves forward to the following instruction, so the program runs in order.

A **jump** (or **branch**) instruction changes the instruction pointer directly. The next fetch then happens somewhere else instead of the following line. This is how everything that is not a straight line works:

- an `if` jumps over code when its condition is false;
- a loop jumps back to its start;
- a function call jumps to the function, and a return jumps back.

A **conditional** jump only jumps if an earlier comparison had a certain result. That is how a CPU, which only knows simple steps, makes decisions.

<!-- check -->

## Speed: clock and memory

A CPU has a **clock** that ticks at a steady rate and paces its work. **GHz** means billions of ticks per second, so a 3 GHz clock ticks 3 billion times a second. Simple instructions take a handful of ticks or fewer, so ticks per second divided by ticks per instruction gives instructions per second, and modern CPUs can even finish more than one per tick. So a higher clock speed usually means faster, but it is not the whole story.

Registers are as fast as the CPU itself. Memory is far slower: a trip to RAM can cost on the order of hundreds of ticks, because it is a separate chip some distance away. To hide this, the CPU has a **cache**, a small amount of fast memory built into the chip that keeps copies of recently used data. If the data is in the cache the access is quick, otherwise the CPU waits for RAM.

So the speed order is: registers, then cache, then RAM, with each step being larger but slower.

<!-- check -->

## Summary

- The CPU follows simple instructions. It does not understand source code, only machine code.
- Registers are a few fast slots inside the CPU. Memory is large but outside it.
- The cycle is fetch, decode, execute, repeated.
- The instruction pointer holds the address of the next instruction.
- Jumps change the instruction pointer, which gives us `if`, loops and function calls.
- Clock speed is ticks per second. Memory is much slower than registers, and caches reduce the wait.
