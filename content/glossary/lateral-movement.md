---
related: privilege-escalation, persistence, command-and-control, firewall, ssrf
---
Lateral movement is how an intruder spreads from the first machine or account they compromised to others inside the same network. The first foothold is rarely the target: it might be one employee's laptop, while the data the attacker wants is on a database server or in the domain controller. Lateral movement is the path between them.

## How attackers move

- **Reusing credentials:** passwords, hashes or tickets harvested from the first machine work on others, especially when local administrator passwords are shared or users reuse passwords.
- **Remote administration tools** the network already uses: SSH, RDP, WinRM, PowerShell remoting, PsExec, WMI. Using legitimate tools helps the activity blend in.
- **Exploiting internal services** that are unpatched because they "aren't exposed to the internet".
- **Abusing trust relationships:** SSH keys that grant access to many hosts, service accounts with broad rights, management servers that can run code everywhere.
- **Pivoting:** using a compromised host as a relay to reach network segments that aren't otherwise reachable.

Each step often combines with privilege escalation: gain admin on one host, harvest the credentials stored there, use them on the next.

## Why it matters

Most of the damage in a serious breach happens during this phase, and it can last days or months. A network where one compromised laptop can reach everything is called *flat*; in a flat network a single phishing email can lead to total compromise.

## Defences

- **Segmentation:** split the network into zones, with firewalls between them, so a workstation can't reach database servers directly.
- **Unique local administrator passwords** on every machine (for example with Windows LAPS), so one stolen hash doesn't open every door.
- **Least privilege for admin accounts:** separate admin accounts used only from dedicated admin workstations, never for email and browsing.
- **Multi-factor authentication** for remote access and administrative tools.
- **Monitoring east–west traffic:** unusual logins between workstations, admin tools used from odd sources, one account authenticating to many hosts in a short time.

## Detection signals

- a user account logging in to machines it never normally uses
- remote service creation or remote command execution on many hosts
- authentication with password hashes rather than passwords
- workstations connecting to each other's administrative ports
- logins at unusual times or from unusual hosts

## Common mistakes (by defenders)

- **Trusting everything inside the perimeter.**
- **Shared local admin passwords.**
- **Leaving admin credentials cached** on ordinary workstations.

## Where you'll meet it

The lateral movement lesson in ethical hacking, network segmentation and firewall rules in the detection course, and credential handling in the security courses.
