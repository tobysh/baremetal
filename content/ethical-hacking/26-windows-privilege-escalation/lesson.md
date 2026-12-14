---
title: Privilege escalation on Windows
summary: Accounts, tokens and service misconfigurations, including the unquoted service path.
minutes: 40
difficulty: medium
tags: privilege-escalation, hardening, audit
id: ethical-hacking/windows-privilege-escalation
mode: stdout
---
> **Simulated target.** All listings here are made up. Never test a system you do not own or have written permission to test. See [Law, ethics and permission](/learn/ethical-hacking/law-and-ethics).


On Windows the most powerful local account is **SYSTEM**, used by many **services**: programs that run in the background without anyone logged in. Each process carries an **access token** listing who it is and which **privileges** it holds.

**UAC** prompts before an administrator's program uses full rights. It is a convenience, not a strong security boundary.

## Common misconfigurations

| Problem | Why it matters |
|---|---|
| Service program file writable by ordinary users | Replace the file and it runs as the service's account |
| Weak permissions on the service itself | Change which program the service starts |
| Unquoted service path with spaces | Windows may run a different file first |
| `AlwaysInstallElevated` policy | Any installer package runs as SYSTEM |
| `SeImpersonatePrivilege` | A service account may be able to act as SYSTEM |
| Saved passwords in scripts or setup files | Sign in as the stronger account |

## The unquoted path

A service configured as `C:\Program Files\My App\agent.exe` without quotes is ambiguous, because a space can also separate a program from its arguments. Windows tries each reading in turn:

```
C:\Program.exe
C:\Program Files\My.exe
C:\Program Files\My App\agent.exe
```

If an ordinary user can create one of the earlier files, it runs instead. Writing to `C:\` or `Program Files` normally needs administrator rights, so this is only exploitable where folder permissions are loose. The fix is to quote the path.

## Defences

Quote service paths, keep program folders writable by administrators only, run services with limited accounts and review these settings after installing software. Attackers also use [built-in programs](/learn/sec-malware/living-off-the-land) once inside.
