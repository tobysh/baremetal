---
related: malware, lateral-movement, rootkit, privilege-escalation, environment-variable
---
Persistence is any change an intruder makes so their access survives a restart, a logout, or a password change. Without it, a reboot would end the intrusion. With it, malware or a backdoor quietly starts again every time, and the attacker can come back whenever they like.

## Common techniques

**On Linux:**

- **cron jobs** or **systemd services and timers** that run the attacker's program
- **shell start-up files** such as `~/.bashrc` or `~/.profile`, which run at every login
- **SSH `authorized_keys`**: adding the attacker's key gives password-less access
- new or modified **user accounts**, including extra accounts with UID 0
- modified **system binaries or libraries**, or entries in `/etc/ld.so.preload`

**On Windows:**

- **Run and RunOnce registry keys**, which start programs at logon
- **scheduled tasks** and new **services**
- **start-up folders**
- **WMI event subscriptions** that run code when an event occurs
- **DLL search-order hijacking:** a malicious library placed where a legitimate program will load it

Attackers often install several mechanisms, so that removing one isn't enough.

## Detecting it

Persistence has to be stored somewhere the system will look at start-up, which means it leaves traces that defenders can audit:

- compare scheduled tasks, services, run keys, cron entries, systemd units and `authorized_keys` against a known-good baseline
- watch for creation of new services, tasks and accounts in the logs
- tools such as Sysinternals Autoruns (Windows) list every auto-start location in one place
- file integrity monitoring on start-up scripts and system directories

```bash
# A quick Linux review of common locations
crontab -l; ls -la /etc/cron.* /var/spool/cron 2>/dev/null
systemctl list-unit-files --state=enabled
grep -r . ~/.ssh/authorized_keys /root/.ssh/authorized_keys 2>/dev/null
```

## Responding

When persistence is found, removing the one entry isn't enough. Assume there are others, find how the attacker got in, rotate credentials they may have taken, and for serious compromises rebuild the machine from a trusted image rather than cleaning it.

## Common mistakes (by defenders)

- **Rebooting and assuming the problem is gone.**
- **Removing one mechanism** and stopping there.
- **Not baselining** auto-start locations, so nothing looks unusual.

## Where you'll meet it

The persistence lesson in ethical hacking, malware behaviour in the malware analysis course, and detection rules in the detection course.
