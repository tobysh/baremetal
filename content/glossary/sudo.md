---
related: setuid, privilege-escalation, environment-variable, ring-3, persistence
---
`sudo` is a Linux and Unix tool that runs a command as another user, usually root, if the system's rules allow it. Instead of logging in as root, administrators run individual commands with `sudo`, and every use is checked against a policy and logged.

## How it works

`sudo` is itself a setuid-root program. When you run `sudo apt update`:

1. It runs as root because of its setuid bit.
2. It reads the policy in `/etc/sudoers` (and files in `/etc/sudoers.d/`) to see whether *you* may run *this* command as *that* user.
3. It usually asks for **your own** password (not root's) to confirm it's really you, and caches that for a few minutes.
4. It logs the attempt, cleans the environment, and runs the command as the target user.

`sudo -l` lists what the current user is allowed to run.

## The policy

```
# user   hosts=(run as)   commands
ana      ALL=(ALL:ALL)    ALL                       # full root
deploy   ALL=(root)       /usr/bin/systemctl restart web
backup   ALL=(root)       NOPASSWD: /usr/bin/rsync
%admin   ALL=(ALL)        ALL                       # everyone in group admin
```

Always edit it with `visudo`, which checks the syntax: a broken sudoers file can lock everyone out of administration.

## Why it's a privilege-escalation hotspot

Narrow-looking rules are often wider than intended, because many programs can run other programs:

- **Editors and pagers:** `sudo vim file` can run `:!sh`, and `sudo less` can run `!sh`, giving a root shell.
- **Interpreters and tools with escape hatches:** `python`, `find -exec`, `tar --checkpoint-action`, `awk`, `git`, `zip`. The GTFOBins project catalogues hundreds.
- **Wildcards:** `/usr/bin/cat /var/log/*` also matches `/var/log/../../etc/shadow`.
- **Writable targets:** if a user may run `/opt/tools/backup.sh` as root and can edit that file, they can run anything.
- **Kept environment variables** such as `LD_PRELOAD`.

`sudo -l` is therefore one of the first commands run after gaining access to a Linux machine, by attackers and auditors alike.

## Common mistakes

- **Granting a command that can spawn a shell** while believing it's restricted.
- **`NOPASSWD` on broad rules**, which means anyone who gets the account gets root.
- **Relative paths or writable scripts** in rules.

## Where you'll meet it

The Linux privilege escalation lessons in ethical hacking, misconfiguration audits in the detection course, and administration tasks in the deployment parts of the Go services course.
