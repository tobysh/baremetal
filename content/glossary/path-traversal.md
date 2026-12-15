---
related: sql-injection, ssrf, idor, parser, malformed
---
Path traversal (or directory traversal) lets an attacker reach files outside the folder an application meant to serve, by putting `../` sequences or absolute paths into a file name. A download handler meant to serve `/srv/uploads/report.pdf` ends up returning `/etc/passwd`, configuration files with secrets, or source code. If the feature writes files, it can overwrite them.

## How it happens

```c
char path[512];
snprintf(path, sizeof path, "/srv/uploads/%s", name);   // name comes from the request
FILE *f = fopen(path, "rb");
```

With `name = "../../etc/passwd"`, the path becomes `/srv/uploads/../../etc/passwd`, which the operating system resolves to `/etc/passwd`. Variants that bypass naive filters include:

- absolute paths: `/etc/passwd`, where joining functions may discard the base directory
- URL encoding: `%2e%2e%2f`, or double encoding `%252e%252e%252f`
- backslashes on Windows: `..\..\windows\win.ini`
- **symbolic links** inside the allowed directory that point outside it
- archive entries named `../../.bashrc` when extracting a ZIP or tar file (*zip slip*)

## Defences, best first

1. **Don't use user input as a path at all.** Store files under generated IDs and keep the original name only as metadata. Then there's nothing to traverse.
2. **Allowlist names:** accept only `[A-Za-z0-9._-]`, reject `..`, and reject names starting with `.` or `/`.
3. **Resolve, then check the prefix.** Turn the full path into a canonical absolute path and confirm it's still inside the base directory:
   ```c
   char real[PATH_MAX];
   if (!realpath(path, real)) return -1;               // also resolves symlinks
   size_t n = strlen(BASE);                            // BASE = "/srv/uploads"
   if (strncmp(real, BASE, n) != 0 || (real[n] != '/' && real[n] != '\0')) return -1;
   ```
   The check on the character after the prefix stops `/srv/uploads-old` from passing as `/srv/uploads`.
4. **Use APIs that confine for you:** `openat2` with `RESOLVE_BENEATH` on Linux, Go's `os.Root` (Go 1.24+), or a chroot or container for the whole service.
5. **Least privilege:** run the service as a user that can't read secrets it doesn't need.

## Common mistakes

- **Removing `../` once**: `....//` becomes `../` after one replacement.
- **Checking before decoding** URL-encoded input.
- **String-prefix checks without resolving** symlinks and `..` first.
- **Trusting names inside archives.**

## Where you'll meet it

The path traversal lesson in the C security course, file handling in application security, archive extraction in the Go compression course, and file servers in Go services.
