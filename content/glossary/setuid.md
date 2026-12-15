---
related: sudo, privilege-escalation, environment-variable, process, inode
---
setuid (set user ID, also called SUID) is a Unix file permission bit. When it's set on an executable, the program runs with the privileges of the file's *owner* rather than the user who started it. A setuid-root program therefore runs as root, whoever launches it.

## Why it exists

Some tasks need privilege for a narrow purpose. `passwd` must write to `/etc/shadow`, which only root can modify, yet every user must be able to change their own password. Making `passwd` owned by root and setuid solves that: users run it, it runs as root, and it's written to change only the caller's own entry.

```
$ ls -l /usr/bin/passwd
-rwsr-xr-x 1 root root 59976 /usr/bin/passwd
```

The `s` in place of the owner's `x` shows the setuid bit. There's also **setgid** (an `s` in the group position), which runs the program with the file's group.

## Real and effective IDs

A process has several user IDs:

- the **real UID**: who actually started it
- the **effective UID**: whose permissions are checked, which setuid changes to the file's owner
- the **saved UID**: lets the program drop privileges temporarily and regain them

Careful setuid programs do their privileged work first, then drop privileges permanently with `setuid(getuid())` before doing anything else.

## Why it's a favourite target

Every setuid-root program is code an ordinary user can run with root privileges, so any bug in it can become root access:

- a buffer overflow in the program
- running another program via `PATH` or with an environment the attacker controls
- a program that can open arbitrary files, run shell commands, or load plugins
- a misconfiguration: an admin making a general-purpose tool such as `find`, `vim` or `python` setuid, which lets anyone run commands as root

Finding setuid files is one of the first steps of local privilege escalation:

```bash
find / -perm -4000 -type f 2>/dev/null
```

Defenders run the same command to audit for unexpected ones. Mounting file systems with `nosuid` disables the bit entirely there.

## Common mistakes

- **Making scripts setuid.** Linux ignores the bit on scripts for good reason; use a small compiled wrapper or `sudo` instead.
- **Not dropping privileges** once the privileged part is done.
- **Trusting the environment.** Clear it and use full paths.

## Where you'll meet it

The Linux privilege escalation lessons in ethical hacking, file permissions in Linux internals, and audit exercises in the detection course.
