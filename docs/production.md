# Running Baremetal in production

A start-to-finish runbook: choose a topology, build a release, stand it up, verify it, operate it, recover it. It ties together the pages that hold the details; it does not repeat them.

| For | Read |
|---|---|
| Every variable | [configuration.md](configuration.md) |
| Proxy contract, cgroups, email worker, backup scripts | [deployment-hardening.md](deployment-hardening.md) |
| Throughput numbers | [capacity.md](capacity.md) |
| Threat model and accepted limits | [security.md](security.md) |
| Optional microVM shell | [shell-deployment.md](shell-deployment.md) |

**What is and is not verified.** The systemd layout (`deploy/systemd/`) is the reference deployment. The Docker and Kubernetes files under `deploy/docker/` and `deploy/k8s/` were written from the code and the systemd units and have **not been built or run**: the container runtime and a cluster were not available when they were written. Treat them as a starting point, and do not expose them publicly until the runner checks in "Verify before launch" pass inside them.

## 1. The shape of the system

```
internet ─ TLS ─▶ reverse proxy ─▶ web (Next.js, :3000) ──▶ MongoDB
                                      │  ├─▶ SMTP, Anthropic API (outbound)
                                      │  Unix socket
                                      ▼
                                  runner (compilers, bubblewrap, QEMU, per-job cgroups)
```

- **Web** never executes learner code. In production it refuses to start without `RUNNER_SOCKET`.
- **Runner (systemd reference layout)** is a separate service and uid with no external network, no web secrets and no database access. If it is down, lessons and progress still work; Run and Test report that they are temporarily unavailable.
- **MongoDB** holds everything, including rate-limit counters and tutor budgets. Because limits live in the database, you can run several web processes. The runner's queues and per-account in-flight counts are **in memory**, so each runner enforces its own.
- **Email worker** drains an encrypted queue every minute.
- **`AUTH_SECRET`** is not in the database. Lose it and the encrypted email queue and keyed hashes are unreadable after a restore.

### Choose a topology

| Option | Pick it when | Cost |
|---|---|---|
| **One Linux host, systemd** (reference) | Almost always, up to a few hundred concurrent learners | You patch a host. Everything is verified |
| **One host, Docker Compose** | You want reproducible releases and easy rollback on one box | Runner needs relaxed container security (see "Containers") |
| **Kubernetes** | You already run a cluster and have a dedicated node pool for the runner | Most moving parts; the runner is the hard part (see "Kubernetes") |

Whatever you choose, the runner executes hostile code on a **shared kernel**. For a public site prefer a disposable host or a VM boundary (Kata, Firecracker) around it so a kernel exploit cannot reach the web process, secrets or database.

### Size it

One runner process has 2 compile and 3 run slots by default; `MemoryMax` must cover `compile slots × 2 GB + run slots × 512 MB + headroom` (6 GB for the defaults). Start with:

| Component | Minimum | Notes |
|---|---|---|
| Runner host | 4 vCPU, 8 GB RAM, fast SSD | Go compiles are the slowest path; seed the Go cache ([deployment-hardening.md](deployment-hardening.md), "Go build cache seed") |
| Web | 1 vCPU, 2 GB RAM | `MemoryMax=2G` in the unit |
| MongoDB | 2 vCPU, 4 GB RAM, SSD | Small data; backups and replication matter more than size |

Measure on the real host with `npm run load:run-mix` before launch ([capacity.md](capacity.md)).

## 2. Before you start

- A domain, and DNS you control. A CAA record limiting issuers is cheap and worth it.
- SMTP provider with the sending domain verified (SPF, DKIM, DMARC). Production will not start without `SMTP_URL` and `EMAIL_FROM`.
- Anthropic API key if you want the tutor (set `TUTOR_BUDGET_GLOBAL_DAY_USD` to a number you are happy to lose in a day).
- Legal details: `LEGAL_ENTITY_NAME`, `LEGAL_ADDRESS`, `LEGAL_CONTACT_EMAIL`. Have the legal pages in `content/legal/` reviewed.
- A place to keep secrets and an **off-host, encrypted** backup destination that the web host cannot delete from.
- A host with Linux ≥ 5.x, **cgroup v2**, unprivileged user namespaces and overlayfs enabled (`stat -fc %T /sys/fs/cgroup` must print `cgroup2fs`).

## 3. Build a release

Build once in CI, deploy the same artifact everywhere, and deploy **web and runner from the same commit** (they resolve the same lesson ids and authored tests).

CI gates, in order:

```sh
npm ci
npx tsc --noEmit && npm run lint
npm run test:unit && npm run check:legal && npm run check:theme && npm run check:ids
NEXT_PUBLIC_SITE_URL=https://example.com npm run build     # inlined at build time
npm audit --omit=dev
```

On a host with gcc, rustc, go, bubblewrap and QEMU (a nightly job or the release host): `npm run verify:content` and `npm run test:sandbox`. After the build is deployed, run `npx tsx scripts/security/csp-check.mts https://<site>`; it fails if a Next or React upgrade added an inline script the CSP does not cover.

Tag releases with the git SHA. Keep the previous release's directory or image so rollback is a pointer change.

## 4. Provision the host (systemd)

**Scripted alternative.** `sudo deploy/prod.sh` performs steps 1-3, 8 and the parts of 5, 7 and 9 that can be automated, and `sudo deploy/uninstall.sh` reverses it. Use `--dry-run` first: it prints every action and changes nothing.

- Supports Linux with systemd on apt, dnf, zypper or pacman. It stops with an explanation on macOS, BSD and OpenRC systems.
- It records only what it created or installed in `/var/lib/baremetal-setup/manifest` (packages with their new dependencies, users, files, units, the MongoDB user). Anything that already existed is never recorded and never touched.
- It does not install MongoDB, request certificates, edit `mongod.conf`, `nginx.conf` or firewalls, or open ports. It adds one nginx site file, only when certificates for the domain already exist.
- `uninstall.sh` asks before every item. Packages and users are checked for other users (reverse dependencies, other nginx sites, running processes, files owned elsewhere) and need a typed confirmation if anything is found. Dropping the database needs its own typed confirmation, and a database that already had data when the installer ran is never offered for deletion.
- It has been dry-run on Arch only. Real installs on Debian, Fedora and openSUSE have not been exercised, so run it on a disposable machine first.

The numbered steps below describe what it does, and are the manual procedure.

1. **Users and groups.** `baremetal-web`, `baremetal-runner`, group `baremetal-exec` (web is a member; it can reach the socket but cannot replace it).
2. **Packages.** Node 22+, gcc, Rust, Go (or `GO_TOOLCHAIN_DIR`), bubblewrap ≥ 0.10, `qemu-system-x86_64`, nginx, certbot. Pin versions; toolchain upgrades change compile output, so rerun `verify:content` afterwards.
3. **Layout.** `/opt/baremetal-web` (full release), `/opt/baremetal-runner` (the runner subset, root-owned, read-only to the service; the file list is in [deployment-hardening.md](deployment-hardening.md), "Separate runner service"), `/etc/baremetal/web.env` (root, mode 0600).
4. **Secrets.** Generate `AUTH_SECRET` with `openssl rand -base64 48`; store a copy in your password manager or secret store, not on the host only.
5. **MongoDB.** Install, then enable authentication and bind to loopback (or a private interface behind a firewall). Create an app user with `readWrite` on `baremetal` only, and a separate `read`-only user for backups. Prefer a **replica set** (even one node): `recompute-xp` uses transactions when available, and snapshot backups need it. Disable transparent huge pages and use XFS/ext4 as MongoDB recommends.
6. **Firewall.** Inbound 80/443 (and SSH from a bastion or allow-list). MongoDB, port 3000 and the runner socket are never reachable from outside. Outbound from the host: 443 (Anthropic), your SMTP port, DNS, package mirrors. The runner unit has `PrivateNetwork=yes`.
7. **Reverse proxy and TLS.** Copy `deploy/nginx/baremetal.conf`, set `server_name` and certificate paths, obtain certificates with certbot, and set `TRUSTED_PROXY_HOPS=1`. The non-negotiables: the proxy **overwrites** `X-Forwarded-For`, drops `X-Forwarded-Host`, adds no CSP header and caches no HTML.
8. **Units.** Install everything in `deploy/systemd/` that you use. Start the runner first, then the web unit, then `systemctl enable --now baremetal-email.timer` and the backup timer ([deployment-hardening.md](deployment-hardening.md), "Database backup and restore").
9. **Run `systemd-analyze security`** on both units and watch the journal for `EPERM` after the first start; the hardening in the web unit is marked as not verified on a real host.

Minimum `/etc/baremetal/web.env`:

```sh
NEXT_PUBLIC_SITE_URL=https://example.com
TRUSTED_PROXY_HOPS=1
AUTH_SECRET=...
MONGODB_URI=mongodb://baremetal:...@127.0.0.1:27017/baremetal?authSource=baremetal
MONGODB_DB=baremetal
SMTP_URL=smtps://user:pass@smtp.example.com:465
EMAIL_FROM="Baremetal <no-reply@example.com>"
LEGAL_ENTITY_NAME=...
LEGAL_ADDRESS=...
LEGAL_CONTACT_EMAIL=...
ANTHROPIC_API_KEY=...
# RUNNER_SOCKET comes from the unit file. Never set BM_INSECURE_COOKIES here.
```

## 5. Verify before launch

Do these on the real host (or a disposable copy), and record the output:

1. Start the web unit with a variable missing and confirm it exits listing every problem; then fix it.
2. `curl -sI https://example.com/` shows HSTS, a nonce-based CSP, `X-Frame-Options: DENY`, no `X-Powered-By`. Run the CSP check from section 3.
3. From two different networks, confirm the app sees distinct client IPs (a wrong `TRUSTED_PROXY_HOPS` makes all visitors share one rate-limit bucket).
4. `sudo node --import tsx scripts/runner/host-checks.mts --disposable` on a disposable host: secret/database isolation, memory bomb, fork bomb, CPU throttling, orphan cleanup. A failure is missing evidence, not a pass.
5. `npm run test:runner` for all five languages, including the `osdev` kernel track.
6. Stop the runner: lessons and progress still load, Run reports unavailability. Start it: Run recovers without restarting web.
7. Sign up with a real mailbox and complete verification; request a password reset. Stop the email timer and confirm mail queues, then restart it.
8. `npm run backup-db -- --verify`, then restore into a separate database (`npm run restore-db -- <dir> --db baremetal_copy`).
9. Create an admin: `npm run make-admin -- you@example.com` (run with the production env), enable TOTP, and check the admin overview shows SMTP configured and an empty queue.
10. `npm run check:accounting` exits 0.

## 6. Day-two operations

**Monitor and alert on**

| Signal | Source | Alert when |
|---|---|---|
| Site up | External probe of `/robots.txt` (static, needs no database) plus a real page | 2 consecutive failures |
| Web ready | `GET /api/health` on the site: `{ok, db, runner}`, HTTP 503 when MongoDB or the runner socket is unreachable (cached 5 s). Readiness and external monitors only, never liveness | Non-200 for a few minutes |
| Runner ready | `GET /health` on the runner socket: `ready`, active and queued slots | Not ready, or queue near 24 for minutes |
| Runner events | Structured logs `runner_busy`, `runner_failure` | Rising rate |
| Accounting | `npm run check:accounting` (exit 1 = attention) | Any non-zero exit |
| Email queue depth | Admin overview; failed or expired jobs in the logs | Growing depth or any expiry |
| Backups | Unit failure of `baremetal-backup.service` (non-zero exit on failed `--verify`) | Any failure, or no success in 26 h |
| Tutor spend | `tutor_spend` and the daily budget variables | 80% of `TUTOR_BUDGET_GLOBAL_DAY_USD` |
| Host | Disk, memory, `pids.events` on the runner cgroup, certificate expiry | Standard thresholds |
| Auth abuse | `npm run flagged-accounts` | Weekly review |

Ship logs off-host. Application logs deliberately omit code, secrets and admission identities, but they still contain IPs and request paths: mind your retention against the privacy notice.

**Routine**

- Weekly: review flagged accounts and `npm audit --omit=dev`; check disk and backup size.
- Monthly: apply OS and Node security updates (restart runner, then web); renew or confirm certificate auto-renewal; rotate nothing blindly, see below.
- Quarterly: restore a real backup from the **off-host** copy into a scratch database and run the site against it.

**Rotating secrets**

- `ANTHROPIC_API_KEY`, `SMTP_URL`, MongoDB passwords: change in the environment file and restart.
- `AUTH_SECRET`: changing it invalidates what it keys (sessions, queued email, hashed admission keys). Do it only on suspected exposure, with the site stopped, and expect everyone to sign in again.

## 7. Releasing and rolling back

1. Take and verify a backup if the release touches data.
2. Deploy the **runner** first, then **web**, from the same commit. Web is stateless, so a rolling restart behind the proxy has no downtime if you run two web processes; with one, expect a few seconds.
3. Run the CSP check and a smoke test (sign in, run a C lesson, ask the tutor).
4. If lesson difficulty changed: stop the site, `npm run backup-db -- --verify`, `npm run recompute-xp -- --confirm-backup`, `npm run backfill-achievements` if needed, start the site. **Never run `recompute-xp` while the site is serving passes.**
5. Rollback is redeploying the previous web and runner together. Do not restore in-process execution to work around a runner problem.
6. Renaming a lesson id loses learners' progress for it: check `npm run check:ids` in CI.

Production installer builds use `git archive HEAD` and require a clean checkout. Commit the release first; ignored local files and credentials are excluded.

## 8. Backup and disaster recovery

- Nightly `npm run backup-db -- --verify` by timer, from a dedicated backup credential (see the verification permissions below), to a directory outside the repository; encrypt (`age`) and copy off-host to storage the web host cannot delete from.
- The export reads collections sequentially without a snapshot. For an authoritative recovery copy, pause writers or use replica-set snapshots plus oplog and validate that strategy yourself.
- Back up `AUTH_SECRET` and `/etc/baremetal/` separately from the database backups.
- **Rebuild procedure** (test it): new host → section 4 → restore into an empty database (`restore-db <dir>`) → start runner, then web → run section 5 items 2, 4, 7, 10. Targets: decide your RPO (backup interval) and RTO (time to rebuild) and write them down; a nightly backup means up to a day of progress at risk.

Verification restores into randomly named `<source-prefix>_verify_<random>` databases and drops them. A read-only source credential cannot do this. MongoDB roles cannot grant privileges by database-name prefix. Use a separate isolated MongoDB instance for backup verification, or a tightly controlled verification credential with the required create/insert/index/read/drop privileges across scratch databases; never grant these broader rights to the web credential. The supplied `--verify` job uses one connection for source reads and verification, so its credential must cover both.

## 9. Security hygiene

- Production never sets `BM_INSECURE_COOKIES`, `SHELL_MODE=unjailed` or `SHELL_LAUNCHER_MODE=unjailed`.
- The interactive shell stays off unless you complete [shell-deployment.md](shell-deployment.md) on a dedicated host and set `SHELL_HOST_VERIFIED=1`.
- Admin accounts use TOTP; keep their number small; admin sessions are shorter by design.
- Keep the site on the latest Node 22 LTS patch, Next and bubblewrap; read release notes for sandbox-relevant changes.
- Put `security.txt` and a contact in place; decide who is on call for a sandbox-escape report.
- Re-run `npm run test:sandbox` after any kernel, bubblewrap or toolchain upgrade on a disposable host.

## 10. Incident runbooks

| Symptom | First checks |
|---|---|
| Web will not start | Journal lists every missing production setting; `TRUSTED_PROXY_HOPS`, `RUNNER_SOCKET`, `AUTH_SECRET` length |
| Pages return 503 with a strict CSP | `[csp] prerendered shell validation failed`: the `.next` build is incomplete or `next start` is not run from the project directory. Restore the full build and restart |
| Run/Test says unavailable | Runner unit status; stale socket (remove only after confirming its owner stopped); `/health`; `pids.events`/OOM in the journal |
| Runs are slow or queue | Compile slots busy; Go cache seed missing; host CPU steal; raise slots only together with `MemoryMax` |
| Everyone is rate limited at once | Wrong `TRUSTED_PROXY_HOPS` or a proxy appending instead of overwriting `X-Forwarded-For` |
| No emails | Timer not running, SMTP credentials, provider rejecting the sender domain, queue depth in the admin overview |
| Sign-ins fail after a restore | `AUTH_SECRET` differs from the one in use when the data was written |
| Startup fails creating the `tutor_spend` unique index | Follow "Required tutor budget index" in [deployment-hardening.md](deployment-hardening.md); do not drop spend records |
| Suspected sandbox escape | Stop the runner, snapshot the host for forensics, rotate every secret the host could read (it should hold none for the runner uid), rebuild from a clean image, then review `docs/security.md` |

## 11. Containers

`deploy/docker/` contains `Dockerfile.web`, `Dockerfile.runner`, `compose.yaml`, an nginx config for the stack and `env.example`.

**Web image.** Straightforward: `node:22-bookworm-slim`, builds with `NEXT_PUBLIC_SITE_URL` as a build argument (one image per origin, because the value is inlined), runs as uid 10001 on a read-only root with a tmpfs over `.next/cache`. It keeps `node_modules` including dev dependencies because `next start` is not a standalone build and the email and backup jobs run through `tsx`. The health check requests `/robots.txt`.

**Runner image.** The hard part. Containers block exactly what the runner needs:

| Needs | Why | What the compose file does |
|---|---|---|
| Unprivileged user namespaces, `unshare`, `mount` | bubblewrap builds each job's sandbox | `seccomp=unconfined`, `apparmor=unconfined` |
| Unmasked `/proc` | bubblewrap mounts a fresh procfs | `systempaths=unconfined` |
| A writable, delegated cgroup-v2 subtree | Per-job `memory.max`, `pids.max`, CPU and IO limits are mandatory in production | Private cgroup namespace, `/sys/fs/cgroup` remounted read-write, entrypoint hands the subtree to the runner uid and drops privileges |
| Toolchains under `/usr` (Go under `GO_TOOLCHAIN_DIR`) | Compile and run lessons | Installed in the image |

This **weakens the container boundary**, so run the stack on a host dedicated to Baremetal, never alongside other workloads. Docker is not a security boundary for hostile code; if that is a concern, put the runner in a microVM (Kata, Firecracker) or use the systemd layout on a VM.

Build and run:

```sh
docker build -f deploy/docker/Dockerfile.web --build-arg NEXT_PUBLIC_SITE_URL=https://example.com -t baremetal-web:$SHA .
docker build -f deploy/docker/Dockerfile.runner -t baremetal-runner:$SHA .
cd deploy/docker && cp env.example .env && chmod 600 .env   # fill in, set RELEASE=$SHA
docker compose up -d
```

Edit `nginx.conf` (domain) and obtain certificates on the host with certbot, mounted read-only. Then work through section 5, particularly `host-checks.mts` and `test:runner` **inside** the runner container. Expect to iterate: the runner container settings are the part most likely to need adjusting for your Docker version, cgroup driver and kernel. Do not publish MongoDB or runner ports; the compose file keeps the database on an internal network.

Container practice that applies regardless: pin base images by digest, rebuild weekly for OS patches, scan images in CI, never bake `.env` files or secrets into an image (the `.dockerignore` excludes them), and keep the volume `mongo-data` on backed-up storage.

## 12. Kubernetes

**Security blocker (SEC-02): do not expose this template publicly.** The runner currently shares the web pod's network namespace and uses an unconfined outer seccomp profile. Its service can reach the web container and the pod's permitted egress destinations. Bubblewrap isolates learner processes, but this does not provide the service-level network isolation of the systemd deployment. A separate runner deployment with an authenticated transport and enforced runtime isolation is still required.


Manifests are in `deploy/k8s/`, numbered in apply order. Prerequisites: an ingress controller (examples assume ingress-nginx and cert-manager), a CNI that enforces NetworkPolicy, a container registry, and **MongoDB outside the cluster's stateless workloads**: use a managed MongoDB service such as Atlas (real MongoDB, not a compatible clone) or an operator-managed replica set. Do not run a single-pod MongoDB with an emptyDir.

### Walkthrough

1. **Images.** Build and push `baremetal-web` and `baremetal-runner` as in section 11. Pin by digest in the manifests.
2. **Dedicated node pool for the runner.** Label `baremetal/pool=runner` and taint `baremetal/runner=true:NoSchedule`. The manifests schedule the pod there; nothing else should share these nodes. Prefer a VM-isolating `RuntimeClass` (Kata) and uncomment `runtimeClassName` in `20-app.yaml`. Nodes need cgroup v2.
3. **Namespace and config.** `kubectl apply -f 00-namespace.yaml -f 10-config.yaml`. Edit the ConfigMap first (site URL, legal details, sender).
4. **Secrets.** Create `baremetal-secrets` from your secret manager; `11-secret.example.yaml` shows the keys. Create a separate `baremetal-backup-secret` with a dedicated verification-capable MongoDB URI. The runner container deliberately gets **no** `envFrom`.
5. **App.** `kubectl apply -f 20-app.yaml`. One pod holds two containers, **web** and **runner**, that share an in-memory `emptyDir` carrying the Unix socket; the web container joins group 10003 to connect. Scale by adding replicas of the whole pod. Each replica's runner enforces its own admission limits, which is acceptable because per-account limits are mostly in the database; if you need global runner limits see "Scaling beyond one runner host" in [deployment-hardening.md](deployment-hardening.md). The pod has a `maxUnavailable: 0` rolling update and a PodDisruptionBudget.
6. **Ingress.** `kubectl apply -f 30-ingress.yaml`. The client-IP point matters most: `TRUSTED_PROXY_HOPS=1` is correct only if the ingress sees the real client address. On a cloud load balancer use `externalTrafficPolicy: Local` or PROXY protocol, then confirm from two networks (section 5, item 3). The tutor path gets its own Ingress with buffering off for streaming.
7. **Network policy.** `kubectl apply -f 40-networkpolicy.yaml` after adding your MongoDB, SMTP and any private endpoints to the egress rules. Default deny stays on.
8. **Jobs.** `kubectl apply -f 50-cronjobs.yaml` for the email drain (every minute) and the nightly verified backup to a PVC. Copy backups off-cluster; a PVC in the same cluster is not disaster recovery.
9. **Verify** with section 5. Run the host checks in a disposable namespace on the same node pool: `kubectl exec` into the runner container and run `scripts/runner/host-checks.mts`-style probes, and `npm run test:runner` from a debug pod with the same image.

### Kubernetes-specific caveats

- **The runner is unverified here.** Pod security restrictions (`seccompProfile: Unconfined`, `SYS_ADMIN`, running as root until the entrypoint drops privileges, unmasked `/proc`) must be allowed by your cluster's admission policy; the namespace label in `00-namespace.yaml` is `privileged` for that reason. Managed clusters differ on whether a writable delegated cgroup is possible at all; Kata/VM runtimes are the most promising path. If per-job cgroups cannot be delegated, **do not run it**: production requires them.
- **Probes.** The web probes hit `/robots.txt` (static). The runner's readiness probe queries its own `/health` over the socket. Do not point liveness at a route that needs MongoDB, or a database blip restarts every pod.
- **Rolling updates** must keep web and runner in the same pod template; that guarantees the same-commit rule. Image tags are the SHA.
- **Graceful stop.** `terminationGracePeriodSeconds: 30` covers the runner's 15 s stop budget and in-flight tutor streams; raise it if you extend limits.
- **Autoscaling.** An HPA on CPU works for the web container but runner load is bursty and memory-bound; scale on runner queue depth if you export it, or add replicas manually before events (a class starting).
- **Resources.** The runner container's memory limit must satisfy the formula in section 1; the pod's `requests` should reflect what the node must reserve, or the scheduler will overpack and job cgroups will hit OOM.
- **Upgrades that need downtime.** `recompute-xp` needs the site stopped: scale the Deployment to zero first (`kubectl scale deploy/baremetal --replicas=0`), run it as a one-off Job, scale back.
- **Secrets at rest.** Enable encryption at rest for Secrets or use an external secret store; restrict `get secrets` with RBAC; `automountServiceAccountToken` is off for every pod here.

## 13. Go-live checklist

- [ ] CI green, release tagged, web and runner from the same commit
- [ ] Production env complete; app boots without warnings
- [ ] TLS valid, HSTS on, HTTP redirects, certificate renewal tested
- [ ] `TRUSTED_PROXY_HOPS` confirmed from two networks
- [ ] MongoDB auth on, not reachable externally, app user is `readWrite` only
- [ ] Runner isolation checks passed on the real deployment (`host-checks`, `test:runner`, `test:sandbox`)
- [ ] CSP check passes
- [ ] SMTP verified end to end; email timer running
- [ ] Backup timer running, one restore tested from the off-host copy, `AUTH_SECRET` backed up
- [ ] Alerts wired (site, runner, accounting, backups, certificate, disk)
- [ ] Tutor budgets set; Anthropic key scoped to this use
- [ ] Legal details set and pages reviewed
- [ ] Admin account with TOTP created; on-call and rollback plan written down
