---
title: Linux persistence and rootkits
summary: Where intruders plant things so they survive a reboot, how rootkits hide them, and how comparing against a baseline finds them.
minutes: 40
difficulty: medium
tags: privilege-escalation, hardening, audit
id: ethical-hacking/linux-persistence-and-rootkits
mode: stdout
---
> **Simulated target.** All listings here are made up. Never test a system you do not own or have written permission to test. See [Law, ethics and permission](/learn/ethical-hacking/law-and-ethics).


Having gained access, an intruder wants to keep it. **Persistence** is any change that brings their code or access back after a logout or reboot.

## Usual places on Linux

| Place | Runs when |
|---|---|
| `crontab` and `/etc/cron.d` | On a schedule |
| systemd service or timer units | At boot or on a schedule |
| `~/.bashrc`, `/etc/profile.d` | A shell starts |
| `~/.ssh/authorized_keys` | Allows a later login without a password |
| `/etc/ld.so.preload` | A library is loaded into almost every program |
| Kernel modules | At boot, with full control |

Windows has equivalents: Run registry keys, scheduled tasks and services.

## Rootkits

A **rootkit** hides an intruder's files, processes and connections. A *user-space* rootkit alters what programs see, for example through a preloaded library. A *kernel* rootkit changes the kernel itself, so every tool that asks the system gets a false answer.

That is why you cannot fully trust a compromised machine to report on itself. Examine its disk from a clean system, and rebuild it rather than trying to clean it.

## Finding changes

Record a **baseline** of startup entries while the machine is known to be good, and compare later. Anything added or changed needs an explanation.
