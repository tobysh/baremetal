---
title: Processes and threads
summary: A running program, and the flows of work inside it.
minutes: 30
difficulty: easy
tags: basics, concepts
id: concepts/processes-and-threads
mode: stdout
---
A **program** is a file. A **process** is that program running, with its own memory, open files and ID number. Run a program twice and you get two processes.

A **thread** is one flow of execution inside a process. Every process has at least one.

| | Processes | Threads in one process |
|---|---|---|
| Memory | Separate | Shared |
| If one crashes | Others carry on | The whole process ends |
| Talking to each other | Pipes, sockets | Shared variables |

## The catch with sharing

Two threads adding to one counter can both read `5` and both write `6`, losing an update. This is a **data race**. A **mutex** is a lock that lets one thread at a time into that code:

```
lock
counter = counter + 1
unlock
```

If two threads each hold a lock the other wants, neither can continue: a **deadlock**.

## Why an update gets lost

`counter = counter + 1` looks like one step but is three: read the value, add one, write it back. The scheduler can switch threads between any of them. If both threads read before either writes, both write the same number.
