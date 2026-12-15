---
related: fileless-malware, persistence, lateral-movement, static-analysis, base64
---
A LOLBin ("living off the land binary") is a legitimate program, already installed on the system and usually signed by the operating system's vendor, that an attacker uses for malicious purposes. Instead of bringing their own tools, which antivirus might recognise, attackers use what's already there. The technique as a whole is called *living off the land*.

## Why attackers like it

- **No new files to detect:** the program is trusted, signed and expected to be present.
- **Allow-listing doesn't block it:** policies that only allow approved programs approve these.
- **Activity blends in:** administrators use the same tools every day.

## Typical examples

**Windows:**

| Program | Legitimate use | Abused for |
|---|---|---|
| `powershell.exe` | administration and scripting | downloading and running code in memory |
| `certutil.exe` | certificate management | downloading files, Base64 decoding |
| `mshta.exe` | running HTML applications | executing remote script |
| `rundll32.exe` | running functions in DLLs | executing malicious DLLs |
| `bitsadmin.exe` | background transfers | downloading payloads |
| `wmic.exe` | system management | remote execution |

**Linux:** `curl` and `wget` to fetch payloads, `bash` and `python` to run them, `ssh` to tunnel, `crontab` and `systemctl` for persistence, `tar` and `base64` to package and hide data.

The LOLBAS project (Windows) and GTFOBins (Unix) catalogue these programs and their abusable features. Defenders use them to know what to watch.

## Detecting it

Since the programs themselves are legitimate, detection focuses on *how* they're used:

- **command-line logging:** process creation events with full command lines (Windows event 4688 or Sysmon event 1, Linux auditd), then rules for suspicious combinations
- **unusual parent and child relationships:** a Word document starting PowerShell; a web server starting a shell
- **encoded or obfuscated arguments:** `powershell -EncodedCommand …`, long Base64 strings
- **network activity from tools that rarely use the network**, such as `certutil` connecting to the internet
- **PowerShell script block logging**, which records the decoded script that actually ran

## Reducing the risk

Remove or block tools nobody needs, restrict scripting engines with application control policies (allowing PowerShell only for administrators, in constrained language mode), and make sure process and command-line logging is enabled before you need it.

## Common mistakes (by defenders)

- **Trusting signed Microsoft or system binaries automatically.**
- **Logging process names without command lines.**
- **Alerting on every PowerShell run**, which drowns real signals in noise; focus on suspicious patterns and parents.

## Where you'll meet it

The living-off-the-land lesson in the malware course, fileless techniques, and command-line detection rules in the detection course.
