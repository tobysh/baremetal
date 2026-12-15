Audit a listing. Lines are `suid <owner> <path>`, `sudo <user> <NOPASSWD|PASSWD> <path>`, `cap <capability> <path>` or `group <user> <group>`. A program is risky if the text after its last `/` is `bash`, `find`, `vim` or `python3`. Report, in input order: `suid <path>` for a risky program that is setuid and owned by root; `sudo <user> <path>` for a risky program allowed with `NOPASSWD`; `capability <path>` for `cap_setuid`; `docker <user>` for membership of `docker`. If nothing is reported print `no findings`.

Several inputs are tried.
