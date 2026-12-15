---
title: Privilege escalation on Linux
summary: How an ordinary Linux account becomes root through sudo, setuid, capabilities and groups, and how to audit for it.
minutes: 40
difficulty: medium
tags: privilege-escalation, hardening, audit
id: ethical-hacking/linux-privilege-escalation
mode: stdout
---
> **Simulated target.** All listings here are made up. Never test a system you do not own or have written permission to test. See [Law, ethics and permission](/learn/ethical-hacking/law-and-ethics).


Linux gives every process a **user ID**. ID 0 is **root**, which skips almost all permission checks. **Privilege escalation** is getting from an ordinary ID to root. It usually relies on something an administrator set up too generously.

## setuid

Changing your password means writing to `/etc/shadow`, which only root may do. The `passwd` program carries the **setuid** bit, so it runs with its owner's rights whoever starts it.

```
-rwsr-xr-x root root /usr/bin/passwd     s = setuid
```

That is safe because `passwd` does one narrow job. A setuid copy of a program that can run other commands (a shell, an interpreter, `find`, an editor) hands those rights to anyone.

## sudo

`sudo` runs a command as another user if a rule allows it. `NOPASSWD` removes the prompt. A rule that looks narrow is not when the program can start other programs.

## Capabilities

Linux splits root's powers into **capabilities** that can be attached to a file. `cap_setuid` lets a program change its user ID to root. `getcap` lists them.

## Groups

Membership of the `docker` group allows starting a container with the whole filesystem mounted, which is equivalent to root.

## Other routes

Root's scheduled jobs running writable scripts, scripts that call commands by name while the search path includes a writable folder, readable passwords in configuration files, and unpatched kernel flaws.

## Defences

Give each rule the least it needs, remove unnecessary setuid bits, keep the system patched and review these lists regularly. GTFOBins catalogues which programs can be abused this way.
