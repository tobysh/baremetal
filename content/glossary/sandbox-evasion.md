---
related: static-analysis, malware, packed-executable, command-and-control, process-injection
---
Sandbox evasion is the set of checks malware makes to work out whether it's being analysed, so it can behave innocently in an analysis environment and only do harm on a real victim's machine. Automated sandboxes run samples for a few minutes and record what they do; a sample that detects the sandbox and stays quiet looks harmless in the report.

## What malware checks for

- **Virtual machine artefacts:** hardware or driver names associated with VirtualBox, VMware or QEMU; virtual network card MAC address prefixes; telltale processes and services; CPU features that reveal a hypervisor.
- **Analysis tools:** running debuggers, monitoring tools, or analysis-related process names; a debugger attached to the process itself.
- **An unrealistic environment:** very small disk, little memory, one CPU core, no recently opened documents, no browser history, a freshly installed system, a generic user name.
- **No human present:** no mouse movement, no keyboard input, no scrolling; some samples wait for a number of clicks before acting.
- **Time:** sleeping for a long time to outlast the sandbox's analysis window, or comparing timers to detect when sleeps are being skipped.
- **Location and language:** only running on systems with particular keyboard layouts or locales, which also limits collateral damage for targeted attacks.

If a check fails, the sample may exit, sleep, show a harmless decoy, or simply not unpack its payload.

## How analysts counter it

- **Realistic sandboxes:** realistic hardware sizes, user files, browser history, installed applications, plausible names, and simulated user activity.
- **Hiding instrumentation:** removing or renaming VM artefacts; monitoring from outside the guest (from the hypervisor) where the sample can't see it.
- **Accelerating time:** intercepting sleep calls and adjusting timers consistently, so long waits pass quickly without the sample noticing.
- **Static analysis:** finding and reading the evasion checks in the code. Evasion logic itself is a strong indicator of malice, because legitimate software rarely cares whether it runs in a VM.
- **Patching the checks out** in a debugger to force the sample down its malicious path.

## Why defenders should care

Evasion explains why a clean sandbox report doesn't prove a file is safe, and why endpoint monitoring on real machines (which the malware can't distinguish from a victim, because it *is* one) remains essential. It also suggests a defensive trick: some security products deliberately make real machines *look* like analysis environments.

## Where you'll meet it

The sandbox evasion lesson in the malware course, static analysis techniques for spotting evasion logic, and sandbox-based detection in the detection course.
