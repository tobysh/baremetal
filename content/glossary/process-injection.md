---
related: fileless-malware, sandbox-evasion, lolbin, virtual-memory, rootkit
---
Process injection is making code run inside the address space of another, usually legitimate, process. Malware injects itself into something like a browser or a system service so that its activity appears to come from a trusted program, can use that program's network access and permissions, and has no process of its own for an analyst to find.

## Why it's possible at all

Operating systems normally isolate processes from each other with virtual memory. But they also provide debugging and management interfaces that let a sufficiently privileged process read and write another's memory and control its threads. Debuggers need exactly this. On Linux it's `ptrace` and `/proc/<pid>/mem`; on Windows it's a family of APIs for opening other processes, allocating memory in them and creating threads there.

## The general pattern

Most techniques follow the same outline:

1. **open** a handle to the target process (requires sufficient privilege)
2. **allocate** memory inside it
3. **write** the code or a path to a library into that memory
4. **execute** it in the target, by creating a remote thread, queuing a call onto an existing thread, or redirecting an existing thread's execution

Well-known variants include DLL injection (making the target load a library), *process hollowing* (starting a legitimate program suspended, replacing its code, then resuming it) and *thread hijacking*. The course covers these conceptually, using a harmless demonstration in a sandbox.

## How it's detected

The steps above leave traces that endpoint monitoring watches for:

- **cross-process access:** one process opening another with write or thread-creation rights, especially unusual pairs such as a document reader opening a system process (Sysmon event 8 records remote thread creation, event 10 process access)
- **memory anomalies:** executable memory regions that aren't backed by any file on disk, or regions that are writable and executable at once
- **mismatches:** a process whose in-memory code doesn't match its executable on disk (hollowing)
- **behaviour that doesn't fit:** `notepad.exe` making network connections, or a browser process spawning shells

## Defences

- **Least privilege:** ordinary users' processes can't open protected or higher-privilege processes.
- **Protected processes** and code-integrity policies that only allow signed code to load into sensitive processes.
- **Restricting debugging:** Linux's Yama `ptrace_scope` setting limits `ptrace` to a process's own descendants, or to root.
- **Endpoint detection** watching the API patterns above.

## Where you'll meet it

The process injection lesson in the malware course, fileless malware, memory forensics and detection rules in the detection course, and virtual memory concepts from the OS course.
