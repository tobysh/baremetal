---
related: setuid, sudo, ring-3, uac, lateral-movement
---
Privilege escalation is gaining more rights than you were given. An attacker who gets in as an ordinary user, or through a low-privileged service, tries to become an administrator or root, because that unlocks everything else: reading all data, installing persistence, disabling defences, and moving on to other machines.

## Two directions

- **Vertical escalation:** from a lower privilege level to a higher one, such as user to root, or a web application's ordinary account to its admin panel.
- **Horizontal escalation:** to another account at the same level, such as reading another customer's records (an IDOR is horizontal escalation in a web app).

## Common routes on Linux

- **Misconfigured `sudo` rules** that allow a program able to start a shell
- **setuid binaries** that can be abused, especially general-purpose tools made setuid by mistake
- **Writable files run by root:** cron jobs, systemd units, scripts or their directories that ordinary users can modify
- **`PATH` or library hijacking** in privileged scripts
- **Credentials lying around:** passwords in configuration files, shell history, backups, environment variables
- **Overly broad group membership:** `docker`, `lxd` or `disk` groups are effectively root
- **Kernel vulnerabilities** that let user code run in ring 0

## Common routes on Windows

- **Services** with weak permissions, writable binaries or unquoted paths containing spaces
- **Stored credentials** and reusable password hashes
- **UAC bypasses** that move from a standard-integrity to a high-integrity administrator process
- **Dangerous privileges** granted to service accounts
- **Unpatched local vulnerabilities**

## The defender's view

Escalation usually relies on mistakes in configuration rather than clever exploits, so the defences are mostly hygiene:

1. **Least privilege:** accounts and services get only the rights they need. Web servers don't run as root.
2. **Audit regularly:** `sudo -l` for each role, `find / -perm -4000` for setuid files, permissions on everything root executes.
3. **Patch** kernels and local services promptly.
4. **Keep secrets out of files and history**; use a secrets manager.
5. **Monitor** for the signs: new setuid files, changes to sudoers, unexpected processes running as root, new services.

The ethical hacking course has you find these misconfigurations in purpose-built practice machines, then explain how to fix each one.

## Common mistakes (by defenders)

- **Assuming an internal or low-value account doesn't matter.** It's the attacker's foothold.
- **Running everything as root or Administrator** "to avoid permission problems".
- **Broad group membership** granted for convenience.

## Where you'll meet it

The Linux and Windows privilege escalation lessons in ethical hacking, misconfiguration audits in the detection course, setuid and sudo in Linux internals, and ring transitions in the OS course.
