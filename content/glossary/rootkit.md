---
related: persistence, kernel, process-injection, syscall, ring-3
---
A rootkit is software that hides an intruder's presence: their files, processes, network connections, registry entries or user accounts. The name comes from Unix, where it originally meant a kit of tools to keep *root* access hidden. Modern rootkits hide other malware too, so that the system itself lies to anyone looking.

## How hiding works

Tools like `ls`, `ps` and `netstat` ask the system for information. A rootkit intercepts those requests somewhere along the way and filters the answers:

```
ps ──▶ libc ──▶ system call ──▶ kernel process list
        ▲             ▲                ▲
   user-mode     syscall table    kernel data
   hooking       hooking          structures
```

## Kinds, from shallow to deep

| Level | How it hides | Detection difficulty |
|---|---|---|
| **user mode** | replaces system tools, or hooks library functions (for example with `LD_PRELOAD` on Linux or by patching DLLs in memory on Windows) | moderate: tools that make system calls directly see through it |
| **kernel mode** | a malicious kernel module or driver modifies system call handling or kernel data structures, such as unlinking a process from the process list | hard: the kernel itself reports false information |
| **bootkit** | infects the boot process so it loads before the operating system | very hard from inside the OS |
| **firmware** | lives in UEFI or device firmware and survives reinstalling the OS and replacing the disk | extremely hard |

Kernel and deeper rootkits need administrator or root privileges to install, so they usually follow a privilege escalation.

## Detecting rootkits

Because the compromised system may lie, detection compares views that should agree:

- **cross-view comparison:** list processes or files through several independent methods (system tools, raw `/proc` reads, direct disk parsing) and look for differences
- **offline analysis:** boot from trusted media, or examine the disk image from another machine, where the rootkit isn't running
- **memory forensics:** analyse a memory capture with tools such as Volatility, walking kernel structures directly to find hidden processes and hooks
- **integrity checking:** compare system binaries and kernel modules against known-good hashes or signatures

## Prevention

- **Secure Boot and measured boot** stop unsigned bootloaders and kernels from running.
- **Signed kernel modules and drivers** only (Linux module signing, Windows driver signature enforcement).
- **Least privilege and patching** to prevent the escalation that installation requires.

When a kernel-level rootkit is found, the standard response is to rebuild the system from trusted media: you can't trust a compromised kernel to help clean itself.

## Where you'll meet it

The rootkit lesson in the malware course, kernel concepts from the OS course, system calls in Linux internals, and memory forensics in the detection course.
