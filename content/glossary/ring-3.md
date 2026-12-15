---
related: kernel, syscall, gdt, tss, privilege-escalation
---
Ring 3 is the least privileged level of an x86 CPU, where ordinary programs run. It's also called *user mode*. Code in ring 3 can compute, read and write its own memory and make system calls, but it can't execute privileged instructions, touch hardware directly, or access memory the kernel hasn't mapped for it.

## The rings

x86 defines four privilege levels, 0 to 3. In practice operating systems use only two:

| Ring | Name | Who runs there |
|---|---|---|
| 0 | kernel mode, supervisor mode | the kernel and its drivers |
| 3 | user mode | every application, including ones run as root |

The current ring is the low two bits of the `cs` register, the *current privilege level* (CPL).

## What ring 3 can't do

- **Privileged instructions** fault with a general protection exception: `cli`/`sti` (disable or enable interrupts), `hlt`, `lgdt`, `lidt`, writing control registers such as `cr3`, and `in`/`out` unless the I/O bitmap allows them.
- **Supervisor pages:** page-table entries have a *user* bit. Pages without it, which is all of the kernel's memory, cause a page fault if ring 3 touches them.
- **Interrupt gates with DPL 0** can't be triggered with `int n` from ring 3.

## Getting in and out

Ring 3 code enters the kernel only through doors the kernel chose: the `syscall` instruction, an interrupt gate with DPL 3, or an exception. The CPU switches to ring 0 and the kernel stack in one step.

To go the other way, the kernel builds a fake interrupt frame and "returns" into user mode:

```nasm
push 0x1B          ; user data selector (0x18 | 3) for ss
push user_stack    ; rsp
push 0x202         ; rflags with interrupts enabled
push 0x23          ; user code selector (0x20 | 3) for cs
push user_entry    ; rip
iretq
```

`iretq` pops these, sees that the new `cs` has privilege 3, and drops to ring 3. `sysretq` is the faster return used after `syscall`.

## Why it matters for security

The whole protection model rests on this boundary. A bug that lets ring 3 code run with ring 0 privileges (a kernel vulnerability) gives total control of the machine. *Privilege escalation* within an OS often means going from an unprivileged user to root (both ring 3), but kernel exploits cross from ring 3 to ring 0 itself.

## Common mistakes

- **Forgetting the user bit on the pages** a user program needs, causing an immediate page fault.
- **Not setting `rsp0` in the TSS**, so the first interrupt from ring 3 has no valid kernel stack.
- **Confusing root with ring 0.** Root processes still run in ring 3.

## Where you'll meet it

The user mode and system call lessons in the OS courses, the GDT and TSS lessons that prepare for it, and privilege discussions in the Linux and ethical hacking courses.
