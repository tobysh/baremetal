# Deployment

This is the single place for everything that must happen before Baremetal is exposed publicly. Local development needs none of it. Threat model and open limitations: `docs/security.md`.

## Checklist

1. **Reverse proxy** that overwrites `X-Forwarded-For`; set `TRUSTED_PROXY_HOPS` (production refuses to start without it). See "Proxy contract".
2. **HTTPS**, and `NEXT_PUBLIC_SITE_URL` set to the real origin (canonical URLs, sitemap, og:image).
3. **Secrets:** fresh `AUTH_SECRET` (`openssl rand -base64 48`), `ANTHROPIC_API_KEY`, `SMTP_URL` and `EMAIL_FROM`; schedule the email worker ("Account email delivery"). Keep them in a root-owned environment file.
4. **MongoDB** with authentication, bound to loopback, backed up.
5. **Runner isolation:** required separate runner service/uid, systemd cgroup limits and a delegated `RUNNER_CGROUP_ROOT` subtree tested with a memory bomb on a disposable deployment host. For a public site consider disposable hosts or VMs (Firecracker, gVisor) so a kernel exploit cannot reach the web server.
6. **Legal:** set `LEGAL_ENTITY_NAME`, `LEGAL_ADDRESS`, `LEGAL_CONTACT_EMAIL`, `LEGAL_JURISDICTION` (the footer shows "operator name to be confirmed" until then). The Terms, Privacy Notice and Cookie Policy are drafts written from what the code does; have a lawyer review them.
7. Use `npm ci` so the lockfile controls versions; re-run `npm audit --omit=dev`.
8. On an existing database after upgrading: `npm run recompute-xp -- --confirm-backup` (site stopped, backup taken), then `npm run backfill-achievements`.

## Required production environment

In production (`NODE_ENV=production`) `src/instrumentation.ts` refuses to boot, and lists every problem at once, unless all of these are set: `NEXT_PUBLIC_SITE_URL` (must be `https://`; it is inlined at build time, so set it for `npm run build` too), `LEGAL_ENTITY_NAME`, `LEGAL_ADDRESS`, `LEGAL_CONTACT_EMAIL`, `SMTP_URL`, `EMAIL_FROM`, and an `AUTH_SECRET` of at least 32 characters. `TRUSTED_PROXY_HOPS` and `RUNNER_SOCKET` are enforced the same way. The hook does not run during `next build`, so CI builds need no placeholders.

The same-origin check on API routes compares the complete `Origin` (scheme, hostname and port) against `NEXT_PUBLIC_SITE_URL` in production and never reads `X-Forwarded-Host`. Development keeps the `Host` comparison so phone and LAN testing works.

## Per-IP limits (shared addresses)

Learners in a school, college or office share one public IP, so per-IP numbers are deliberately generous and tunable. Signed-in traffic is admitted and limited per account; IP limits mostly constrain anonymous and brand-new traffic.

| Variable | Default | Applies to |
|---|---|---|
| `AUTH_LIMIT_SIGNUP_IP` | 30 / 15 min | sign-up attempts per IP (the CAPTCHA and per-email limits still apply) |
| `AUTH_LIMIT_LOGIN_IP` | 60 / 15 min | sign-in attempts per IP (per email+IP lockouts still apply) |
| `CAPTCHA_LIMIT_IP_MINUTE` | 120 / min | CAPTCHA challenges per IP |
| `RUN_LIMIT_ANON_IP` | 30 / 10 min | runs by signed-out visitors per IP |
| `TUTOR_LIMIT_IP_HOUR` | 120 / hour | tutor questions per IP, **accounts under 24 h old only** |
| `RUNNER_INFLIGHT_USER` | 2 | queued+running runner requests per signed-in account |
| `RUNNER_INFLIGHT_IP` | 6 | queued+running runner requests per IP, anonymous visitors only |

Unknown-IP traffic still gets a quarter of each IP limit. The runner service reads the two `RUNNER_INFLIGHT_*` variables; the web app sends only which kind of key each request carries (`kinds` in the runner request, optional, so web and runner must be upgraded together).

## Go build cache seed

Without help, every Go compile rebuilds the standard library inside the throwaway sandbox. Pre-build it once and let each compile use a private copy-on-write overlay of it:

```sh
sudo install -d -o baremetal-runner /var/cache/baremetal/gocache
sudo -u baremetal-runner env GO_CACHE_SEED=/var/cache/baremetal/gocache GO_TOOLCHAIN_DIR=... npx tsx scripts/warm-go-cache.mts
```

The Docker runner image does this itself on first start (`deploy/docker/runner-entrypoint.sh`, default `GO_CACHE_SEED=/var/cache/baremetal/gocache`; mount a volume there to keep it across restarts); the systemd layout still needs the manual step above. Set `GO_CACHE_SEED` in the runner service environment. It needs bubblewrap >= 0.10 (`--tmp-overlay`; check `bwrap --version`) and unprivileged overlayfs in user namespaces. Without the variable, or if the directory is missing, behaviour is unchanged. Re-run the warm-up after upgrading Go. The seed is only written by the warm-up; learner jobs mount it as the read-only lower layer (checked by checksum before and after a run).

Measured on a development machine (one Go lesson, Test): cold about 3.5 s, with the seed about 0.3 s (0.14 s on repeat). The cache is about 200 MB.

## Runner slots and memory

Builds and program runs use separate slot pools, and a job holds a compile slot only while its compiler runs: `RUNNER_COMPILE_SLOTS` (default 2) and `RUNNER_RUN_SLOTS` (default 3), each with its own queue of up to 24. Size them against the service's `MemoryMax`:

    compile slots x 2 GB (address-space limit; tmpfs pages count against the job's cgroup)
  + run slots x 512 MB
  + headroom for the runner process itself
  <= MemoryMax

With the defaults, 2 x 2 + 3 x 0.5 = 5.5 GB under `MemoryMax=6G`. Raise compile slots only together with `MemoryMax`. `/health` reports both pools.

`RLIMIT_NPROC` counts every process of the runner uid, so concurrent jobs share it. When `RUNNER_CGROUP_ROOT` is set, per-job `pids.max` is the real limit and the rlimit headroom is raised to 4096 as a backstop; without it the headroom stays at 48. `npm run test:concurrent-go` fires eight Go tests at once and fails on any resource error (busy is fine).

## Runner limits

The sandbox implementation is in `src/lib/runner-engine.ts`; public web handlers
use `runner-client.ts`. Production requires a separate runner service. Use the
systemd templates and installation procedure below rather than spawning compiler
children under the web service. The runner keeps two compile and three run slots with up to 24
waiting jobs per pool (see "Runner slots and memory"), and limits in-flight requests per account and per IP.

Compiler and execution cgroups have separate limits. The service-wide ceiling
bounds their combined memory and processes. Verify both the per-job limits and
normal compiler performance on the intended machine before exposing the runner.

## Proxy contract

Per-IP limits group IPv6 addresses by /64 and map IPv4-mapped addresses to their IPv4 address; individual addresses are retained in security logs and CAPTCHA bindings. Per-IP limits (anonymous runs, tutor IP quota, CAPTCHA, auth endpoints) read the entry of `X-Forwarded-For` that *your* proxy added. For that to be safe:

- A ready-made template is in `deploy/nginx/baremetal.conf`.
- The proxy **overwrites** `X-Forwarded-For` with the peer address (nginx: `proxy_set_header X-Forwarded-For $remote_addr;`). `$proxy_add_x_forwarded_for` appends, which keeps the client's own entries.
- The proxy drops any client-supplied `X-Forwarded-Host` (`proxy_set_header X-Forwarded-Host "";`).
- Use `TRUSTED_PROXY_HOPS=1` when nginx overwrites the header with its direct peer address. With a CDN, either validate its signed/client-IP header against trusted CDN ranges and overwrite with the verified client address (still one hop), or explicitly configure every trusted hop to preserve an authenticated chain and set the matching hop count. Do not combine an overwritten one-entry header with a two-hop setting.
- In production the app **refuses to start** if `TRUSTED_PROXY_HOPS` is unset, and logs the value at boot. If a request arrives with a shorter chain than the hop count, it is treated as "unknown": a per-process bucket with a quarter of the normal limit.

## MongoDB authentication

```js
// mongosh, once, as an admin
use baremetal
db.createUser({ user: "baremetal", pwd: passwordPrompt(), roles: [{ role: "readWrite", db: "baremetal" }] })
```

Start `mongod` with `--auth --bind_ip 127.0.0.1` (or a Unix socket), then set
`MONGODB_URI=mongodb://baremetal:<password>@127.0.0.1:27017/baremetal?authSource=baremetal` in the root-owned environment file.

Production refuses to start when `MONGODB_URI` carries no user and no `authMechanism` (`productionConfigProblems` in `src/instrumentation.ts`). `MONGODB_ALLOW_UNAUTHENTICATED=1` overrides that for throwaway test databases and logs a warning at boot; never set it on a real deployment.

### Required tutor budget index

Database initialization requires the unique `tutor_spend.key` index. Tutor
reservations use capped upserts and rely on duplicate-key rejection when a
balance is exhausted; without uniqueness a second document could bypass the
ceiling. If index creation fails, database initialization now rejects instead
of exposing a connection with unenforced budget limits.

On failure, check the underlying error for database permissions, availability,
an incompatible existing index, or duplicate keys. Do not suppress the error or
drop spend records to bring the application online. If duplicate balances exist,
stop application writes, take and verify a backup, and inspect the affected keys
and their recorded amounts. Reconcile them into one balance per key while
preserving all recorded spend conservatively; choosing an arbitrary duplicate
or resetting the amount could grant extra allowance. Keep the backup and a
record of the repair. Recreate the unique index, verify it is unique, and only
then restart the application. No automatic data repair or migration is performed.

## Maintenance scripts

`npm run recompute-xp -- --confirm-backup` rewrites XP from progress and refuses to run without the flag; take `npm run backup-db -- --verify` first. Run it with the site **stopped**, or a pass recorded during the run can be lost or counted twice.

## Per-job cgroup v2 limits

Set `RUNNER_CGROUP_ROOT` to an empty cgroup-v2 subtree delegated to the runner service uid, with the `memory`, `pids`, `cpu` and `io` controllers enabled in its `cgroup.subtree_control`. The parent containing the web process must remain outside that subtree (cgroup v2's no-internal-process rule). Ask the service manager to delegate these controllers (`Delegate=memory pids cpu io`); create the empty jobs subtree during service setup. Do not make the cgroup hierarchy generally writable.

The runner creates a fresh child per compiler or execution process, sets `memory.max` (2 GiB compile / 512 MiB execution), `memory.swap.max=0`, `pids.max` (512 / 128), `cpu.max=200000 100000`, and `io.weight=default 100`, and joins it before starting Bubblewrap. Failure to create or configure a requested cgroup stops the job; there is no silent fallback. Descendants are killed and the child removed when the sandbox exits. These are per-job limits in addition to the service-wide limits above. Go compilation and QEMU use this path too.

Without `RUNNER_CGROUP_ROOT`, only the existing rlimits, sandbox limits and service-wide cgroup apply. This is the local development default. **Production deployment remains incomplete until the delegated subtree and a memory-bomb check have been exercised on the actual host.** This workspace exposes `/sys/fs/cgroup` read-only, so per-job enforcement could not be tested here.

Compilation now happens entirely on size-capped private tmpfs, with read-only input sources. Only the executable is copied back over a pipe, capped at 64 MiB. Normal compile scratch is 512 MiB and Go scratch is 1 GiB; `/tmp` and `/dev/shm` have separate explicit caps. Runtime work directories, including the QEMU kernel image, are read-only. QEMU serial output goes through bounded scratch; debug results use its stdio backend. Keep the aggregate service memory cap because separate tmpfs mounts can consume their limits together.

## Account email delivery

Signup requires email verification and collects no password: the account holds a random, unknown hash until the owner follows the emailed link, chooses a password once there and is signed in (so someone who signs up with another person's address can never set it). A validated `?next=` from the signup page is stored on the verification record and used as the post-verification landing page. Existing accounts without the verification field remain accepted. Verification tokens expire after 24 hours. Reset links use a fragment so the token is not sent in the initial page request; existing query links remain valid until they expire. SMTP is required for production signup and recovery.

Account emails are queued with encrypted payloads, leased for delivery, and removed on success or after seven days. Requests trigger delivery after their response. Install `deploy/systemd/baremetal-email.service` and `baremetal-email.timer` (`systemctl enable --now baremetal-email.timer`); the timer runs the command below every minute under the web uid with the web environment file, so failures and restarts are retried. Without it, reset and verification mail stops after a restart. Only one drainer runs at a time (a process flag plus a 15 minute database lease in `locks`), so the timer and in-request delivery do not overlap. SMTP uses one pooled transport with connect, greeting, socket and DNS timeouts, and `queueEmail` refuses more than 10 messages per recipient per hour.

```sh
node --conditions=react-server --env-file=.env.local --import tsx scripts/deliver-email.mts
```

Delivery is at least once, so a crash after SMTP accepts a message may cause a duplicate. Monitor delivery failures and expired jobs. Use `npm ci` for deployment so the committed lockfile controls dependency versions; production dependency audit on 29 October 2026 reported zero advisories.

## Content Security Policy

`src/proxy.ts` sets a per-request policy on every page: a fresh nonce plus the SHA-256 hashes of the inline scripts in the prerendered shells, with no `script-src 'unsafe-inline'` (details and the reasoning in `docs/security.md`). Deployment consequences:

- Run `next start` from the project directory: the proxy reads the shells from `.next/server/app` on its first request. If a read fails or no executable shell scripts are found, pages return uncached 503 responses with a strict policy. The `[csp] prerendered shell validation failed` log includes recovery instructions. Restore the complete build and restart; production never falls back to allowing arbitrary inline scripts.
- Do not add a `Content-Security-Policy` header in nginx (`deploy/nginx/baremetal.conf` has none; a second header is enforced as well) and do not cache HTML pages in nginx or a CDN, because a cached page would carry a stale nonce.
- After each build, run `npx tsx scripts/security/csp-check.mts https://<site>` (add `--no-browser` where Chromium is not installed). It fails if any inline script is not covered, which is how a Next or React upgrade that adds a shell script would show up.

## Database backup and restore

`npm run backup-db` writes `<BACKUP_DIR>/<db>-<UTC timestamp>/` with a format-2 `manifest.json` (per-collection counts, index definitions, compressed-file and canonical-document SHA-256 digests) and one `<collection>.jsonl.gz` per collection. Canonical Extended JSON and disabled BSON numeric promotion preserve ObjectId, Date, Long and Double types, including explicit small Long/Double values. Index definitions also use canonical Extended JSON. It is pure Node on the `mongodb` driver, so it works where `mongodump` is not installed. It reads `MONGODB_URI` and `MONGODB_DB` exactly as the app does, never prints credentials, and refuses a `BACKUP_DIR` inside the repository. Files are mode 0600 in a 0700 directory, and a backup directory only appears once it is complete. Current readers accept existing format-1 backups; older readers reject format 2 before any restore writes, so use the current restore command for new backups.

| Setting | Default |
| --- | --- |
| `BACKUP_DIR` | `~/baremetal-backups` |
| `BACKUP_KEEP` / `--keep N` | 14 newest backups of this database are kept, older ones are pruned |

```sh
npm run backup-db -- --verify                       # back up, then prove it restores
npm run restore-db -- ~/baremetal-backups/baremetal-20261029T020000Z --verify   # check any backup, touches only a throwaway db
npm run restore-db -- <dir>                         # restore into an EMPTY database
npm run restore-db -- <dir> --force                 # replace the backed-up collections in a non-empty database
npm run restore-db -- <dir> --db baremetal_copy     # restore somewhere else
```

Before restore drops or writes collections, every artifact is checked for safe paths, gzip/EJSON validity, document counts and available digests. `--verify` restores into a uniquely named throwaway database, compares counts and available canonical-document digests, then drops it. Legacy format-1 backups without digests retain count-based verification; content types already lost in an old export cannot be reconstructed. Digests detect corruption, not an attacker who can also modify the manifest. Custom collection options, validators and default collations are not captured; this format is scoped to Baremetal's standard collections. TTL indexes are restored, so already-expired rows may disappear during verification.

Restore refuses to touch a database that already holds documents unless `--force` is given. Stop all application, email and maintenance writers before a real restore. The export reads collections sequentially without a snapshot: an integrity check does not prove cross-collection consistency. For an authoritative standalone recovery copy, pause all writers for the backup too; a quiet period alone is not a consistency guarantee. A replica-set snapshot/oplog backup strategy is an alternative to validate separately. Preserve off-host backups and test recovery against a separate database before relying on them.

**Scheduling (systemd timer).** `/etc/systemd/system/baremetal-backup.service`:

```ini
[Service]
Type=oneshot
User=baremetal-backup
WorkingDirectory=/srv/baremetal
EnvironmentFile=/etc/baremetal/backup.env   # MONGODB_URI (read-only role), MONGODB_DB, BACKUP_DIR=/var/backups/baremetal
ExecStart=/usr/bin/npx tsx scripts/backup-db.mts --verify
ExecStartPost=/usr/local/bin/baremetal-offsite.sh
UMask=0077
```

`/etc/systemd/system/baremetal-backup.timer`:

```ini
[Timer]
OnCalendar=*-*-* 03:15:00
RandomizedDelaySec=10min
Persistent=true
[Install]
WantedBy=timers.target
```

Enable with `systemctl enable --now baremetal-backup.timer`. A failed backup or failed `--verify` exits non-zero, so the unit shows as failed: alert on that (`OnFailure=` or monitoring of `systemctl is-failed`). Give the backup user a MongoDB role with only `read` (`backup` also works) on the app database, not the app's `readWrite` account.

**Off-host copy.** A backup on the same disk does not survive the disk or the host. Copy the newest directory elsewhere after each run, for example `rclone copy` or `rsync` to another machine or object storage with versioning, and keep at least one copy that the web host cannot delete (append-only or a separate account). Test a real restore from the off-host copy at least once a quarter.

**Encrypt before it leaves the host.** The database holds password hashes, TOTP secrets, session-adjacent data and email addresses. Treat a backup as the most sensitive file on the server. Encrypt the archive before copying, e.g. in `baremetal-offsite.sh`:

```sh
latest=$(ls -d "$BACKUP_DIR"/baremetal-* | sort | tail -1)
tar -C "$BACKUP_DIR" -cf - "$(basename "$latest")" | age -r "$AGE_PUBLIC_KEY" > "$latest.tar.age"
# or: ... | gpg --encrypt --recipient backups@example.org > "$latest.tar.gpg"
```

Keep the private key off the web host (the host only needs the public key). Pruning on the host removes old plain directories; remove old `.tar.age` files on the same schedule. Note `AUTH_SECRET` is not in the database: back it up separately, since encrypted columns and the email queue need it to be read after a restore.

## Separate runner service (required by the production app)

The web app now requires `RUNNER_SOCKET` in production and returns 503 when the
runner is unavailable. It never falls back to execution under the web user.
Development without that setting and curriculum verification scripts can still
use the direct engine. Deploy web and runner from the same commit so both resolve
the same stable exercise IDs and authored tests.

Templates are in `deploy/systemd/`. The assumed layout is:

- `/opt/baremetal-web`: web release, readable by `baremetal-web`.
- `/opt/baremetal-runner`: separate read-only runner release, readable by
  `baremetal-runner`; no `.env*`, database files, backups or application secrets.
- `/etc/baremetal/web.env`: root-owned mode 0600; read by systemd for the web unit
  only. It contains `TRUSTED_PROXY_HOPS=1` and the real application/database/email
  settings. Do not override `RUNNER_SOCKET` there.
- `/run/baremetal-runner/runner.sock`: mode 0660 inside a mode-0750 directory,
  owned by `baremetal-runner:baremetal-exec`. Add only the web user to the shared
  execution group. The web user can connect but cannot replace the socket.

Create separate system users `baremetal-web` and `baremetal-runner` and the
`baremetal-exec` group. Install Node 22+, compiler toolchains under `/usr`,
Bubblewrap and QEMU. Install the web release with `npm ci` and build it; create
its `.next/cache` directory writable by the web user. For the runner release,
copy only `package.json`, `package-lock.json`, `tsconfig.json`, `content/`,
`scripts/runner-service.mts`, `scripts/runner-host.mts`, and these library files:
`runner-engine.ts`, `runner-types.ts`, `runner-protocol.ts`, `runner-resources.ts`,
`gamification.ts`, `learning.ts`, `verdict.ts`, plus the `curriculum/` directory and the `kernel/` directory (the osdev support files, read at runtime from `src/lib/kernel`). `deploy/prod.sh` copies exactly this set and checks that the runner entry point still loads. Run `npm ci`
there as the release installer, not the service user. The runner uses the `tsx`
runtime, so retain development dependencies. Keep both releases root-owned and
unwritable by service users. Do not copy the web working directory wholesale.

Install the unit files and run `systemctl daemon-reload`, then start the
runner followed by the web unit. The runner host entrypoint moves its supervisor
into a child cgroup and enables the delegated `memory`, `pids`, `cpu` and `io`
controllers in the empty jobs subtree. Every execution joins its own job cgroup
before Bubblewrap starts. Production runner startup requires this configuration.
The template uses the system service path
`/sys/fs/cgroup/system.slice/baremetal-runner.service`; update its
`ReadWritePaths` if the unit is placed in another slice.

The runner has a private network, Unix/netlink-only socket creation, no web environment,
and inaccessible web release, secrets and database directories. Netlink sockets remain available for Bubblewrap to initialise isolated loopback interfaces. Its service
resource ceiling bounds all children together; job cgroups bound each compile or
run. This reduces exposure but does not turn a shared-kernel host into a VM.

### Deployment verification and recovery

These checks need a disposable copy of the real deployment host and are **not
verified by the development workspace**:

1. Confirm both units use different numeric users and that the web environment
   is absent from the runner's process environment.
2. Run `sudo node --import tsx scripts/runner/host-checks.mts --disposable` from a
   checkout containing the validation script. It verifies secret/database
   isolation in the runner's mount/network namespaces, deliberately exercises
   cgroup memory pressure, checks the process limit, and verifies cleanup and a
   subsequent healthy run. Never run pressure probes on a shared production host.
3. Run `npm run test:runner` on a disposable verification host for all five
   languages, admission limits and disconnect cleanup. This suite launches its
   own test-mode runner; step 2 validates the actual systemd runner.
4. Stop the runner: reading lessons and saved progress must still work, and Run
   must report temporary unavailability. Restart it and verify Run/Test recover.
5. Configure SMTP and schedule the email worker, then verify signup and password
   recovery using a real mailbox. Verify backup restore to a separate database.

The daemon refuses to overwrite an existing socket. A clean stop removes it;
`RuntimeDirectory` is removed by systemd after a crash/restart. For manual runs,
remove a stale socket only after confirming its owner has stopped.

Roll out the runner before switching web traffic. If isolation fails, keep
execution unavailable while repairing or rolling back both releases together;
do not restore in-process production execution. Monitor structured runner logs
for `runner_busy`/`runner_failure`, request duration, active/queued jobs and
cancellations. Logs intentionally omit code, secrets and admission identities.


## Accounting health and recovery alerts

Run `npm run check:accounting` under the web environment to inspect aggregate
accounting health. This command uses a direct database connection without index
initialization or repair writes. It emits counts only, with no account IDs,
emails, code or reservation keys, and exits with status 1 when attention is
needed. Schedule it in your existing monitoring system and alert on a nonzero
exit; a successful command does not prove that earlier history was complete.

Live work is counted without triggering an alert. Attention is needed for review
events or pending XP older than ten minutes, unfinished tutor calls older than
one hour, settlements older than ten minutes, malformed recovery timestamps or
states, personal spend documents whose owner no longer exists, or spend
documents at least 8 MiB in size. Counts are observed across separate reads and
may change during a concurrent request or account deletion; recheck before a
manual intervention. Each database operation has a 30-second server deadline.

For queued review events, fix database connectivity/permissions and allow the
startup or periodic recovery worker to replay them; do not clear `pendingEvent`
to hide an error. For tutor reservations, preserve the journal and markers so
settlement remains idempotent. Unknown abandoned active calls retain their
maximum hold conservatively; do not refund them unless upstream accounting
establishes the actual charge. For orphaned personal balances, verify the owner
was deleted and take a backup before targeted cleanup; retain anonymous global
totals. Investigate document growth before raising request quotas further.
Pending XP uses the existing `flagged-accounts` and reconciliation procedure.

## Scaling beyond one runner host (design note, not implemented)

The runner is one process on one host. Its admission counts (`inFlight` per account/IP) and its queues are in-memory and local to that process, so two runner processes would each enforce their own limits and queue. Options when one host is not enough:

1. **Several runner sockets or hosts with client-side selection.** The web app picks a runner per request (round-robin or least-loaded using the `/health` pool counts) and skips unhealthy ones. Simple and stateless, but admission becomes per-runner: a user could hold their per-account limit on each runner, so either hash the user key to a fixed runner (sticky) or accept the multiple. Needs a TCP/TLS or mTLS transport instead of the Unix socket, with the same request validation.
2. **A shared job queue in MongoDB that runners pull from.** The web app inserts a job (with the hashed admission keys), runners claim jobs atomically (`findOneAndUpdate`) while they have free slots, and the web app waits for the result (change stream or polling). Admission counts and queue limits then live in one place, and runners can be added or drained freely. Costs: more latency per run, job and result documents containing learner code (retention and privacy-notice updates), and cancellation has to be a flag the runner polls.

Either option keeps the per-job sandbox and per-job cgroup as they are; only admission and routing change.
