---
related: privilege-escalation, sudo, setuid, ring-3, lolbin
---
UAC (User Account Control) is the Windows feature that asks for confirmation before a program uses administrator rights. Even when you're signed in as an administrator, programs normally run with standard rights; when one needs more, Windows shows a consent prompt (or asks for an administrator's password), and only then starts it with full privileges.

## How it works

When an administrator signs in, Windows creates **two** access tokens:

- a **filtered** (standard) token, with administrator powers removed, used for everything by default
- a **full** (elevated) token, used only after the user approves a UAC prompt

Each process has an **integrity level** that reflects this: *medium* for normal programs, *high* for elevated ones, *system* for core services, and *low* for sandboxed ones such as parts of browsers. Lower-integrity processes can't write to or control higher-integrity ones.

```
explorer.exe (medium) ──▶ setup.exe asks to elevate ──▶ prompt on the secure desktop
                                                      ──▶ setup.exe (high)
```

The prompt appears on a separate *secure desktop* so that ordinary programs can't click "Yes" for you.

## Similar ideas elsewhere

UAC plays a role similar to `sudo` on Linux and macOS's authorisation prompts: work normally with limited rights, and elevate deliberately and visibly for specific tasks.

## Not a security boundary

Microsoft states explicitly that UAC in its default configuration is a *convenience and safety* feature, not a security boundary. Some auto-elevating Windows components can, in certain configurations, be abused to move from medium to high integrity without a prompt. These *UAC bypasses* are a common step for malware already running as an administrator user. They don't help a standard (non-administrator) user, which is why that distinction matters.

## Defensive settings

- **Use standard user accounts** for daily work, with a separate administrator account. This is the single most effective measure: bypasses no longer apply.
- **Set UAC to "Always notify"**, which removes most auto-elevation.
- **Require credentials** rather than just consent on shared or sensitive machines.
- **Monitor** for elevation from unusual parent processes and for changes to UAC-related registry settings.

## Common mistakes

- **Treating UAC as the thing that stops malware.** It slows it down and makes elevation visible; it doesn't make an administrator account safe.
- **Turning UAC off** to stop the prompts, which runs everything with full rights.
- **Clicking "Yes" by reflex.** The prompt only helps if someone reads it.

## Where you'll meet it

The Windows privilege escalation lesson in ethical hacking, and elevation monitoring in the detection course.
