---
related: process, stdin, sudo, persistence, privilege-escalation
---
An environment variable is a named text setting that every process carries and passes on to the processes it starts. `PATH`, `HOME`, `USER` and `LANG` are familiar examples. They let you configure a program without changing its code or command line.

## Where they live

The environment is a list of `NAME=value` strings stored in a process's memory, next to its command-line arguments. When a process starts a child with `fork` and `exec`, the child gets a copy by default. Changes in the child never affect the parent: that's why a script that sets a variable can't change your shell's environment, unless you `source` it.

```bash
$ export GREETING=hello     # set in the shell and mark for export
$ ./prog                    # prog inherits GREETING
$ DEBUG=1 ./prog            # set only for this one command
```

## Reading them

```c
const char *home = getenv("HOME");   // NULL if not set
if (!home) home = "/";
```

```rust
let level = std::env::var("LOG_LEVEL").unwrap_or_else(|_| "info".into());
```

```go
port := os.Getenv("PORT")      // "" if unset
if port == "" { port = "8080" }
```

## Important ones

| Variable | Meaning |
|---|---|
| `PATH` | directories searched, in order, for commands typed without a path |
| `HOME` | the user's home directory |
| `LD_PRELOAD` | shared libraries the dynamic loader loads first, before any others |
| `LD_LIBRARY_PATH` | extra directories searched for shared libraries |
| `LANG`, `LC_*` | language and formatting conventions |

## Security implications

The environment is attacker-controlled input whenever a less trusted user can set it for a more trusted program:

- **`PATH` hijacking:** if a privileged script runs `tar` without a full path, and the attacker can put their own `tar` earlier in `PATH`, their program runs with the script's privileges.
- **`LD_PRELOAD`:** injects a library into a program. The loader ignores it for setuid programs for exactly this reason, but a misconfigured `sudo` rule that keeps it is a classic privilege escalation.
- **Secrets in the environment:** API keys passed as variables can leak to child processes, crash reports and `/proc/<pid>/environ`.

Privileged programs should start from a clean, minimal environment and use full paths.

## Common mistakes

- **Not handling "unset".** `getenv` returns `NULL` in C; dereferencing it crashes.
- **Assuming changes propagate upwards.** A child can't change its parent's environment.
- **Trusting it in a privileged program.**

## Where you'll meet it

The process and shell lessons, configuration in Go services, `LD_PRELOAD` and `PATH` abuse in the privilege escalation lessons, and persistence techniques in malware analysis.
