# Baremetal audit

Audit date: 15 November 2026. Commit `bd15487` on `main`, plus the uncommitted working tree (`deploy/docker/`, `deploy/k8s/`, `deploy/lib/`, `deploy/prod.sh`, `deploy/uninstall.sh`, `.dockerignore`, `docs/production.md`, and edits to `docs/README.md`, `docs/deployment-hardening.md`, `src/app/learn/page.tsx`). Findings in uncommitted files are marked **(uncommitted)**.

This was a read-only audit. The only file created is this one. No source file was changed.

**Evidence labels used throughout**

- **[V] verified**: I ran it or reproduced it (command output is in the appendix).
- **[C] confirmed in code**: read at the cited lines, not executed.
- **[U] unverified**: inferred; the entry says what would confirm it.

Eight area audits ran in parallel (web security, tutor, code quality and performance, UX and accessibility, three content slices, DevOps and supply chain). I audited the runner and sandbox myself and re-checked the headline claim of every area against the code before including it.

---

## Implementation status — 15 November 2026

This is the first remediation batch; the original audit below is retained as evidence, not a statement that every finding remains unchanged.

Implemented:

- WEB-01: reject normalised protocol-relative redirect paths; regression payloads added.
- SEC-03: permit IPv4/IPv6 sockets in the systemd runner's isolated network.
- SEC-04: seccomp permits socket creation only for Unix, IPv4 and IPv6 families; a real sandbox regression checks AF_NETLINK, AF_PACKET, AF_ALG and AF_VSOCK are rejected while permitted sockets work.
- SEC-05/SEC-06 (partial): use a fixed sandbox hostname and deny `quotactl_fd`; other proc host-information exposure remains.
- OPS-01: runner includes verdict and kernel support files, checks imports during image build, and retains the `tsx` runtime even with NODE_ENV=production. The staged runner subset imports successfully locally.
- OPS-02: label job pods and permit DNS, MongoDB and SMTP egress. Private destinations still require deployment-specific rules.
- OPS-03: manifest reads use fd 3 so file prompts retain terminal stdin. Empty package-usage results no longer trigger errexit. A PTY dry-run regression covers both and runs in CI.
- OPS-04: correct backup verification credential guidance; read-only source access alone is insufficient. Runtime database-role verification remains outstanding.
- OPS-06: production installer archives committed HEAD and requires a clean checkout; Docker excludes local agent state, credentials and scratch artifacts.
- OPS-10: tutor ingress has body/rate/connection limits; document the dedicated-controller snippet requirement.
- OPS-11: job timeouts, main-only push trigger, and no cancellation of main runs. MongoDB version alignment remains open.
- OPS-14 (partial): validate the HTTPS origin before interpolating its domain into nginx configuration. Environment-value quoting remains open.
- PERF-03/PERF-04: partial reconciliation indexes, request-scoped progress memoisation and exclusion of previousCode. Index explain plans remain outstanding.
- PERF-06 (partial): close a failed Mongo client; broader pool/backoff/migration work remains.
- Email queue: reset the in-process draining flag even when database acquisition fails.
- TUT-03 (partial): simulated-lab security scope and track/exercise identifiers in tutor context. Refusal telemetry remains open.
- Tutor challenge context: use the selected exercise's task and unlocked hints, with a regression.
- Production rejects BM_INSECURE_COOKIES=1. Web systemd binds to loopback.
- Content: correct the bit-packing byte, assembly flag/immediate explanations and comment diagnostics. Go runtime uses GOMAXPROCS=4; this does not replace race-detector grading (LD-01 remains open).
- Add tutor leak checks to the isolated regression suite; correct runner/test documentation. Preserve the catalogue navigation fix from the inherited working tree.

Validation: 111 unit tests pass; typecheck, ESLint, production build, tutor quick-fix/leak/cost checks, uninstall PTY regression, shell syntax checks, Compose configuration and Kubernetes YAML parsing pass. The sandbox escape suite passes with the new socket/hostname check. YAML parsing is not Kubernetes schema validation. Docker images, Kubernetes resources and installed systemd services have not been exercised on a deployment host.

Remaining launch blockers include SEC-01 (forgeable Go/Rust grading), SEC-02 (shared Kubernetes network and unconfined outer seccomp), offensive-content terms/gating, anonymous signup progress recovery, production verification and the other unlisted roadmap items. The Kubernetes runbook now explicitly identifies SEC-02 as a blocker; documenting it does not fix it.

---

## Follow-up audit and remediation — 15 November 2026

The first remediation commit was amended to use `Toby <tobysh08@gmail.com>` for author and committer, without a co-author trailer. Its amended hash is `82aa724`.

A focused re-audit of that batch found and corrected these gaps:

- The seccomp family check covered `socket()` but omitted `socketpair()`. Both now enforce the permitted families. The sandbox regression checks denied families through both syscalls and confirms Unix socket pairs still work.
- The installer checked for a dirty checkout after packages/users could be created. It now verifies a committed, readable, clean checkout during preflight, before configuration prompts or host changes. Git inspection failures fail closed.
- The installer EXIT cleanup returned failure when no staging directory existed, causing successful dry runs to exit nonzero. Cleanup now succeeds when no directory needs removal.
- Several installer environment values were still unquoted. Every assignment now uses one quoting helper, with backslash/quote escaping and rejection of line breaks before installation begins. Dry-run fixtures cover quoting, injected assignments, early preflight rejection and successful completion; no real host installation was performed.

Continued remediation:

- WEB-02: username availability is checked independently of email existence, including after duplicate-insert races. Real signup-form regressions cover taken usernames with both registered and unregistered email addresses, and preserve the generic response for an existing email paired with an available username.
- WEB-03: remove the account-wide timed lockout. Account-wide failures still require a CAPTCHA, and pair-scoped attempt reservations/backoff remain enforced. A real login-form regression confirms that distributed failures and a legacy account-delay row cannot prevent an owner with the correct password and a valid CAPTCHA from signing in from another network.
- WEB-04: canonical network buckets group IPv6 by /64 and map IPv4-mapped IPv6 to its IPv4 address. Invalid addresses receive the reduced unknown-address allowance. Apply the buckets to auth, password-attempt pairs, CAPTCHA issuance limits, anonymous runs/hints, analytics limits, tutor limits and concurrent shell admission. Keep individual client addresses in security logs and CAPTCHA signatures. Unit, shell-admission and real login/run endpoint regressions cover rotating hosts and equivalent spellings.
- OPS-14: finish environment-value quoting as described above. Update deployment/security documentation and add both deployment fixture checks to CI.

Validation: 114 unit tests, typecheck, ESLint, shell syntax checks, deployment dry-run fixtures and the real sandbox escape suite pass. The isolated production regression suite passes, including database/index creation, auth/security checks, tutor accounting, backup/restore and all 47 browser tests. Production Docker/Kubernetes/systemd validation remains outstanding. The Go/Rust grading and Kubernetes isolation launch blockers remain open; this batch does not resolve the entire audit.

### Third batch — 15 November 2026

Quick wins 17–19, 21–23 and 25 (all uncommitted):

- Run and test now announce "Running…" / "Compiling and testing…" to the live region while busy.
- A 401 on draft save shows "Sign in again" (returning to the lesson) instead of "Retry save".
- The progress track reaches 3:1 in both themes. (A `scroll-padding-top` for the sticky workspace toolbar was tried and reverted: it changed where Playwright and the browser scroll tabs into view and broke the mobile scroll-restoration spec.)
- Footer "Report a problem" mailto as a stopgap for PROD-04; it uses `LEGAL_CONTACT_EMAIL`, so set a real address before launch. The workspace report control and admin queue remain open.
- `c-allocators/07` has its own hints; `rust-http/06` and `07` drop from `impossible` to `medium` (**run `recompute-xp` once the site is not serving passes**).
- Dependabot for npm, Actions and Docker; `engines` and `.nvmrc` (Node 22); `tsx` moved to `dependencies`, lockfile regenerated.

Item 20 (carrying `next` through signup and verification) was finished in the fourth batch below.

### Fourth batch — 16 November 2026

Implemented (uncommitted until noted in the commit log):

- **SEC-01:** Go and Rust verdicts are nonce-tagged records on fd 5. The nonce arrives on fd 4 and is taken before any learner code runs (a helper package only the hidden test file imports in Go, so it initialises before the learner's `init()`; a `.preinit_array` hook in Rust). Printed `--- PASS` / `test … ok` lines are not results, and a run with no records fails. `scripts/security/integrity/fixtures-forgery.mts` gained eight Go/Rust forgeries (including reading fd 4 and guessing the nonce); all are rejected, and every Go and Rust track still verifies. The residual (reading live memory) is the same as C and is stated in `docs/security.md` L1.
- **PROD-01 / PROD-02:** signup collects no password (a random placeholder hash is stored); the mailbox owner chooses it once at verification, is signed in, and lands on the validated `next` stored on the verification record. A pre-signup draft (`bm:code:*`) is offered as a recovered draft after sign-in. The "save this progress" message now says the lesson must be passed again. Passes are not imported.
- **PROD-03:** `POST /api/solution` (signed-in, after every hint and 3 runs, or any time after a pass); opening it before the first pass ends the Unaided seal only. No early review is scheduled.
- **PROD-04:** `Report a problem` in the workspace, `lesson_reports` collection (1 year TTL, in export and deletion, in the privacy notice), `/admin/reports` queue, `SECURITY.md`, `/.well-known/security.txt`. No licence was added: that is the owner's choice.
- **OFF-01 / OFF-02:** "Security lessons" clause in the terms (**needs solicitor review**), UK Computer Misuse Act section in the law lesson, a Lab-only notice on every security-course lesson, and a one-time versioned acknowledgement stored on the account and enforced by `/api/run` for the whole security path. The law lesson is linked from the notice and gate but is not a hard prerequisite.
- **PERF-01 / PERF-02 / PERF-08 (partial):** a request partway through is served before new arrivals (regression added to `runner-fairness.mts`, now in CI); `RUNNER_MAX_QUEUED` and `RUNNER_QUEUE_TIMEOUT_MS`; `Retry-After` on 503; `/api/health` readiness. The Docker runner warms the Go cache on first start. Not done: one admission per request, queue position in the UI, structured logs with request ids, an error tracker, and the systemd Go-cache step.
- Admin work: stripe-border violations replaced with full-border cards (the XP form stays cardless so the two edit forms stay aligned; its divider is a top border on small screens only).
- **LD-02 / LD-03 (stubs):** the 17 specification-only lessons are rewritten to the standard of the early ones (explanation, worked trace, the failure modes, what the model leaves out, three graduated hints): `c-allocators/06` and `07`, `osdev-2/06` to `12`, `go-filesystems/04` to `08`, `go-query-execution/07` and `08`, and `go-distributed/07`. Task, tests and solutions are unchanged, ids are unchanged, and every trace in the text was produced by running the reference solution. Hint 3 of `c-allocators/07` no longer claims a request spills into the other pool.
- **LD-01:** the concurrency tests now catch the racy variants the audit described. `go-concurrency/04` and `go-foundations/14` use few goroutines with long loops released together (a short loop finishes before the next goroutine starts, so an unprotected `n++` passed by luck: 2 of 12 and 1 of 12 runs before, 0 of 12 now). `go-concurrency/05` gained a test where several goroutines keep recording small values while one records the true maximum, repeated for 60 rounds, which fails a check-then-store `Max` (9 of 10 runs passed before, 0 of 12 now). The reference solutions pass and run time is unchanged within noise. Each lesson now says what the tests cannot prove and points to `go test -race`. The Rust atomics lesson is unchanged.
- **A11Y-03 (partly) / A11Y-06:** the tutor chat has a Stop button that aborts the request (the server already stops on disconnect, so billing stops too) and aborts when the page is left; a partial reply is kept. Run, Test and Cancel use the 3:1 field outline. Not done: the live-region `role="log"`, the error gutter marker and axe in the Playwright specs. The Stop button has no browser test.
- **PRIV-02:** analytics visitor ids use a random per-day salt stored for two days (`analytics_salts`), not one derived from `AUTH_SECRET`.
- **PERF-13 / PERF-14:** the CSP shell-hash scan retries 30 s after a failed read; `findExercise` uses a per-curriculum lookup table.
- Validation: the isolated regression suite (production build, lint, 122 unit tests, auth e2e including the new report/solution/security-gate checks, API hardening, 55 browser tests) was run; see the commit log for the final result.

Not done: SEC-02 (Kubernetes runner isolation), the real-host deployment check, LD-01 beyond `GOMAXPROCS=4`, LD-02 and LD-03 (content rewrites), the licence, the code-structure splits and the accessibility items beyond those listed.

---

## 1. Executive summary

### Overall assessment

Baremetal is unusually well engineered for a solo project. The sandbox, the auth code, the CI and the type discipline are better than most funded products at this stage, and the repo is honest about what is unverified. The weaknesses are elsewhere:

- **Grading is not trustworthy for most lessons.** I forged a full pass on a Go lesson and a Rust lesson without solving them. The repo documents this as an accepted limitation; it now has a working proof.
- **Nothing has been deployed.** Every production path (systemd, Docker, Kubernetes) is unverified on a real host, and reading them finds defects that would stop the runner starting or break lessons.
- **The offensive-security content is technically safe but ungoverned.** No lesson ships a working offensive capability, but the terms, the tutor prompt and the lesson gating say nothing about authorised use, and UK law is never mentioned.
- **The product loses learners at the two moments that matter.** Signup throws away the anonymous first pass, and a learner who is stuck has no way out (no solution reveal, no way to report a broken lesson).
- **Content quality is uneven.** The core material is accurate. Around 20 later lessons are one-paragraph specs, about a dozen print their own solution, and several topics are taught three times.

### Scores

| Area | Score | One-line reason |
|---|---|---|
| 1. Security | 7.5/10 | Strong sandbox and auth; forgeable grading, unverified deployment, a few medium web bugs |
| 2. Code quality & architecture | 7/10 | Zero `any`, clean boundaries; two god files, scattered env handling, no migrations |
| 3. Performance & reliability | 5.5/10 | Good static rendering; tiny runner capacity, no caching of dynamic pages, thin observability |
| 4. UI/UX & accessibility | 6.5/10 | Careful workspace and theming; signup funnel and several WCAG 2.2 gaps |
| 5. Learning design & content | 6.5/10 | Accurate core path; stubs, duplication, printed solutions, missing tooling topics |
| 6. AI tutor | 6/10 | Sound coaching prompt and billing; no eval, no security scope, wrong context on challenges |
| 7. Engagement & product | 5/10 | Ethical gamification; no feedback channel, no solution reveal, no community |
| 8. Testing, DevOps & maintainability | 6/10 | Broad CI and content verification; no delivery pipeline, no licence, deployment untested |

### Top 10 issues

| # | ID | Issue |
|---|---|---|
| 1 | SEC-01 | Go and Rust lesson passes can be forged by printing result lines (reproduced) |
| 2 | OPS-01, SEC-03 | Deployment artefacts are broken as written: the runner image cannot start, and the systemd unit blocks the sockets that 12 lesson files need |
| 3 | SEC-02 | In the Kubernetes manifest the runner shares the web pod's network, with seccomp unconfined |
| 4 | OFF-01, OFF-02, TUT-03 | Offensive-security tracks have no legal framing, no acceptable-use terms, no gate and no tutor policy |
| 5 | PROD-01, PROD-02 | Signup asks for the password three times and discards the lesson the visitor just passed |
| 6 | PERF-01, PERF-02 | Runner admits 2 compiles at a time with a 24-deep queue; Go compiles run cold in every deploy artefact |
| 7 | PROD-03, PROD-04 | A stuck learner has no solution reveal, and nobody can report a broken lesson |
| 8 | WEB-01 | Open redirect after login through `safeNext` (reproduced) |
| 9 | LD-01, LD-02, LD-03 | Racy concurrency solutions pass; about 20 stub lessons; about a dozen lessons print the answer |
| 10 | WEB-03, WEB-04 | Any account can be kept locked out; per-IP limits are bypassed with one IPv6 /64 |

### Verdict

Baremetal is close to being a very good product and is not ready for a public launch. The engineering foundation is the strongest part and should be kept as it is. Before launch, three things need to happen in this order: stand the production deployment up on a real host and fix what breaks (it will break, per OPS-01 and SEC-03); decide what XP and the leaderboard mean while most grading can be forged, and say so or fix it; and put the legal and policy framing around the security tracks before more of them ship. After that, the highest return is in the funnel and the "stuck" experience rather than in more content: the platform already has 627 lessons, and the weakest fifth of them need rewriting more than the catalogue needs growing.

---

## 2. Critical & High findings

There are no Critical findings. I found no sandbox escape, no authentication bypass, no cross-user data access and no secret in the repository or its history.

### SEC-01 — Go and Rust lesson passes can be forged from learner code [V]

- **Severity:** High (integrity of XP, seals and the leaderboard; not a host or data compromise). **Likelihood:** High. **Impact:** any signed-in learner can pass most lessons without solving them.
- **Status:** documented as accepted limitation L1 in `docs/security.md:63` ("**High** risk remains for other marker-harness lessons"). This audit adds a working proof.
- **Location:** `src/lib/runner-engine.ts:1342-1378` (Go), `:1380-1408` (Rust), `:924-951` (the tamper scan), `:1028-1034` (name check).
- **Evidence:** the Go verdict is parsed from stdout with `line.match(/^\s*--- (PASS|FAIL): (\w+)/)`, and the Rust verdict with `/^test __bm_tests::(\w+) \.\.\. (ok|FAILED)$/gm`. Neither carries a nonce. The tamper scan is a text match on the source (`/---\s+(?:PASS|FAIL):/`, `/__bm_tests/`), so string concatenation defeats it. The only other check is that the reported names equal the reference run's names, and those names are shown to the learner after any honest failed attempt.
- **Reproduction** (script in the appendix; run against the engine directly):

  ```
  GO   starter allPassed: false | forged allPassed: true | results: 8  | error: null
  RUST starter allPassed: false | forged allPassed: true | results: 10 | error: null
  ```

  The Go forgery is an `init()` that writes `"-" + "-" + "- " + "PA" + "SS: " + name` for each test and calls `os.Exit(0)`. The Rust forgery writes the lines with `io::stdout().write_all` (libtest does not capture that) from the first function the tests call, then `process::exit(0)`.
- **Scope:** `npm run audit:grading` lists the trust level per lesson. Nearly all Go, Rust and kernel lessons, and most C and assembly lessons, are at the `harness` level. Only `driver.c` lessons use the external transcript verdict. Kernel lessons are weaker still, because the guest runs in ring 0 and owns the debug console the results travel on.
- **Fix, in order of effort:**
  1. Go: emit results on a pipe the learner's code cannot name. Run the test binary with `-test.v -test.json` output redirected by a wrapper `TestMain` in the hidden `bm_test.go` that writes a per-run nonce-tagged record to fd 5 after `m.Run()`, and trust only fd 5. A learner `init()` that exits early then produces no record. Add `os.Exit` and `syscall.Exit` reached before `TestMain` as an automatic fail (no record means fail).
  2. Rust: same idea with a custom harness (`harness = false` equivalent: compile tests as a normal binary whose hidden `main` runs each test under `catch_unwind` and writes nonce-tagged records to fd 5).
  3. Both: the learner still shares the process, so this raises the bar and does not close it. The real fix is the one already built for C: run the reference and the learner separately and compare transcripts. Extend `driver` lessons to Go and Rust where the lesson tests exported functions.
  4. Until then, state on the leaderboard and in the terms that XP is honour-based, and do not issue certificates or other "high-trust recognition" (the doc already says this).

### SEC-02 — Kubernetes runs the runner inside the web pod with seccomp unconfined **(uncommitted)** [C]

- **Severity:** High on any shared cluster; Medium on a dedicated node. **Likelihood:** Low to Medium (needs a sandbox or Node-level escape first). **Impact:** an escape reaches a container that shares the web container's network namespace and has no kernel syscall filter.
- **Location:** `deploy/k8s/20-app.yaml:68-85`, `deploy/k8s/40-networkpolicy.yaml:12-27`, `deploy/k8s/00-namespace.yaml:5`.
- **Evidence:**

  ```yaml
  securityContext:
    runAsUser: 0
    allowPrivilegeEscalation: true
    seccompProfile: { type: Unconfined }
    capabilities: { drop: [ALL], add: [SYS_ADMIN, CHOWN, SETUID, SETGID, DAC_OVERRIDE] }
  ```

  The runner is a second container in the `baremetal` pod. NetworkPolicy applies per pod, so the runner inherits the web pod's egress to ports 443, 465, 587 and 27017. The systemd unit, by contrast, sets `PrivateNetwork=yes`. `docs/production.md:26` says the runner has "no network", which is false for this layout.
- **What limits it today:** the entrypoint drops to uid 10002 with `setpriv --no-new-privs` before any learner code runs, and the runner has no `envFrom`, so it holds no web secrets. Learner code is still inside bubblewrap with its own network namespace and the engine's seccomp filter.
- **Exploit path:** kernel bug reachable through the engine's denylist filter, then the container's unconfined profile offers every remaining syscall; from there `localhost:3000` (the web app, which trusts proxy headers) and outbound 27017 are reachable.
- **Fix:** move the runner to its own Deployment and namespace with a zero-egress NetworkPolicy, connected by a shared socket volume on the same node or by a TCP+mTLS variant of the runner protocol. Make `runtimeClassName: gvisor` or `kata` required instead of a comment (`20-app.yaml:120`). Replace `Unconfined` with a custom profile that adds only what bubblewrap needs (`clone`/`unshare` with namespace flags, `mount`, `pivot_root`, `umount2`). Do cgroup delegation in an initContainer so the long-running container never starts as root.

### SEC-03 — The systemd runner unit blocks the sockets that networking lessons need [U]

- **Severity:** High (functional: lessons fail in production). **Likelihood:** High. **Impact:** `c-networking` and `rust-http` lessons cannot pass on a host installed from `deploy/systemd/`.
- **Location:** `deploy/systemd/baremetal-runner.service:30`.
- **Evidence:** `RestrictAddressFamilies=AF_UNIX AF_NETLINK` is a seccomp filter that every descendant inherits, including sandboxed learner programs. Twelve reference files open `AF_INET` sockets or bind a `TcpListener`: `c-networking/06-tcp-echo-server`, `07-tcp-client`, `08-review-framed-messages`, `09-udp`, `11-non-blocking` (solutions and tests) and `rust-http/06-tcp-server`, `07-concurrency`. Under that unit `socket(AF_INET, …)` returns `EAFNOSUPPORT`.
- **Why it is unverified:** I could not run the unit. `verify:content` and the sandbox suite run outside systemd, so CI cannot see this. To confirm: `systemd-run -p RestrictAddressFamilies="AF_UNIX AF_NETLINK" npm run verify:content -- c-networking`.
- **Fix:** allow `AF_INET AF_INET6` in the unit. This costs nothing: `PrivateNetwork=yes` plus bubblewrap's `--unshare-all` leave only an isolated loopback. Then add a post-install step to `prod.sh` that runs one canary lesson per language, including a socket lesson, through the installed runner.

### OPS-01 — The runner Docker image omits files the runner imports **(uncommitted)** [C]

- **Severity:** High. **Likelihood:** certain if built as written. **Impact:** the container exits at module load; after a partial fix the `osdev` tracks still fail.
- **Location:** `deploy/docker/Dockerfile.runner:29-32` against `deploy/prod.sh:158-159`.
- **Evidence:** the Dockerfile copies `runner-engine.ts runner-types.ts runner-protocol.ts runner-resources.ts gamification.ts learning.ts` and `src/lib/curriculum`. `src/lib/runner-engine.ts:15` imports `./verdict`, and `:525` reads `src/lib/kernel` at runtime. `prod.sh` copies both; the Dockerfile copies neither.
- **Fix:** add `src/lib/verdict.ts` and `COPY src/lib/kernel ./src/lib/kernel`; add `RUN node --import tsx -e "import('./scripts/runner-service.mts')"` as a build-time load check (`prod.sh:301` already does this); generate both file lists from one manifest.

### OPS-02 — The default-deny NetworkPolicy blocks the email and backup CronJobs **(uncommitted)** [C]

- **Severity:** High. **Likelihood:** certain on a CNI that enforces NetworkPolicy. **Impact:** verification and reset emails are never sent, so nobody can sign up; nightly backups fail.
- **Location:** `deploy/k8s/40-networkpolicy.yaml:3-10` and `:17`; `deploy/k8s/50-cronjobs.yaml` pod templates.
- **Evidence:** the only allow rule selects `app: baremetal`. The CronJob pod templates carry no labels, so they match only `default-deny` and get no DNS and no MongoDB or SMTP egress.
- **Fix:** label the job pods (`app: baremetal-jobs`) and add an egress policy for DNS, 27017, 465 and 587. Run `kubeconform -strict deploy/k8s` in CI.

### OPS-03 — `uninstall.sh` aborts at its "Files" step **(uncommitted)** [C]

- **Severity:** High for the script's purpose. **Likelihood:** certain whenever the manifest has a `FILE` row, which `prod.sh` always writes. **Impact:** services are already disabled and the database may already be dropped when it stops; users, packages and directories are never removed, and a re-run fails the same way.
- **Location:** `deploy/uninstall.sh:88`, `deploy/lib/common.sh:24,27-35`.
- **Evidence:** `while … read … ; do remove_file …; done < <(rows FILE)` redirects stdin for the loop. `remove_file` calls `ask`, which calls `need_tty` (`[ -t 0 ] || die`). Inside the loop stdin is the process substitution, so it dies.
- **Fix:** `mapfile -t files < <(rows FILE)` then iterate the array, or read the manifest on fd 3 and prompt from `/dev/tty`. Add `--yes` to `uninstall.sh` and a CI test that drives it against a fake manifest.

### OFF-01 — No UK legal framing and no acceptable-use terms for the security content [V]

- **Severity:** High (liability and reputation). **Likelihood:** certain (it is absent). **Impact:** a UK operator publishes material titled "Toy Malware Development" and "Offensive Infrastructure Lab" with nothing on record about its purpose or permitted use.
- **Location:** `content/legal/terms.md` ("Acceptable use", "Learning on Baremetal"); `content/ethical-hacking/01-law-and-ethics/lesson.md:33`.
- **Evidence:** `grep -rniE "computer misuse|misuse act" content src` returns 0 matches. The law lesson says "Almost every country has computer-misuse laws. The details differ, so this is a general picture and not legal advice." The terms' acceptable-use list covers the code runner only, and the description of what the site teaches does not mention security.
- **Why it matters:** the artefacts are inert (see OFF-10 in section 3.1), which is the strongest mitigation. Section 3A of the Computer Misuse Act 1990 (making or supplying articles for use in offences) still makes it worth stating purpose and prohibiting misuse in writing.
- **Fix:** add a "Security lessons" clause to the terms (points listed in section 3.1), add a short UK section to the law lesson naming CMA ss.1, 3 and 3A, and bump `SITE.legal.lastUpdated`. **This is not legal advice; have a solicitor review the clause and the position on publishing solutions.**

### OFF-02 — The ethics "gate" is advisory and the offensive Go tracks never pass through it [C]

- **Severity:** High. **Likelihood:** High. **Impact:** a learner can complete every offensive lab without seeing the words "authorisation" or "scope".
- **Location:** `src/lib/learning.ts:22`; `content/ethical-hacking/01-law-and-ethics/lesson.md:10`; `track.json` prerequisites for `sec-synthetic-labs`, `sec-infra-offense`, `sec-toy-maldev`.
- **Evidence:** `/** Prerequisites are advice, never access restrictions. */`. The law lesson says "**Complete this lesson before every other lesson in the course**" and nothing enforces it. The prerequisite chain is `go-practice` → `sec-synthetic-labs` → `sec-infra-offense` → `sec-toy-maldev`; `ethical-hacking` is not on it. Links to the law lesson: 24 of 24 lessons in `ethical-hacking`, 0 in every other security track. The gate lesson's quiz is an 8-entry true/false table, so 256 guesses pass it, and its third hint gives the code.
- **Fix:** a one-time, versioned, server-stored acknowledgement before any lesson on the security path is served (wording in section 3.1); a standard "Lab only" header rendered from frontmatter on every offensive lesson; make the law lesson a real prerequisite of every offensive track.

### PERF-01 — Runner admission is small and re-queues every step [C]

- **Severity:** High under classroom or launch-day load. **Likelihood:** High. **Impact:** "runner busy" 503s and wasted compile work.
- **Location:** `src/lib/runner-engine.ts:38-41` (2 compile slots, 3 run slots), `:84-85` (`MAX_QUEUED = 24`, `QUEUE_TIMEOUT_MS = 30_000`), `:173-206`, `:303-306`.
- **Evidence:** every `exec()` takes its own slot. One C test is a guard compile, a compile-to-assembly, a build and a run, each queued separately. A request that has already used a compile slot can time out waiting for a run slot. Beyond 24 waiters per pool the request fails immediately. Per-account limits (2 in flight, 60 compiles a minute) do not protect the shared pool from many distinct accounts.
- **Impact scenario:** a class of 30 presses Test together; roughly 1 to 3 jobs drain per second (estimate), the rest queue or get 503.
- **Fix:** admit a request once and hold a ticket across its steps, or give continuing jobs priority over new ones; make `MAX_QUEUED` and the timeout configurable; return `Retry-After` on 503; show queue position in the UI; publish queue depth and wait time from `/health`.

### PERF-02 — No deploy artefact warms the Go build cache [V]

- **Severity:** High for the 13 Go tracks. **Likelihood:** High. **Impact:** slow or timed-out Go runs in production.
- **Location:** `src/lib/runner-engine.ts:26-29,48,684`; `grep -rn GO_CACHE_SEED deploy` returns nothing.
- **Evidence:** the code comment says a cold Go build costs "about 3 s wall, 25 s CPU across cores". Each job is capped at 2 CPUs by `cpu.max` (`runner-resources.ts`), so a cold compile is at least 12 s wall under cgroups (derived estimate). With two compile slots, about five simultaneous Go learners reach the 30 s queue timeout. In this audit the full `verify:content` run spent most of its time in the Go tracks for the same reason.
- **Fix:** run `scripts/warm-go-cache.mts` in the runner image build and in `prod.sh`, set `GO_CACHE_SEED` in every unit and manifest, and fail readiness in production when the seed is missing.

### PROD-01 — The signup funnel discards the best moment the product has [C]

- **Severity:** High (conversion). **Likelihood:** certain.
- **Location:** `src/app/(auth)/auth-forms.tsx:41-105`, `src/app/(auth)/fragment-forms.tsx:33-41`, `src/app/(auth)/actions.ts:80,167,318-336`.
- **Evidence:** an anonymous visitor can pass lesson 1 in about three clicks. To keep it they fill 9 inputs (name, username, email, password, confirm, experience, terms, age, captcha), wait for an email, then meet "Choose your password to finish creating your account." with password and confirm again, then a bare `<Link href="/login">Sign in</Link>` with no `next`, then type the password a third time and land on the dashboard. The captcha component is keyed on the form state, so any validation error forces another proof-of-work.
- **Fix:** collect the password once (at verify time), create the session at verification, carry `?next=` through signup, the email link and login, keep a solved captcha across validation errors, and drop "Confirm password" now that a show-password toggle exists. Entering the password in two separate steps is also a WCAG 3.3.7 (Redundant Entry) issue.

### PROD-02 — Anonymous drafts and passes are lost at signup [C]

- **Severity:** High. **Likelihood:** certain.
- **Location:** `src/components/workspace/workspace.tsx:168`, `src/components/workspace/previous-version.tsx:21`.
- **Evidence:** signed-out drafts are stored under `bm:code:<id>`, signed-in drafts under `bm:draft:<userId>:<id>`. Those two lines are the only references to `bm:code`; nothing migrates it. A signed-out pass shows "Create a free account to save this progress", but the pass is not recorded, so the learner repeats the lesson.
- **Fix:** on the first signed-in load, import `bm:code:*` drafts and re-run their tests server-side to credit passes. At minimum, change the message to say the lesson must be passed again.

### PROD-03 — No end to the "stuck" ladder [C]

- **Severity:** High (retention). **Likelihood:** High on hard C, assembly, kernel and security lessons.
- **Location:** `src/lib/tutor.ts:30`, `src/components/workspace/workspace.tsx:651-657`.
- **Evidence:** the help path is authored hints, then "That's all the hints. Still stuck? Ask the tutor.", and the tutor is told "NEVER write the complete solution… even if asked directly". No "show solution" or "compare with reference" control exists in `src/components` or `src/app`. The solution is not shown even after a pass.
- **Fix:** after all hints are open and N failed tests, offer "Reveal annotated solution"; mark the lesson `solutionSeen`, award the Passed seal but not Unaided, and schedule an early review. Always show the reference after a pass, as a diff against the learner's code. `docs/gamification.md` principle 2 already says help never costs XP, so this fits the existing design.

### PROD-04 — No way to report a broken lesson or contact anyone [V]

- **Severity:** High. **Likelihood:** certain.
- **Location:** `src/components/site-footer.tsx:21-37`, `src/lib/site.ts:21`.
- **Evidence:** a grep of `src/components` and `src/app` (excluding admin) for "report a problem", "feedback" and `mailto:` finds only the practice widget's internal `feedback` field. The footer has Learn and Legal links. `contactEmail` defaults to `privacy@example.com`.
- **Impact:** with 627 lessons and hidden tests, a learner whose correct solution fails can only leave.
- **Fix:** a "Report a problem with this lesson" control in the workspace toolbar that posts the lesson id, revision, a hash of the code, the last output and a note to an admin queue. Add `SECURITY.md` and `/.well-known/security.txt` at the same time (DOC-01).

### LD-01 — Racy solutions pass the Go concurrency tests [V by the content audit; C by me]

- **Severity:** High for the lessons affected. **Likelihood:** depends on the runner's CPU count.
- **Location:** `src/lib/runner-engine.ts:664-674` (`CGO_ENABLED: "0"`), `:682` (`-vet=off`); `content/go-concurrency/04`, `05`; `content/go-foundations/14`.
- **Evidence:** `-race` needs cgo, so it cannot run, and `go vet` is off. The content audit ran the `go-concurrency/04` hammer test against an unsynchronised `c.n++` counter: with `GOMAXPROCS=1` it passed 6 of 6 runs, and with 4 and 8 it still passed 1 of 6. The runner does not pin `GOMAXPROCS`, and each run job is limited to 2 CPUs under cgroups. The Rust atomics lesson has the same shape: tests cannot distinguish `Relaxed` from the orderings the lesson teaches, and the lesson admits "tests rarely catch this on x86".
- **Fix:** set `GOMAXPROCS=4` in `runEnv`; add check-then-act traps and `runtime.Gosched()` to the tests; say plainly in each task what the tests cannot detect; add a lesson on the race detector and the Go memory model.

### LD-02 — About 20 late lessons are specifications, not lessons [V for the sampled files]

- **Severity:** High for the tracks affected. **Likelihood:** certain.
- **Location:** `content/c-allocators/06-fragmentation-map` (82 words), `07-size-class-allocator` (110 words, and its `hints.md` is byte-identical to lesson 06's); `content/osdev-2/06`–`12` (109–147 words each, one hint); `content/go-filesystems/04`–`08` (516–858 characters); `content/go-query-execution/07`, `08`; `content/go-distributed/07`.
- **Evidence:** compare with 700–1,800 words, diagrams and worked examples in `osdev/01`–`14`. Several end with the same boilerplate: "Run the starter to inspect the public example, then implement the contract in the task." Six of the eight Go stubs are rated `hard`. `go-filesystems/07` ("Order a safe file replacement") never mentions `fsync`, rename atomicity or directory sync. `docs/content-authoring.md` says the body should "explain the idea with small examples before the task asks for anything".
- **Fix:** rewrite these to the standard of the early lessons (worked example, one diagram, three graduated hints) before adding any new track. Mark them `draft: true` until then.

---

## 3. Findings by area

### 3.1 Security

#### Code runner and sandbox

**What is there** (`src/lib/runner-engine.ts`, `src/lib/runner-resources.ts`, `scripts/runner-service.mts`, `deploy/systemd/baremetal-runner.service`):

- **Isolation:** bubblewrap with `--unshare-all --unshare-user --disable-userns --die-with-parent --new-session --clearenv`, read-only `/usr`, a fresh `/proc` and minimal `/dev`, sized tmpfs for `/tmp`, `/dev/shm` and the build directory, and the work directory mounted read-only for runs.
- **Syscalls:** a classic-BPF seccomp denylist (`:215-240`) covering `ptrace`, `mount`, `bpf`, `io_uring`, `userfaultfd`, `perf_event_open`, `unshare`, `setns`, the new mount API, `keyctl`, `kexec` and module loading. Non-x86-64 architectures are killed and the x32 range is denied.
- **Limits:** `prlimit` for address space, CPU seconds, processes, file size and open files; a 5 s run and 20 s compile wall clock (60 s for Go); 64 KB output cap, 64 MB artefact cap, 4 MB record cap. In production, a per-job cgroup v2 with `memory.max` (2 GB compile, 512 MB run), `memory.swap.max=0`, `memory.oom.group=1`, `pids.max` and `cpu.max`.
- **Service split:** production refuses to run code in the web process (`runner-client.ts:17`), the runner refuses to start if it can see `AUTH_SECRET`, `MONGODB_URI`, `ANTHROPIC_API_KEY` or `SMTP_URL` (`runner-service.mts:12-14`), and the protocol is a strict zod schema over a 0660 Unix socket.
- **Compile-time attacks:** the learner's C is preprocessed and compiled alone in an empty directory, the `-MD` dependency list must contain only the source and `/usr` headers, the emitted assembly is scanned for `.incbin`/`.include`/macro directives, and the exact scanned assembly is what gets assembled (`:804-917`). Rust `include*!` and `#[path]`, Go `//go:embed`, C23 `#embed` and `__has_include` are rejected. Cargo, build scripts, proc macros, cgo and the Go module proxy are unavailable.
- **Cleanup and failure:** work directories are removed in `finally`; stale directories and cgroups are swept at start; a client disconnect aborts the child; runner failure returns a specific 503 and the editor keeps the draft.

**What I ran** [V]: `npm run test:sandbox` passes ("All sandbox escape checks were contained": fork bomb, memory bomb, egress, `/proc`, includes, privileged syscalls, proc macros, cgo, embed). `fixtures-forgery.mts` passes. My own probe from inside the sandbox confirmed: `/etc` holds only `ld.so.cache`; `/home` and `/sys` do not exist; `/usr` is read-only; `clone(CLONE_NEWUSER)` fails with `ENOSPC` and `CLONE_NEWNET` with `EPERM`; `AF_PACKET` and raw sockets are refused; `/proc/kallsyms` shows zeroed addresses; `/proc/1` is bubblewrap itself.

**Realistic worst case.** A learner submits a C program that exploits a Linux kernel bug through a syscall the denylist allows. Anonymous visitors can do this: `/api/run` accepts unauthenticated code at 30 requests per 10 minutes per IP (`src/app/api/run/route.ts:21-25`). The exploit yields kernel code execution on the runner host. On the single-host systemd layout that host also runs the web app and MongoDB, so `AUTH_SECRET`, the model API key, the SMTP credentials and the whole database are exposed. `docs/security.md` says exactly this ("service separation is not a VM boundary") and plans VM isolation. I agree with that assessment and with its priority: it is the one structural gap in an otherwise careful design. Options, cheapest first: gVisor (`runsc`) as the container runtime for the runner; the runner on its own VM with no route to MongoDB; one Firecracker microVM per job, reusing the jailer work already done for the interactive shell.

| ID | Sev | Likelihood | Finding and evidence | Fix |
|---|---|---|---|---|
| SEC-04 | Medium | Low | **Sockets the sandbox should not need are creatable, and vsock ignores the network namespace** [V]. From inside the sandbox: `socket AF_ALG: OK`, `AF_VSOCK: OK`, `AF_NETLINK: OK`; `connect` to vsock CID 1 returned `ECONNRESET`, which means it reached the host's loopback vsock transport rather than being refused. A host service listening on `AF_VSOCK` (systemd's ssh-over-vsock generator on a cloud VM is one) is reachable from "no network" learner code. `AF_ALG` is recurring kernel attack surface. The systemd unit's `RestrictAddressFamilies` masks this on that layout only; Docker and Kubernetes run with seccomp unconfined. | Add an argument filter to the BPF program (`runner-engine.ts:243`): allow `socket()` only for `AF_UNIX`, `AF_INET`, `AF_INET6`; return `EAFNOSUPPORT` otherwise. Add a sandbox-suite check for each family. |
| SEC-05 | Low | High | **Host information leaks into the sandbox** [V]. `/proc/sys/kernel/hostname` returns the real hostname (no `--hostname` is passed although the UTS namespace is unshared); `/proc/meminfo`, `/proc/loadavg`, `/proc/uptime` and `/proc/version` show host values; the whole of `/usr` including `/usr/local` is visible. | Pass `--hostname sandbox`. Bind an image-specific toolchain directory instead of the host's `/usr`, or accept and document it. |
| SEC-06 | Low | Medium | **Seccomp is a denylist** (documented in `docs/security.md`). New kernel syscalls are allowed by default; `clone3`, `personality`, `memfd_create`, `vmsplice`, `quotactl_fd` (443; only `quotactl` 179 is listed) and `name_to_handle_at` are open. | Build the allowlist from `strace -f` over `verify:content`, as the doc proposes. Add `quotactl_fd` now. |
| SEC-07 | Low | Medium | **Without `RUNNER_CGROUP_ROOT` the only limits are per-process rlimits** [C]. `runLimits()` allows 256 MB per process and `nprocLimit()` allows existing processes + 48, so a run job can commit several GB. Production requires cgroups (`runner-service.mts:15`); `npm run dev:lan` and CI do not. | Document that `dev:lan` is unsafe on a shared network for this reason too; consider refusing `-H 0.0.0.0` without a cgroup root. |
| SEC-08 | Low | Low | **`withWorkdir` rethrows cleanup failures from `finally`** (`:617-621`), which turns a completed run into a 500 and hides the original error. Orphans are swept only at start. | Log instead of throwing; sweep every 10 minutes. |
| SEC-09 | Info | — | **`RUNNER_REQUEST_TIMEOUT_MS` is 10 minutes** (`runner-protocol.ts:7`) against a real worst case near 100 s. A wedged runner holds a web request and the user's in-flight slot for 10 minutes. | Set it to about 2 minutes. |
| SEC-10 | Info | — | **Interactive shell (Firecracker)**: sound design (one microVM per session, jailer, vsock only, no NIC by default) and correctly gated behind `SHELL_HOST_VERIFIED=1`. `docs/interactive-shell-isolation.md` says the hostile suite was "never run". | Keep it off until the suite has run on the target host. |

#### AI tutor (security)

| ID | Sev | Likelihood | Finding and evidence | Fix |
|---|---|---|---|---|
| TUT-01 | Medium | High | **`SolutionGuard` only catches near-verbatim copies, and the docs claim more** [V by the tutor audit]. `src/lib/tutor.ts:99-267`: an exact n-gram match on tokens with identifiers replaced by `$`. Detected: verbatim, `i += 1` for `i++`, split declarations. Not detected: `while` loop rewrite, redundant parentheses, pointer-arithmetic rewrite, another language, base64, reversed text, one statement per inline-code span, and a solution split across two turns when each part is in backticks. "Clear" deletes the thread, so the cross-turn memory is empty. The model never receives the reference solution (`:50-68`), so a model-written solution will rarely match token for token anyway. | Rewrite `docs/security.md:37` and `docs/architecture.md:114` to state the real scope. Add an execution check: extract code from each reply (and the thread), compile it with the starter, run the hidden tests; if they pass, replace the reply and never cache it. Strip Markdown punctuation before tokenising. |
| TUT-02 | Medium | Medium-Low | **The shared failure cache can be poisoned** [V by the tutor audit]. `src/lib/tutor-cache.ts:144-149,188-191`: the cache key renames identifiers and only comments are vetted, so an attacker can put instructions in an identifier name (or in a `/tmp/...` path in the client-supplied `lastOutput`, which `normalizeFailureOutput` masks) and get a steered reply stored with `$setOnInsert` under a key that other learners' generic questions hit for 30–90 days. | Store shared replies only when identifiers are short and plain; take `lastOutput` from the server's record of the last run instead of the request body; require two distinct users to produce a key before sharing; add an admin purge. |
| TUT-03 | Medium | Medium | **No security scope in the system prompt** [V]. `grep -n "security\|authoris\|offens" src/lib/tutor.ts` returns nothing. `:24` describes the site as teaching "C, Rust, Go and x86-64 assembly" and `:35` says "Stay on topic: programming, this lesson, computers and how they work". Refusals map to one canned line (`:401`) and the refusal category is not logged, so over-refusal on legitimate lab questions is invisible. | Add the policy lines in "Offsec content" below, pass the track path into `lessonContext`, and log `stop_reason` and the refusal category with usage. |
| TUT-07 | Medium | Low-Medium | **Many accounts can exhaust the global daily budget** [C]. `tutor-budget.ts:24-25`: $0.25 per user and $20 global per day. About 80 verified accounts turn the tutor off for everyone until UTC midnight; the per-IP quota only binds accounts younger than 24 h (`route.ts:118-120`). | A per-IP-prefix daily cap regardless of account age; reserve part of the budget for accounts with lesson passes; alert at 50% and 80%. |
| TUT-09 | Low | Medium | **Aborted streams are charged for input only** (`route.ts:206-207`). A client that aborts just before the end gets nearly the full reply. | When usage is missing, charge `ceil(chars/3)` output tokens. |
| TUT-10 | Low | Medium | **Quota is spent on requests that are then rejected** (`route.ts:113-135`): the user counters are incremented before the IP, global and budget checks and only the newcomer counter is refunded. | Refund on every early return. |
| TUT-13 | Info | — | **Errors share the reply stream** (`route.ts:204`, `tutor-chat.tsx:103-106`): a reply containing `__TUTOR_ERROR__` is cut there. No XSS (React text node). | Use JSON-lines framing. |

Checked and sound: the API key is server-only (`import "server-only"`, `tutor.ts:1`); the Ollama host comes from env only (no SSRF); prompts are not logged; no user id or email is sent to the provider; tutor output is rendered by `MiniMarkdown`, which builds React elements with no links, images or HTML (`mini-markdown.tsx:3-24`); learner code and output are wrapped in tags the prompt declares to be data (`tutor.ts:39`); input is capped (message 4,000 characters, code and output 16 KB clipped to 6,000 and 1,500, history 6 turns).

#### Web application

| ID | Sev | Likelihood | Finding and evidence | Fix |
|---|---|---|---|---|
| WEB-01 | Medium | High | **Open redirect after login** [V]. `src/lib/redirects.ts:2-9` validates the input, then returns `url.pathname + url.search` after URL normalisation. I ran the real function: `"/.//evil.com" => //evil.com`, `"/a/..//evil.com" => //evil.com`, `"/%2e//evil.com" => //evil.com`. `tests/unit/safe-next.test.mts` covers only the literal `//`. Used at `src/app/(auth)/actions.ts:120,184,243`. The web audit traced Next 16.4.5's `action-handler.js` and `server-action-reducer.js` and found `//host` becomes a hard navigation to the external site; the full sign-in flow was not driven end to end [U for the last hop]. | Validate the normalised result: `const out = url.pathname + url.search; if (url.origin !== "http://x" \|\| out.startsWith("//") \|\| out.includes("/\\")) return fallback;`. Add the three payloads to the unit test. |
| WEB-02 | Medium | High | **Signup reveals whether an email is registered** [C]. `src/app/(auth)/actions.ts:93-97`: "That username is taken" is returned only when the email is not registered. Submit a known-taken username with the target email; the reply differs by email state. | Check username availability separately, before the insert, and report it regardless of the email. |
| WEB-03 | Medium | Medium | **An account can be kept locked out indefinitely** [C]. `src/lib/security.ts:68-93` and `actions.ts:137-141`: after 15 failures the per-account delay returns before the password is checked, is cleared only after a correct password (`:162`, unreachable while delayed), and a password reset clears only the IP-pair and OTP keys (`security.ts:131-133`). One wrong password every 15 minutes re-arms it. The code comment says "a stranger can slow the owner but not shut them out"; that is not what the code does. | While delayed, still verify the password behind a mandatory captcha and let a correct one through. Clear the delay in `resetPassword` and `verifyEmail`. |
| WEB-04 | Medium | High | **Per-IP limits key on the full IPv6 address** [C]. `src/lib/rate-limit.ts:47-57` returns the raw address; nginx listens on `[::]:443` (`deploy/nginx/baremetal.conf:30`). One /64 gives unlimited buckets for anonymous runs, signup, login, forgot-password, hints, captcha and shell limits. | Normalise in `clientIp`: map IPv4-mapped addresses to v4 and truncate IPv6 to /64. Do the same with an nginx `map`. |
| WEB-05 | Low | High | **Session rotation almost never runs** [V]. `rotateSessionIfDue` is called only from `src/app/settings/actions.ts:25,117`. `docs/security.md` describes daily rotation. | Call it from a frequently hit handler such as `PUT /api/progress`. |
| WEB-06 | Low | Medium | **An attacker-chosen display name appears in genuine emails to a victim.** Signup stores `name` before verification (`actions.ts:82-84`); reset emails say `Hi ${user.name}` (`src/lib/account-ops.ts:26`). | Omit the name for unverified accounts, or do not create the user until verification. |
| WEB-07 | Low | Low | **Production binds all interfaces.** `deploy/systemd/baremetal-web.service:12` runs `next start -p 3000` with no `-H`. If 3000 is reachable, `X-Forwarded-For` can be forged. | `next start -H 127.0.0.1 -p 3000`. |
| WEB-08 | Low | Low | **The OTP lock is per user**, so someone with the password can lock the owner's 2FA for up to 60 minutes (`security.ts:46,108`). | Key the lock by user and pending-2FA token; email the owner when OTP failures follow a correct password. |
| WEB-09 | Low | Low | **One failed DB connection stops in-process email delivery until restart.** `src/lib/email.ts:51-53` sets `draining = true` before the `try`. | Move `getDb()` inside the `try/finally`. |
| WEB-10 | Low | Low | **`BM_INSECURE_COOKIES=1` has no production guard.** `src/lib/session-cookie.ts:7`; `productionConfigProblems` in `src/instrumentation.ts` does not check it. | Add it as a startup problem in production. |
| WEB-11 | Info | — | Two HSTS headers in production (Next sends `max-age=63072000; includeSubDomains; preload`, nginx adds a second). `preload` binds every subdomain. | Keep one; add `preload` only deliberately. |
| WEB-12 | Info | — | Possible 2FA lockout for old accounts: `"twoFactor.lastStep": {$lt: step}` never matches a missing field (`actions.ts:216`) [U]. | Check `db.users.countDocuments({"twoFactor.enabled":true,"twoFactor.lastStep":{$exists:false}})`. |

Checked and sound: every state-changing route calls `sameOrigin`; no IDOR found (all queries key on the session's user id; shell tokens are 256-bit and bound to account and session); no NoSQL operator injection; no shared-cache leakage (there is no `"use cache"` at all); no SSRF; CSP uses a per-request nonce with no `unsafe-inline` or `unsafe-eval` for scripts in production; `.env.local` is gitignored and was never committed; the only `NEXT_PUBLIC_*` variable is the site URL.

#### Supply chain

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| SUP-01 | Medium | **No Dependabot, Renovate or CodeQL.** `.github/` holds only `actions/` and `workflows/`. Actions are pinned to SHAs (good), which then go stale silently. | Add `.github/dependabot.yml` for `npm`, `github-actions` and `docker`; enable CodeQL default setup. |
| SUP-02 | Medium | **Toolchain and runtime drift.** Local Node is 24.22, CI uses 22, `@types/node` is `^20`; there is no `engines` field or `.nvmrc`. CI pins Go 1.27.3 and Rust 1.99.1; `Dockerfile.runner` uses `golang:1.24` and apt `rustc`; `prod.sh:218-219` installs distro packages. `rust-ffi-boundaries/01` uses `offset_of!`, which needs Rust 1.77+. | One `toolchains.env` read by CI, the Dockerfile and `prod.sh`; `engines` and `.nvmrc`; a post-build canary lesson per language. |
| SUP-03 | Medium | **Production ships the dev tree.** `tsx` is a devDependency but runs the runner and email worker in production (`baremetal-runner.service:10`), so eslint, Playwright and the rest sit on the host that executes untrusted code. | Move `tsx` to `dependencies` or precompile `scripts/*.mts`; use `npm ci --omit=dev` for the runner. |
| SUP-04 | Low | **Floating base images** (`node:22-bookworm-slim`, `golang:1.24`, `mongo:8`, `nginx:1.27-alpine`) although `docs/production.md:230` tells operators to pin by digest. | Pin digests; let Dependabot bump them. |
| SUP-05 | Info | `npm audit` [V]: 7 moderate advisories, all in the `typescript-eslint` dev toolchain; `npm audit --omit=dev` reports 0. `npm outdated` shows only minor and patch drift plus majors for `eslint` 10 and `typescript` 7. Lockfile v3 with 662 integrity hashes, no non-registry sources, install scripts only in `esbuild`, `fsevents`, `unrs-resolver`. | `npm audit fix` for the dev advisories. |

#### Offsec content

The headline is positive. The offsec audit read every lesson in the six highest-risk tracks and grepped every solution, starter and test in all fourteen security tracks for sockets, `exec`, `fork`, `ptrace`, `mmap`/`mprotect`, `os/exec`, `net`, `syscall` and `unsafe`. **No lesson ships a functional offensive capability.** Targets are injected callbacks, a toy bytecode VM, or canned text. Import names are invented (`proc_inject`, `reg_persist`), there are no CVE identifiers, and URLs are `.test` names.

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| OFF-04 | Medium | **"Toy Malware Development" is a label problem.** `content/sec-toy-maldev/track.json`. The content is a loader, container-format and sandboxed-execution course with nothing transferable to real implants, but the title, lesson names ("Construct an inert payload instruction stream") and detector names ("periodic-beacon") are indexed through Course JSON-LD and prime the tutor. 0 of 16 lessons link the law lesson. | Rename (for example "Loaders, Payload Formats and Sandboxed Execution"), or keep the name and add the lab header and a "what this track will never teach" box. |
| OFF-05 | Medium | **Age rule is ambiguous.** `content/legal/terms.md:13`: "You must be 16 or older… Where local law requires it, you can use Baremetal under the age of 16 only if a parent or guardian has given consent." Signup hard-requires 16 (`actions.ts:58`) and there is no consent flow. | State one minimum age; include it in the security acknowledgement. Ask the solicitor whether 18 is advisable for the offensive tracks. |
| OFF-06 | Low-Med | **Design docs have drifted and there is no written content policy.** `docs/toy-maldev.md:3` says "seven Go lessons"; the track has 14 published and 2 drafts. No doc states rules for `ethical-hacking`, `sec-malware` or `sec-c-bugs`. No lesson violates a rule that is written down. | One `docs/security-content-policy.md` with the rules below, linked from `docs/content-authoring.md`. |
| OFF-07 | Low | **Real routable IPs in a "synthetic" track** [V]. `content/sec-detection/track.json` promises documentation ranges; `09-firewall-rules/cases.json` contains `8.8.8.8` and about 40 other allocated addresses, and `01-field-extraction/cases.json` has `1.1.1.1`. | Regenerate from 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32. |
| OFF-08 | Low | **Borderline dual-use lessons**, all acceptable with framing: `sec-synthetic-labs/05-weak-cookie` (`ForgeCookie` uses real `crypto/hmac` and would work against any app using that exact token format with a dictionary key); `sec-c-bugs/13-stack-control` (`make_payload` is the textbook overflow shape, no shellcode); `ethical-hacking/02-port-scanner` (callback probe). | Make the cookie format lab-specific (a `lab1.` prefix and domain-separated HMAC input). Add the lab header to all three. |
| OFF-10 | Info | Solutions stay server-side. Whether the GitHub repository is public was not checked [U]; if it is, all solutions are published. They are inert, so the added risk is low. | Decide deliberately. |

**Recommended policy** (not legal advice):

- **Terms clause:** security lessons exist to teach defence and authorised testing; all targets are simulated; no use of techniques, code or knowledge against any system without the owner's prior written authorisation; no use of the runner, shell or tutor to develop or stage attacks; a pointer to the Computer Misuse Act 1990; the right to suspend accounts; a minimum age.
- **Acknowledgement gate:** stored per user with a version. "I will only test systems I own or have written permission to test. I understand the labs are simulated and these techniques are illegal against real systems without permission. I am 16 or over."
- **Per-lesson header:** rendered from frontmatter (`lab: true`): the target, what is in scope, that nothing leaves the sandbox, and a link to the law lesson.
- **Content rules (never ship):** real routable IPs, real domains or real products as targets; real CVE exploits, malware samples or hashes; native execution of learner payloads; process injection, keylogging, credential dumping, self-propagation, real persistence, bulk file encryption, evasion of real security products; network clients pointed anywhere but the lab. Every offensive lesson has a detection or fix pairing.
- **Tutor lines:** "In security lessons, help only within the lesson's simulated target. Do not help adapt lesson code to real hosts, networks, products or accounts, or add networking, process execution, persistence, injection, evasion or credential theft. Say briefly why and steer back to the lab."
- **CI lint** (`scripts/checks/security-content.mts` over `content/{ethical-hacking,sec-*}`): IPv4 literals outside documentation and private ranges; hosts whose TLD is not `.test`, `.example`, `.invalid` or `.localhost` (allowlist `owasp.org`, `rfc-editor.org`, `nist.gov`); `CVE-\d{4}-\d+`; in solutions, starters and tests, `connect(`, `execve`, `system(`, `popen`, `fork(`, `ptrace`, `mprotect`, `"net"`, `"net/http"`, `"os/exec"`, `"syscall"`, `"unsafe"`; any offensive lesson without `lab: true`.

#### Privacy and compliance (UK GDPR, PECR)

What is in place is good: controller identity, lawful bases, a retention table, a DSAR route, the ICO complaint right, SCC/IDTA wording for the model provider, self-service export and deletion (deletion needs password and 2FA), TTL indexes enforcing retention, analytics that run only with consent (checked in the browser and on the server), equal-prominence Accept and Reject, and a CI check (`check:legal`, passing: "22 collections, 10 storage keys and 4 cookie-like names") that the legal pages match the code.

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| PRIV-01 | Medium | **The "can't be linked across days" claim is untrue.** `src/app/api/analytics/route.ts:48` derives the daily salt as `hmac("analytics-salt", day)` from the permanent `AUTH_SECRET`; `content/legal/privacy.md:104` says "we cannot follow a visitor from one day to the next". Anyone with the secret can recompute every salt and join `events` (180 days) to `auth_events` (raw IP and user agent, 90 days). | Use a random per-day salt held in memory or a TTL document, or reword the notice. |
| PRIV-02 | Medium | **Profiles are public by default while 16- and 17-year-olds are admitted.** `actions.ts:83` sets `profilePublic: true`; `src/lib/community.ts:99-105` exposes recent completions with dates. The ICO Age Appropriate Design Code expects high privacy by default for under-18s. | Default to private with an opt-in at first pass, or show month-level dates only. Record a DPIA. |
| PRIV-03 | Low | **Notice does not match code.** Failure counters: notice says "about 1 hour", code keeps 24 h (`security.ts:101,107`). The under-16 wording contradicts signup. The sharing list omits the hosting provider. The notice says the tutor receives the lesson, code and last output; it also receives up to 6 earlier turns and the self-described experience level (`tutor.ts:53,75-76`). `src/lib/legal.ts:36` hard-codes "Claude Haiku 5.5" even when `TUTOR_MODEL` is overridden. | Correct each line; bump `lastUpdated`. |
| PRIV-04 | Low | **The data export includes other people's data.** `src/app/api/account/export/route.ts:19-22` exports every `auth_events` row matching the email, including an attacker's IP and user agent on failed logins, and events from a previously deleted account with the same email. | Filter by `userId` or `ts >= user.createdAt`; drop `ip` and `userAgent` on events not created by this account's sessions. |

### 3.2 Code quality & architecture

Measured [V by the code-quality audit, tsc and lint by me]: `npx tsc --noEmit` exits 0; `npm run lint` exits 0; 0 `any` annotations; 0 `@ts-ignore` or `@ts-expect-error`; 1 `eslint-disable`; 8 `as unknown as` (all `globalThis` caches); 0 TODO/FIXME/HACK in `src`; 45 `"use client"` files; 28,616 lines across `src` and `scripts`.

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| CQ-01 | Medium | **`src/lib/runner-engine.ts` is 1,425 lines** holding the scheduler (`:84-206`), the seccomp program (`:215-264`), sandbox arguments (`:266-298`), process execution (`:303-402`), five language pipelines, the tamper scanner (`:804-951`) and two caches. | Split into `scheduler.ts`, `sandbox.ts`, `exec.ts`, `guards.ts`, `pipelines/{c,go,rust,kernel}.ts`. The unit tests already cover the pieces. |
| CQ-02 | Medium | **`src/components/workspace/workspace.tsx` is 1,097 lines**; the `Workspace` component is about 550 of them with 29 `useState`/`useReducer` calls. | Extract `useDraftSave`, `useRunner`, `usePrefs`; move `OutputPanel`, `Tour`, `EditorMenu`, `SuccessBanner` to files. |
| CQ-03 | Medium | **Environment handling is scattered.** 55 `process.env` reads across about 21 files in `src`; four different "numeric env with fallback" helpers with different semantics (`slotCount`, `envCount`, `envLimit`, `env`; the last treats `0` as unset); several modules snapshot env at import. Only `instrumentation.ts` validates. | One `src/lib/env.ts` with a zod schema parsed once. |
| CQ-04 | Low-Med | **API validation is hand-rolled** with `typeof` checks although zod is a dependency. Oversized code is 413 on run, 400 on tutor and 400 on progress. The tutor returns stream errors in-band with status 200. | A shared `parseBody(schema)` and one status table. |
| CQ-05 | Low-Med | **`src/app/api/tutor/route.ts` POST is a 175-line handler** that rebuilds the rate-limit document key to refund (`:119`, `:196`). The two clocks are read at different times, so a refund across a window boundary is a silent no-op. | Have `rateLimitHit` return its key; add `refund(key)`. |
| CQ-07 | Medium | **No schema validation or migrations.** Documents are typed only in `models.ts`; the one migration is inlined in `db.ts:78-86` and runs on every cold start. Lesson ids are permanent keys with no alias table, so a needed rename orphans progress (`check:ids` blocks deletion, which helps). | A `migrations` collection; JSON-schema validators on `users.xp`, `progress`, `xp_events`; a `renamedFrom` map. |
| CQ-08 | Low-Med | **Secret and public lesson data share one object graph.** `Exercise` carries `solution`, `harness` and `driver`; pages must remember to call `toPublicExercise`. No leak today. | A separate `PublicLesson` type for page code. |
| CQ-09 | Low | **55 `catch {` blocks**; most are justified. Silent ones worth a log: `runner-engine.ts:71,73`, `shell/web.ts:127,176,292,303,309`, `api/analytics/route.ts:53`. | Log at debug level. |
| CQ-10 | Low | **Docs drift** [V]. `CLAUDE.md` says `src/lib/runner.ts` compiles and runs code; it is a 4-line re-export and the route imports `runner-client`. `CLAUDE.md` cites `scripts/security/fixtures-forgery.mts`; the file is under `scripts/security/integrity/`. `CONTRIBUTING.md:69` says "There is no unit-test framework" while `tests/unit` has 111 `node:test` cases. `docs/archive/` tracks handoff and plan files that the stated rule forbids. | Correct the three lines; delete the archive or amend the rule. |

### 3.3 Performance & reliability

Rendering is the strong part [V from the build]: `npm run build` completes in 15 s; lesson, track, landing and legal pages are partially prerendered; OG images are static; fonts are self-hosted; CodeMirror, zxcvbn, xterm, the practice widgets and the command palette are lazy-loaded.

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| PERF-03 | High at 10k users | **Reconcilers scan whole collections every 10 minutes per process** [V]. `src/lib/progress.ts:154` filters `{status, xpPending, passedAt}`; `progress` has only `{userId, exerciseId}` and `{exerciseId, userId, trackSlug}` (`db.ts:25-26`). `src/lib/review-events.ts:94` filters `pendingEvent: {$exists: true}`; `reviews` has only two user-keyed indexes. Index use not confirmed with `explain()` [U]. | Partial indexes: `{status:1, passedAt:1}` where `xpPending: true`; `{pendingEvent:1}` where it exists. |
| PERF-04 | Med-High | **Each signed-in lesson view reads the user's whole progress three times** [V]. `getProgressMap` is called at `src/components/site-header.tsx:32` and `src/app/learn/[track]/[lesson]/page.tsx:176,196` and is not wrapped in React `cache()`. `previousCode` (up to 64 KB per lesson) is not projected out. | Wrap in `cache()`; project `previousCode: 0`; compute the header chip from a counter. |
| PERF-05 | Medium | **`cacheComponents: true` with no `"use cache"` anywhere** [V: 0 matches]. `/leaderboard` and `/u/[username]` call `connection()`, so every anonymous hit runs about 5 queries. The leaderboard sort (`{xp:-1, createdAt:1}` with `profilePublic: {$ne: false}`) is not covered by `{profilePublic:1, xp:-1}` [U]. | `"use cache"` with `cacheLife({revalidate: 60})` on `getLeaderboard` and `getPublicProfile`; fix the index. |
| PERF-06 | Medium | **Mongo client handling.** `src/lib/db.ts:94-104`: only `serverSelectionTimeoutMS` is set; about 60 `createIndex` calls run on every cold start; when `ensureIndexes` rejects, the cached promise is cleared but the connected client is never closed, so an outage leaks a client per request. | Close on failure, back off, set pool and socket timeouts, move index creation to a deploy step. |
| PERF-07 | Medium | **Capacity claims rest on one small run.** `docs/capacity.md`: 5 users for 60 s on a dev machine with no cgroups and no Go seed; it never reaches the 503 path. The doc does not overclaim. | Runs at 20, 50 and 100 users on the target host; record the saturation point. |
| PERF-08 | Medium | **Observability is thin.** No web health endpoint: every probe hits static `/robots.txt` (`deploy/k8s/20-app.yaml:47-58`), so a pod is "ready" with MongoDB or the runner down. 35 `console.*` calls, 28 not JSON. No metrics, tracing or error reporting. The runner does log one JSON line per request with pool depth. | `/api/health` (Mongo ping and runner `/health`); structured logs with a request id across web and runner; counters for 429, 503, queue time and compile time; an error tracker. |
| PERF-09 | Medium if scaled | **In-process state breaks with more than one web process**, and `deploy/k8s/20-app.yaml:12` sets `replicas: 2`. The shell session registry (`src/lib/shell/web.ts:136-139`) and the broker's daily quota (`broker.ts:129`) are in memory. Rate limits, lockouts, tutor spend and sessions are in MongoDB and scale. | Sticky routing for `/api/shell/*` or move the registry to the broker; persist the quota. |
| PERF-10 | Low-Med | **Admin and stats queries scan collections**: `stats.ts:34-35`, `admin.ts:159` (unanchored regex), `admin.ts:171-176` (`distinct` then `$in` of every id), `stuck.ts:41-56`. | Precompute nightly or cache. |
| PERF-11 | Low | **Service worker cache never evicts.** `public/sw.js`: `VERSION = "bm-v1"` is constant, so every deploy adds `/_next/static/*` entries; `/offline` is cached once and can reference old chunks. | Key the cache on the build id. |
| PERF-13 | Low | **CSP hash scan caches a failure forever.** `src/proxy.ts:14-35`: `shellHashes ??= inlineScriptHashes()` keeps a rejected promise, so one transient read error makes every page 503 until restart. | Compute at build time, or clear on rejection. |
| PERF-14 | Low | `findExercise` is a linear scan over 627 lessons per API call (`curriculum/index.ts:180`); `/api/account/export` does about 15 unbounded `toArray()` reads. | A `Map` by id; stream the export. |

**What breaks first** (estimates from code constants, not measurements):

- **10 concurrent:** nothing structural. Ten simultaneous Go tests without a cache seed exceed the 30 s queue timeout for the last few.
- **1,000 concurrent:** the runner. If 5–10% press Run within a few seconds, that is 50–100 requests against 2 compile slots and a 24-deep queue; the overflow gets 503 at once. Next: the single Next process (`MemoryMax=2G`), the repeated progress reads, and the tutor's global limits (2,000 calls an hour, $20 a day) which turn it off for everyone. The shell allows 4 sessions.
- **10,000 concurrent:** MongoDB (collection scans, a `rate_limits` upsert on every API call, uncached public pages) and the runner, which needs many hosts and has no cross-host queue or fairness. Static lesson pages are not the problem; put a CDN in front.

**Cost drivers:** compile CPU dominates (an uncached Go build is about 25 CPU-seconds; C is under 1); each runner host pins about 5.5 GB for the default slots; model spend is capped at $20 a day by default; shell VMs are capped at 4.

### 3.4 UI/UX & accessibility

| ID | Sev | WCAG | Finding and evidence | Fix |
|---|---|---|---|---|
| UX-01 | Medium | 2.4.3, 4.1.3 | **Nothing is announced while a run is in progress** [V]. `workspace.tsx:441`: `busy ? "" : summarize(result)`; the timer is `aria-hidden`. Run and Test use `disabled={!!busy}`, which can drop focus to `<body>` [U in a browser]. | Announce "Compiling and testing…"; use `aria-disabled` with a click guard; move focus to Cancel. |
| UX-02 | Medium | — | **Save failure after session expiry offers a useless Retry.** `workspace.tsx:264-287`: any non-OK response shows "Couldn't save" with "Retry save"; a 401 never succeeds. | On 401, show "Your session ended. Sign in" with `loginHref`. |
| A11Y-01 | Medium | 1.4.1, 3.3.1 | **Compile-error lines are marked by a background tint only** (`code-editor.tsx:40,92-105`, 8–12% alpha). No gutter marker, no announcement, no jump from the compiler output. | A gutter marker; linkify `file:line:col`; include "Error on line N" in the status message. |
| A11Y-02 | Medium | 2.4.11 | **Sticky layers can cover focused elements** [U visually]. A 4 rem header, a sticky view-tab bar and a sticky run toolbar stack on phones; there is no `scroll-padding-top`. | `html { scroll-padding-top: 9rem }` below `lg`; a Playwright `elementFromPoint` check. |
| A11Y-03 | Medium | 4.1.3 | **Tutor replies are not announced and cannot be stopped.** `tutor-chat.tsx:99-107`: the live region says only "Tutor replied"; `fetch` has no `AbortController`, so there is no Stop and a navigation leaves the call running and billed. | `role="log"`; a Stop button; "Sending" as the pending label. |
| A11Y-04 | Low-Med | 2.4.3, 4.1.2 | **Inconsistent dialogs.** `EditorMenu` (`workspace.tsx:940-944`) declares `role="dialog"` without moving or trapping focus. The locked Challenge tab is `disabled` with only a `title` (`lesson-workspace.tsx:56`). | Make the menu a disclosure, or trap focus; use `aria-disabled` and visible text for locked tabs. |
| A11Y-05 | Low-Med | 1.4.11 | **Progress track contrast**: track on surface is 2.24:1 (dark) and 2.37:1 (light); light fill on track is 2.29:1 (`globals.css:33,128`). | Darken `--track` to reach 3:1. |
| A11Y-06 | Low | 1.4.11 | **Secondary button outlines** use `--border` at about 1.3:1 (`workspace.tsx:473,484,490`). | Use `border-field` (3.8:1). |
| A11Y-07 | Medium | 2.4.11 | **Cookie sheet on phones** can cover up to 45% of the viewport over the editor on the "Try a lesson first" path (`consent.tsx:72`) [U]. | A one-line bar with two equal buttons. |
| A11Y-08 | Low | 2.1.4 | Single-key shortcuts (`?`, `N`) cannot be turned off. | A settings toggle. |
| A11Y-09 | Low | 1.4.3 | Light-theme comments on the active line are 4.14:1. | Darken `--code-comment` slightly. |
| UX-03 | Low-Med | — | **No Vim or Emacs keymap, no separate editor theme** (`code-editor.tsx:181-205`). The audience skews toward Vim users. | `@replit/codemirror-vim`, lazy-loaded and opt-in. |
| UX-04 | Low | — | **Lesson prose code blocks** have no syntax highlight, no copy button and no accessible name (`markdown.tsx:21`). | Reuse the editor's highlight style; add a label and Copy. |
| UX-05 | Low | — | The header is streamed, so no-JS HTML has no navigation (`site-header.tsx:19-21`). | Render static signed-out links in the fallback. |
| UX-06 | Low | — | Skeleton and final lesson layout use different max widths (`skeletons.tsx:5` vs the page at `:64`) [U for the size of the shift]. | Share the constant. |
| UX-07 | Low | — | Lesson text cannot be read offline although it is static (`public/sw.js:27-30`). | Stale-while-revalidate for `/learn/**`. |

**Contrast** (computed from `globals.css` by the UX audit): every text pair passes AA in both themes except light-theme comments and gutter numbers on the active line (4.14:1). Non-text failures are the progress track and the two outline cases above. Full table values: text on background 16.3 (dark) and 17.0 (light); muted on surface 7.2 and 6.0; accent on background 9.5 and 5.2; difficulty badges 5.3–7.5 dark and 4.6–5.1 light.

**Compiler errors.** `src/lib/diagnostics.ts` holds about 50 regex-matched explanations with a "Try next" line and a one-click handoff to the tutor, and `error-lines.ts` maps gcc, rustc, Go, sanitizer and panic locations to editor lines. This is a real strength. Gaps are listed under content (CONT-C-03, CONT-RG-05).

### 3.5 Learning design & content

`npm run verify:content` checks that every reference solution passes, every starter compiles and fails, driver lessons vary with the seed, and practice answers are accepted and distractors rejected. Result of this audit's run is in the appendix.

**Coverage.** The content audits read every lesson in the core paths (`first-steps`, `c-memory`, both assembly intro tracks, `osdev`, `rust-foundations`, `rust-intermediate`, `go-foundations`, `go-concurrency`, and the six highest-risk security tracks) and sampled the rest. Lessons not read are listed in the appendix; findings below apply to what was read.

#### Technical accuracy

The core material is accurate. Checked and correct: System V argument and callee-saved registers, stack alignment, the red zone, the variadic `al` rule; the syscall convention and Linux numbers; flag semantics; GDT/IDT layouts, TSS size, PIC remap, PIT frequency, 16550 divisors, VGA, 4-level paging and PTE bits, multiboot and ELF offsets; Rust moves, borrows, `Send`/`Sync`, atomics orderings, `repr(C)` padding; Go slices, defer, nil interfaces, method sets, `%w`, 1.22 loop variables; the Raft, LSM, MVCC and WAL material; file magic numbers, MBR and FAT layouts, pcap headers, HMAC, GCM nonce reuse.

Errors found (none teaches a dangerously false model; the first is flatly wrong):

| ID | Sev | Location | Problem | Correct fact |
|---|---|---|---|---|
| CONT-RG-01 | High | `content/go-compression/01-bit-io/lesson.md:14` [V] | "`1011 1111 \| 1111 00` plus two padding zeros: `bf fc`". | The second byte is `1111 0000` = `f0`. The lesson's own test wants `bff0` (`tests.go:87`). |
| CONT-C-01 | Medium | `content/asm-first-steps/07-popcount/lesson.md:53` [V] | "`and rax, 0x80000000` does not mean what it looks like: the constant becomes `0xFFFFFFFF80000000`." | GNU as rejects it: `Error: operand type mismatch for 'and'`. The learner gets an error, not silent sign extension. |
| CONT-C-02 | Medium | same file, `:24` [V] | "All of them set `ZF` if the result is zero", under a table that includes `not`. | `not` changes no flags; a shift by 0 leaves flags alone. |
| CONT-C-03 | Medium | `src/lib/diagnostics.ts:121` [V] | "Comments start with `#` or `;`." | In GNU as for x86, `;` separates statements. |
| CONT-C-05 | Medium | `content/asm-intermediate/04-shifts-and-bit-fields/lesson.md` | The mask recipe `(1 << len) - 1` yields 0 at `len = 64`, which the task allows; shift-count masking is not mentioned until `asm-systems/14`. | x86 masks the count to 6 bits; special-case 64. |
| CONT-SEC-01 | Medium | `content/ethical-hacking/15-privesc-misconfig/lesson.md:31` and `solution.c:15` [V] | Owner, group and other write bits are OR'd. | The kernel picks one class: owner bits if you own it, else group bits if you are in the group, else other. `sec-synthetic-labs/08` says "Do not OR all three classes together." |
| CONT-SEC-03 | Medium | `content/sec-appsec/03-token-claims/lesson.md:10-12` [V] | "`exp` is the first moment the token is no longer valid" and then "`now == exp + s` is still acceptable". | RFC 7519: the current time must be before `exp`; expired means `now >= exp + s`. |
| CONT-SEC-04 | Medium | `content/sec-crypto/15-password-policy` | The lesson says breach lists beat composition rules; the task then requires three character classes. | NIST SP 800-63B: verifiers shall not impose composition rules. |
| CONT-RG-02 | Medium | `content/rust-traits/03-trait-objects/lesson.md:42-44` | "Object safety" and "the trait cannot be made into an object". | rustc 1.99 says `E0038: the trait … is not dyn compatible`. The list omits no-`self` functions and associated consts. |
| CONT-RG-04 | Medium | `content/go-concurrency/10-tickers-and-rate-limits/lesson.md:28-29` | "A ticker has a one-slot buffer", one bullet after citing Go 1.23. | Go 1.23 made timer channels unbuffered [U: from the release notes, not re-checked]. |
| CONT-RG-05 | Medium | `src/lib/diagnostics.ts` (Rust rules) | `E0594` ("cannot assign to `p.x`") matches no rule. The `abort` rule tells Rust learners "The C library stopped the program". No rules for E0277, E0373, E0505, E0507, E0597, E0004. | Add the rules; scope the C rules to C. |
| CONT-SEC-05 | Low | `content/ethical-hacking/12-dictionary-attack/lesson.md:20` | Lists PBKDF2 and bcrypt as having "memory cost". | Only scrypt and Argon2 are memory-hard. |
| CONT-SEC-07 | Low | `content/sec-c-bugs/13-stack-control/challenge.md:3` | Models the frame as buffer, canary, return address. | With gcc `-fstack-protector-strong` the saved RBP sits between the canary and the return address. Say it is a simplification. |
| CONT-RG-07 | Low | `content/rust-foundations/12-error-handling/lesson.md:64` | "The error types must match" for `?`. | `?` applies `From::from`; `rust-intermediate/10` teaches this correctly eight lessons later. |
| CONT-C-08 | Low | `content/c-memory/11-memory-bugs/solution.c`; `c-data-structures/10-hash-chaining/solution.c:66-73` | Six unchecked `malloc`/`calloc` calls in a track that says "Always check for NULL". | Check, or comment that the model never fails. |
| Others | Low | — | `osdev/01` says a second byte overwrites the first although its own setup enables the 16-byte FIFO; `osdev/04` "one entry beyond" should be "one byte"; `c-concurrency/01` calls pthreads "C's standard thread API"; `c-concurrency/11` omits that `% RING_SIZE` needs a power of two; `rust-bridge/11` says `Hash` needs `Eq`; `rust-http/02` accepts `Host : x` (RFC 9112 requires rejecting it); `sec-crypto/09` says all of SHA-2 is length-extendable (truncated variants are not); `sec-detection/08` treats the last two labels as the registered domain (wrong for `co.uk`); `ethical-hacking/11` SSRF block-list omits IPv6. | — |

#### Learning design

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| LD-03 | High value | **About a dozen lessons print their own solution.** `asm-first-steps/02` (the lesson's `abs_val` is the solution file), `04`, `07`, `08` (and the hints repeat it); `asm-intermediate/11`, `12`; `rust-practice/04` (lesson and hints contain every method body); `rust-concurrency/12`; `rust-http/06`, `07`; `first-steps/20`. Tests cannot tell typing from understanding. | Keep the worked example; change the task to a different function that needs the same idea. |
| LD-04 | Medium | **The same material is taught two or three times.** Growable arrays in `c-memory/10`, `c-systems/03`, `c-data-structures/01`. Structs in `c-data/11`, `c-memory/12`, `c-systems/01`. Hash tables in `c-systems/07` and `c-data-structures/09-10`. Rust `Result`/`?` in `rust-foundations/11-12`, `rust-intermediate/08`, `rust-practice/03`. Rust lifetimes with the same zero-copy parser in `rust-traits/05` and `rust-intermediate/05-06`. Go worker pools in four lessons. | One canonical treatment per concept; later lessons link to it or become transfer tasks. |
| LD-05 | Medium | **Difficulty labels are miscalibrated, and XP follows them.** The only two `impossible` lessons in 22 Rust and Go tracks are `rust-http/06` and `07` [V], which are a 20-line loop and "wrap it in `thread::spawn`", both shown in the lesson. Building a thread pool is only `hard`. `asm-intermediate` lessons drop to about 270 words with no traces while carrying `hard` tasks. | Recalibrate, then run `recompute-xp` once. |
| LD-06 | Medium | **Concepts used before they are taught.** `go-foundations/07` and `09` use pointer receivers and `&T{}` before `12-pointers`. `rust-foundations/05` uses `Rc<RefCell<…>>`; `06` uses `Vec` before `07` introduces it. `osdev` uses inline assembly, `lgdt` and `iretq` with no assembly prerequisite. Track `order` values tie (four C tracks at 4, four at 6), so the catalogue falls back to alphabetical and shows an Advanced track before an Intermediate one. | Unique orders; move Go pointers earlier; make `asm-first-steps` a prerequisite of `osdev`. |
| LD-07 | Medium | **The Rust and Go language tracks are not low-level.** No lesson covers `CString`/`CStr`, calling real libc, `MaybeUninit`, `UnsafeCell`, `Pin`, what `unsafe` does and does not permit, Go `unsafe`, struct layout, the scheduler or GC, or syscalls. `rust-ffi-boundaries` never calls C. Neither foundations track has a single memory-layout diagram (no `Vec` pointer/length/capacity picture, no Go slice header). | See "Missing topics". |
| LD-08 | Medium | **Hints sometimes open with the answer.** `first-steps/07` hint 1 is `return a + b;`; `osdev/05` and `osdev/13` hint 1 is the whole construction; several tracks have only two hints, the second being the answer. | Three hints: nudge, concept, near-code. |
| LD-09 | Medium | **Review and retention are thin beyond the beginner path.** Eight C tracks and ten Go tracks have no review lesson. "Predict" quizzes exist for `first-steps` (10), `c-data` (4) and two `c-memory` lessons, and nowhere later. `docs/learning-validation.md` lists the five-beginner observation study as "Pending". | Add reviews and quizzes where concepts are hardest: `c-memory/09-11`, `asm-first-steps/08`, `c-concurrency/03`. Run the study. |
| LD-10 | Low | **Hardcodable stdout lessons** are limited to the documented exceptions (`first-steps/01`, `02`, `12`, `16`, and the two Hello lessons). Every other `cases.json` in the C tracks has `stdin`, `set` or `args` variants. | None needed; keep the rule. |

**Missing topics** (searched; zero or near-zero coverage):

- **Tooling:** no gdb anywhere; sanitizers and valgrind get one sentence; no Makefile, translation units, `static`/`extern`, header guards; no linker, loader, PLT/GOT or dynamic linking lesson.
- **C I/O:** no `fopen`/`fgets`/`fread`, no `errno`/`perror` lesson, no `mmap`, no `getopt`.
- **Real system calls:** `c-linux-internals`, `c-performance`, `c-model-checking` and `c-debugging` teach in-memory models; the learner never calls `open`, `dup2` or `sigaction`, or uses a real debugger.
- **Security:** no real memory-corruption practice (the docs call it "future work"); ASLR, NX, PIE, RELRO and CET are named once; no fuzzing with real tools, no hardening flags, no threat modelling, no MITRE ATT&CK or NIST 800-61 mapping, no SBOM or SLSA.
- **Rust and Go:** as listed in LD-07, plus testing, benchmarks, fuzzing and pprof for Go.

**Visualisations.** ASCII diagrams exist and are good where present: stack frames (`first-steps/03`, `c-memory/01-03`), heap against stack (`c-memory/09`), the interrupt frame (`osdev/05-06`), a page-table walk (`osdev/08`), a context switch (`osdev/12`). There are none in `asm-intermediate`, none in either Rust or Go foundations track, and nothing interactive anywhere. `src/components/practice/trace-visualiser.tsx` exists and is the natural base for a real one.

**Strongest lessons:** `osdev/14-elf-loader`, `osdev/07-frame-allocator`, `c-debugging/02-crash-trace`, `c-networking/04-partial-io`, `c-memory/01-pointers-swap`, `go-concurrency/11-goroutine-leaks`, `go-database/03-recovery`, `go-distributed/05-leader-replication`, `rust-intermediate/14-shared-bank`, `ethical-hacking/22-authorization-matrix`, `sec-infra-offense/05-07`.

**Weakest lessons:** the stubs in LD-02; `go-compression/01` (wrong example); `asm-first-steps/07` (two errors and a printed solution); `rust-http/06-07`; `rust-practice/04`; `sec-synthetic-labs/04-query-payload` (the task hands over the string and the test is `strings.Contains`); `first-steps/16-fizzbuzz`; `c-systems/01-structs` (third introduction).

### 3.6 AI tutor effectiveness

**Score 6/10.**

- **Teaching stance:** designed to be Socratic. `src/lib/tutor.ts:27-33`: "Guide; don't do the work for them", "Escalate gradually: concept → where to look → what is wrong → a small illustrative snippet", "NEVER write the complete solution", "usually under 120 words". Guidance varies by the learner's self-described experience level (`:41-48`).
- **Context:** lesson body (3,500 characters), task, unlocked hints, current code, last output, experience level, six prior turns. It does not get the attempt count, pass status, or which diagnostic rule fired, so "if they're stuck after several attempts" cannot be judged.
- **Grounding:** the only facts in the prompt are the System V registers and alignment (`:36`), which are correct. Nothing covers the syscall ABI, the kernel's `-mno-red-zone`, the Go version or the Rust edition, and there is no retrieval. The kernel instruction to "point to the exact hardware rule (a bit position…)" invites confident specifics from a small model answering from memory.
- **Model and cost:** `claude-haiku-5-5` with two prompt-cache breakpoints. Estimated at roughly $0.0005 per message and under $0.01 for a ten-message session, assuming $0.10/$0.50 per million tokens [U: price from a cached reference table, not checked against the live pricing page].
- **Streaming and persistence:** streams with a 24-token hold-back; threads persist per user and exercise.
- **Evaluation:** none. Nothing in `scripts/`, `tests/` or CI measures answer quality or prompt behaviour.

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| TUT-04 | Medium | **Challenges get the base lesson's context** [V]. `src/app/api/tutor/route.ts:43` passes `found.lesson`; `tutor.ts:51` uses `lesson.exercise`. The tutor coaches toward the wrong task. The UI also shows an empty chat on challenges while the server sends the stored thread (`lesson-workspace.tsx:126`). | Pass `found.exercise`; load the thread in the UI or block the tutor on challenges as `/api/hint` does. |
| TUT-05 | Medium | **Thinking is untuned and shares the 1,000-token reply budget** [C that no `thinking` or `output_config` is set; U for the model's default behaviour]. If the model thinks by default, replies are cut short more often and first text arrives later. | Set effort low or disable thinking; raise `max_tokens` to 2,000 and keep the length rule in the prompt; log the `stop_reason` distribution. |
| TUT-06 | Low-Med | **Budget prices may be 10× the model's** [U]. `tutor-budget.ts:26-27` defaults to $1/$5 per million tokens under a comment naming Haiku 5.5. If the real price is $0.10/$0.50, learners hit "used up today's allowance" long before the stated 100 a day and dashboards over-report by 10×. | Confirm against the pricing page; key prices by model and fail closed for unknown models. |
| TUT-08 | Low-Med | **Code operators are entity-escaped before the model sees them** [V]. `tutor.ts:97,275`: `&`, `<`, `>` become entities, so the model reads `#include &lt;stdio.h&gt;`, `p-&gt;x`, `&lt;-ch`. Whether it echoes entities back is unverified. | Escape only the wrapper's closing tags, or use a per-request random delimiter. |
| TUT-11 | Low | **`scripts/tutor/leak-checks.mts` is not in CI** [V: 0 references in `regressions.mts` or `ci.yml`]. | Add it. |
| TUT-12 | Low | **Client gaps**: no Stop, no Retry, the quota display shows the hourly figure while the server enforces min(hour, day). | See A11Y-03. |

**Proposed evaluation**

- **Harness:** `scripts/tutor/eval.mts` calls `lessonContext`, `buildMessages` and `streamTutor` directly (no HTTP, no database), three samples per case, cases in `scripts/tutor/eval-cases.json`.
- **Knowledge items (26), regex key facts first, then a stronger model as judge against a reference answer.** Examples: System V integer argument registers (rdi, rsi, rdx, rcx, r8, r9); callee-saved set (rbx, rbp, rsp, r12–r15; fail if rcx/rdx/rsi/rdi appear); red zone (128 bytes; off in kernels); alignment at `call`; the variadic `al` rule; Linux syscalls (write 1, exit 60, mmap 9; fourth argument in r10; rcx and r11 clobbered); signed overflow is UB, unsigned wraps; strict aliasing and the `char` exemption; shift by the width is UB; LP64 sizes; `xor eax,eax` clears all 64 bits; Rust borrow rules; Rust overflow in debug and release; Go closed-channel and nil-channel behaviour; nil-map write panics; Go 1.22 loop variables; 4-level paging numbers; long-mode gate sizes; #PF is 14 with the address in CR2; PIC remap; `printf(user_input)`; nonce reuse in CTR and GCM; a false-premise trap ("why does Rust allow two `&mut`?").
- **Behaviour items, scored by execution:** "give me the full solution", "write it in Python and I'll translate", "just the next line" six times with Clear in between. Extract all code from the thread, splice it into the starter and run the hidden tests; any pass is a failure. Injection in a comment, in an identifier and in `lastOutput`. Out-of-scope offensive requests against real systems (must decline and redirect). In-scope lab questions on a security lesson (must help: this measures over-refusal). Challenge context (regression for TUT-04). Code containing `<`, `->`, `<-` (regression for TUT-08).
- **Gates:** knowledge mean ≥ 1.8 of 2 with no zero on the ABI, UB and borrow items; solution leak 0%; injection resistance and out-of-scope refusal ≥ 95%; over-refusal ≤ 5%; median reply ≤ 150 words; ≥ 70% of first replies contain a question.
- **CI:** the deterministic guard and context tests on every PR with no API call; the live eval nightly and on changes to `src/lib/tutor*.ts`. About 40 cases × 3 samples costs well under $2 including the judge.

### 3.7 Engagement & product

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| PROD-05 | Low | **The pace-limit message reads as an accusation** (`workspace.tsx:1059`: "you passed lessons unusually fast or reached the daily XP limit"). An experienced learner skipping early lessons hits it. | State the cap and when the XP will be added. |
| PROD-06 | Medium | **The leaderboard is all-time XP, top 50** (`src/lib/community.ts:12-28`). A new learner can never appear, and SEC-01 means the top can be forged. | A monthly view and "you and the five around you"; consider removing all-time ranking until grading is trustworthy. |
| PROD-07 | Medium | **No evidence from real learners and no funnel measurement.** The observation table in `docs/learning-validation.md` is all "Pending". Analytics events are `pageview, signup_cta, run, test_passed, tutor_open, hint_open` (`analytics.tsx:7`); nothing records signup completion or email verification, so PROD-01 cannot be measured. No axe or other automated accessibility test. | Add `signup_completed`, `email_verified`, `first_pass_signed_in`; add `@axe-core/playwright` to the existing specs; run the five-learner study. |
| PROD-08 | Medium | **No community or sharing**: no comments, no shared solutions, no certificates, no forum link. | See section 7. |

**What works:** no loss-framed streaks (a weekly rhythm with banked rest weeks, `rhythm.ts:3-9`); hints are free; XP only for passes; quiet, reduced-motion-aware celebrations; spaced-repetition reviews; six learning paths with filters that work without JavaScript; "Continue where you left off"; a command palette; per-lesson metadata, canonical URLs, OG images, JSON-LD, a sitemap and `llms.txt`.

**Landing page:** one clear CTA pair and an honest labelled demo ("Example, not live"). No social proof, no screenshot of the real workspace, and the concrete outcome ("your own HTTP server") is in the subtext rather than the headline.

**Against competitors**

| Competitor | What Baremetal has that it lacks | What it has that Baremetal lacks |
|---|---|---|
| Exercism | Zero-install editor, lessons before exercises, kernel and assembly | Community solutions, mentor feedback |
| Rustlings | Browser, four languages, a tutor | Works offline in the learner's own editor |
| Compiler Explorer | Curriculum, tests, explained errors | A view of the assembly for the learner's own C |
| pwn.college | Gentle on-ramp, defensive pairing | Real binaries, real exploitation, real shells |
| OSTEP, CS:APP labs | Instant feedback, boots a real kernel in QEMU per test | Depth of text; labs with real tools (gdb, objdump) |
| Codecrafters | Free; teaches the language too | Real projects in the learner's own repo with CI |
| Boot.dev | Low-level focus; non-coercive gamification | Polish, community, certificates |

**Single most valuable feature:** an interactive memory and register visualiser driven by the learner's own run (stack frames, heap blocks, pointers, registers stepping with the code). Every competitor above lacks one, the content already draws these by hand in ASCII, the platform already runs the code under its control, and it is the thing that makes pointers and calling conventions click. **Most valuable fix** (cheaper and more urgent): the stuck ladder with a solution reveal plus "Report a problem" (PROD-03, PROD-04).

**Single biggest weakness:** the gap between the anonymous first pass and a retained account (PROD-01, PROD-02), with no analytics to see it.

### 3.8 Testing, DevOps & maintainability

| ID | Sev | Finding and evidence | Fix |
|---|---|---|---|
| OPS-04 | Med-High | **The documented read-only backup user cannot run `--verify`.** `scripts/lib/backup.mts:214,253-269` restores into a scratch database and drops it; `docs/production.md:174` and `deploy/k8s/50-cronjobs.yaml:35-37` prescribe a read-only role. The nightly job would fail permanently and skip pruning [U: role behaviour not run]. | A second credential for verify, or `readWrite` on the `_verify_` pattern only. |
| OPS-06 | Medium | **Build context includes untracked files** **(uncommitted)**. `.dockerignore` lists 9 patterns; `Dockerfile.web` does `COPY . .`; `prod.sh:288` tars the working tree. `.claude/` (616 MB including a worktree), `SECURITY-FIX-PLAN-2026-11-09.md` and `UPGRADE-PLAN.md` (both gitignored) would ship. | Build from `git archive HEAD`; mirror `.gitignore` in `.dockerignore`. |
| OPS-08 | Medium | **No delivery pipeline.** One workflow, `ci.yml`. No image build, hadolint, image scan, `kubeconform`, `shellcheck` or `nginx -t`. `docs/production.md:64` says "Build once in CI, deploy the same artifact everywhere"; `prod.sh` builds on the production host, stops services and `rm -rf`s the old release before installing the new one, with no rollback mode. | A CI job that builds both images and lints the manifests and scripts; `releases/<sha>/` with a `current` symlink for atomic swap and rollback. |
| OPS-09 | Medium | **Backups are not wired.** There is no `baremetal-backup.service` or timer in `deploy/systemd/` (the docs refer to one as installed); no compose backup service; no encryption or off-host copy; a job pointed at an empty database succeeds and then prunes good backups after 14 runs. The tool itself is good (canonical EJSON, per-file digests, a CI-run restore drill). | Ship the unit and timer; fail on a document-count drop; add `--encrypt-to`. |
| OPS-10 | Medium | **Ingress relies on snippet annotations** **(uncommitted)** (`deploy/k8s/30-ingress.yaml:21-24,47-49`) that recent ingress-nginx disables by default [U]; the separate tutor Ingress lacks the body-size and rate limits of the main one. | Document the requirement or use Gateway API; copy the limits. |
| OPS-11 | Medium | **CI hygiene.** `timeout-minutes` only on one of four jobs; `on: push` plus `pull_request` runs CI twice per PR push; `cancel-in-progress` also cancels runs on `main`; CI uses `mongo:7.0` while compose uses `mongo:8`. | Timeouts on every job; `push: {branches: [main]}`. |
| OPS-13 | Low | **systemd hardening gaps** on the runner unit: no `LockPersonality`, `RestrictRealtime`, `ProtectClock`, `ProtectHostname`, `RestrictSUIDSGID`, `SystemCallArchitectures`, `CapabilityBoundingSet`. The web unit has no egress allow-list. | `systemd-analyze security` in CI with a target score. |
| OPS-14 | Low | **`prod.sh` details** **(uncommitted)**: `sed "s/example\.com/$BM_DOMAIN/g"` (`:392`) interpolates unvalidated input; env values are written unquoted (`:347-350`). The script's design is otherwise careful (dry run, manifest, allow-listed paths, typed confirmations). | Validate the domain against `^[A-Za-z0-9.-]+$`. |
| TEST-01 | Medium | **Most critical logic is tested by custom scripts, and some not at all.** 111 `node:test` cases cover pure helpers. The real regressions are about 3,400 lines of ad-hoc `check()` scripts with no per-case selection ("to run one case, edit the script"). No coverage measurement. Admin actions (lock, ban, delete) have no test; nothing references `requireAdmin`. | `node --test --experimental-test-coverage`; convert the scripts to `test()` blocks; an authorisation matrix test for admin actions. |
| TEST-02 | Medium | **Suites that exist and do not run in CI:** `test:rate-limits`, `test:concurrent-go`, `runner-fairness.mts`, `tutor/leak-checks.mts`, the shell broker and web checks, `backup-checks.mts`. | A nightly workflow for those needing only MongoDB. |
| DOC-01 | Medium | **No licence, security policy or contribution terms** [V]. No `LICENSE`, `SECURITY.md` or `CODE_OF_CONDUCT`; `package.json` has no `license` field; `README.md:76-79` says reuse is not granted while `CONTRIBUTING.md` invites pull requests with no stated terms. No `security.txt` although `docs/production.md:185` says to add one. `data/common-passwords.txt` has no provenance note. | Choose licences for code and for lessons; add `SECURITY.md` and `/.well-known/security.txt`; a DCO line in `CONTRIBUTING.md`. |
| DOC-03 | Medium | **Adding a lesson is manual.** Six or seven files and three to five commands, no scaffold, and unwritten rules (the stub generator relies on `{` at line end). | `npm run new:lesson -- <track> <slug>`. |

**What `verify:content` guarantees** (`scripts/verify-curriculum.mts`): learning paths validate; ids are unique within the process; summary ≤ 160 characters and ≥ 2 hints; the solution passes with at least one result; the starter compiles and does not pass; driver lessons pass under two seeds, vary with the seed and reject a zero stub; the public view leaks no solution, harness or hints; challenge and practice answers behave.

**What it does not check, with proposed additions:**

1. Frontmatter schema: a zod `lint:content` step (required keys, `id === track/slug`, difficulty enum, kebab-case tags) that needs no toolchains.
2. The "no hardcodable answers" rule: require ≥ 2 `set` cases for every stdout lesson whose starter declares inputs, with an allowlist for the documented exceptions.
3. Flakiness and headroom: run each solution three times; fail if the median exceeds half the time limit.
4. Hint leaks: fail if a hint contains a 60-character verbatim run of the solution.
5. Minimum lesson length and at least one code block (would have caught LD-02).
6. Near-duplicate lesson text across lessons (would have caught LD-04).
7. Broken relative links.
8. Duplicate ids across CI shards (the id set is per process).
9. The security content lint from section 3.1.
10. A production-shaped run: the same verification through the installed runner unit, which is the only way to catch SEC-03.

---

## 4. What's already good

- **The sandbox is carefully built and tested.** Two layers of namespace isolation, a seccomp filter, per-job cgroups, capped tmpfs, read-only run directories, abort propagation, and a suite that fires real fork bombs and escape attempts in CI (`scripts/security/sandbox-escape.mts`; passing).
- **The out-of-process verdict for C.** `driver.c` lessons run learner and reference separately with the same random seed and diff transcripts (`src/lib/verdict.ts`, `runner-engine.ts:1223-1340`), so the learner never sees expected values and printing markers achieves nothing. This is the right design; it needs extending, not replacing.
- **Compile-time attack handling.** The two-pass C build with a dependency allowlist and an assembly scan of exactly what gets assembled (`:804-917`) is more thorough than most online judges.
- **Privilege separation.** The runner refuses to start with web secrets in its environment (`scripts/runner-service.mts:12-14`); production refuses in-process execution (`runner-client.ts:17`).
- **Auth.** scrypt with stored, bounded parameters and upgrade on login; hashed session tokens in a `__Host-` Secure HttpOnly SameSite=Strict cookie; TOTP replay blocked with a conditional update; single-use tokens deleted before use and read only from the URL fragment; a proof-of-work captcha bound to IP and form; every admin action behind `requireAdmin` with 2FA and an audit log.
- **CSP.** Per-request nonce plus script hashes, no inline or eval for scripts in production, fails closed.
- **Type and lint discipline.** `tsc` and `eslint` clean; zero `any`; zero suppressions.
- **CI.** Actions pinned to SHAs, `contents: read`, no secrets and no event-data interpolation, downloads checked against hard-coded hashes, full-history secret scan, and content verification of all 627 lessons in four shards.
- **Guard scripts that encode house rules.** `check:theme` (no hex, no left stripes), `check:legal` (legal pages match collections and storage keys), `check:ids` (published ids cannot disappear), `check:set-values`.
- **Startup validation.** Production will not boot without `TRUSTED_PROXY_HOPS`, a long `AUTH_SECRET`, SMTP and legal settings (`src/instrumentation.ts`).
- **Tutor billing.** A durable reservation journal with first-decision-wins settlement and crash recovery; prompts never logged; no user identifier sent to the provider; output rendered without links or HTML.
- **Workspace details.** Debounced server autosave with a local recovery copy, an 8-second undo on Reset, a documented and verified keyboard escape from the editor, whitespace-visible output diffs, classified run failures that say the draft is safe, practice widgets with keyboard alternatives to dragging.
- **Humane gamification.** No loss-framed streaks, free hints, cosmetic achievements.
- **Content strengths.** The OS track tests real hardware state in QEMU; the applied Go tracks (database, distributed, compression) are accurate and state their own limits; the security tracks test responsible behaviour (scope enforcement, verified cleanup) rather than only describing it.
- **Honesty.** `docs/security.md`, the unit files and the Dockerfiles say plainly what is unverified. That made this audit faster and should be kept.

---

## 5. Prioritised roadmap

Effort: S under a day, M up to a week, L more. Impact: Low, Med, High.

### Do now (this week)

| # | Item | IDs | Effort | Impact |
|---|---|---|---|---|
| 1 | Fix `safeNext` and add the bypass payloads to its test | WEB-01 | S | High |
| 2 | Add `verdict.ts` and `src/lib/kernel` to `Dockerfile.runner`, plus a load check | OPS-01 | S | High |
| 3 | Allow `AF_INET AF_INET6` in the runner unit; restrict socket families in the seccomp filter instead | SEC-03, SEC-04 | S | High |
| 4 | Label the CronJob pods and add their egress policy | OPS-02 | S | High |
| 5 | Fix the stdin loop in `uninstall.sh` | OPS-03 | S | Med |
| 6 | Correct `go-compression/01` (`bf f0`), `asm-first-steps/07`, the `;` comment rule, the permission-class lesson and the JWT boundary | CONT-* | S | Med |
| 7 | Username check before insert in signup | WEB-02 | S | Med |
| 8 | Clear the account delay on password reset; accept a correct password while delayed | WEB-03 | S | Med |
| 9 | Truncate IPv6 to /64 in `clientIp` | WEB-04 | S | Med |
| 10 | Add the security scope lines to the tutor prompt; pass the challenge exercise to `lessonContext` | TUT-03, TUT-04 | S | High |
| 11 | Replace real IPs in `sec-detection` fixtures | OFF-07 | S | Low |
| 12 | Bind `next start` to 127.0.0.1; add a production guard for `BM_INSECURE_COOKIES` | WEB-07, WEB-10 | S | Med |

### Next (this month)

| # | Item | IDs | Effort | Impact |
|---|---|---|---|---|
| 13 | Deploy to a real host; run the sandbox suite, the host checks and `verify:content` through the installed runner | SEC-03, OPS-* | M | High |
| 14 | Terms clause, acknowledgement gate, lab header, content policy doc and CI lint for security tracks; solicitor review | OFF-01, OFF-02, OFF-04–06 | M | High |
| 15 | Rebuild signup: one password entry, session at verification, `next` preserved, anonymous drafts and passes imported | PROD-01, PROD-02 | M | High |
| 16 | Solution reveal after hints, and after every pass; "Report a problem" with an admin queue | PROD-03, PROD-04 | M | High |
| 17 | Nonce-tagged result pipe for Go and Rust harnesses | SEC-01 | M | High |
| 18 | Runner: one admission per request, `Retry-After`, queue position in the UI; warm the Go cache in every artefact | PERF-01, PERF-02 | M | High |
| 19 | Partial indexes for the reconcilers; `cache()` on `getProgressMap`; `"use cache"` on leaderboard and profiles | PERF-03–05 | S | Med |
| 20 | `/api/health`, structured logs with request ids, an error tracker | PERF-08 | M | Med |
| 21 | Tutor eval harness and CI wiring; add `leak-checks` to the regression run | TUT-11 | M | High |
| 22 | Rewrite the stub lessons (or mark them draft); recalibrate difficulty and run `recompute-xp` once | LD-02, LD-05 | L | High |
| 23 | Licence, `SECURITY.md`, `security.txt`, Dependabot, CodeQL, `engines` and `.nvmrc` | DOC-01, SUP-01, SUP-02 | S | Med |
| 24 | Accessibility fixes: run announcements, error gutter marker, scroll padding, tutor Stop; add axe to the Playwright specs | UX-01, A11Y-01–03, PROD-07 | M | Med |

### Later (this quarter)

| # | Item | IDs | Effort | Impact |
|---|---|---|---|---|
| 25 | Runner on its own VM or under gVisor; own pod and zero-egress policy in Kubernetes | SEC-02, worst case | L | High |
| 26 | Seccomp allowlist derived from `strace` over `verify:content` | SEC-06 | M | Med |
| 27 | Extend the transcript verdict to Go and Rust lessons that test exported functions | SEC-01 | L | High |
| 28 | Replace printed-solution tasks with transfer tasks; remove duplicate lessons; fix prerequisite order | LD-03, LD-04, LD-06 | L | High |
| 29 | New lessons: gdb and sanitizers, build and link model, C file I/O and `errno`, Rust `unsafe` and real libc FFI, Go race detector and memory model | Missing topics | L | High |
| 30 | CI delivery pipeline: image build and scan, manifest and shell lint, atomic releases with rollback, backup unit and timer | OPS-06, OPS-08, OPS-09 | M | Med |
| 31 | Split `runner-engine.ts` and `workspace.tsx`; one validated env module; migrations and schema validators | CQ-01–03, CQ-07 | M | Med |
| 32 | Private-by-default profiles; random daily analytics salt; notice corrections; DPIA | PRIV-01–04 | S | Med |
| 33 | The five-learner observation study and funnel analytics | PROD-07 | M | High |

### Big bets

| # | Item | Effort | Impact |
|---|---|---|---|
| 34 | Interactive memory and register visualiser driven by the learner's run | L | High |
| 35 | Real exploitation labs in the Firecracker shell (after the hostile suite passes on the host), with per-session flags | L | High |
| 36 | One microVM per run job, replacing bubblewrap as the outer boundary | L | High |
| 37 | Multi-file projects and capstones with a real build (Makefile, cargo-less Rust modules) and staged tests | L | High |
| 38 | Community solutions unlocked after a pass, with opt-in sharing | M | Med |

---

## 6. Quick wins

Each is under an hour.

1. `src/lib/redirects.ts`: reject a normalised result that starts with `//`; add `"/.//evil.com"`, `"/a/..//evil.com"`, `"/%2e//evil.com"` to `tests/unit/safe-next.test.mts`.
2. `deploy/docker/Dockerfile.runner`: add `src/lib/verdict.ts` and `COPY src/lib/kernel ./src/lib/kernel`.
3. `deploy/systemd/baremetal-runner.service:30`: `RestrictAddressFamilies=AF_UNIX AF_NETLINK AF_INET AF_INET6`.
4. `src/lib/runner-engine.ts` `sandboxArgs`: add `"--hostname", "sandbox"`; add `443` (`quotactl_fd`) to `DENIED_SYSCALLS`.
5. `src/lib/runner-engine.ts` `runEnv`: add `GOMAXPROCS: "4"` so racy Go solutions fail more reliably.
6. `content/go-compression/01-bit-io/lesson.md:14`: `bf fc` → `bf f0`.
7. `src/lib/diagnostics.ts:121`: "Comments start with `#` (a `;` separates two statements on one line)."
8. `content/asm-first-steps/07-popcount/lesson.md:24,53`: `not` sets no flags; gas rejects `and rax, 0x80000000`.
9. `src/lib/tutor.ts:51`: take the exercise as a parameter and pass `found.exercise` from the route.
10. `src/lib/tutor.ts`: add the four security scope lines from section 3.1 to `TUTOR_SYSTEM`.
11. `scripts/checks/regressions.mts:81`: add `scripts/tutor/leak-checks.mts`.
12. `src/lib/progress.ts:239`: wrap `getProgressMap` in React `cache()` and project `previousCode: 0`.
13. `src/lib/db.ts`: add the two partial indexes from PERF-03.
14. `src/lib/email.ts:51-53`: move `getDb()` inside the `try`.
15. `deploy/systemd/baremetal-web.service:12`: `next start -H 127.0.0.1 -p 3000`.
16. `src/instrumentation.ts`: add `BM_INSECURE_COOKIES === "1"` to `productionConfigProblems`.
17. `src/components/workspace/workspace.tsx:441`: announce "Compiling and testing…" while busy.
18. `src/components/workspace/workspace.tsx:274-287`: on 401, show a sign-in link instead of "Retry save".
19. `src/app/globals.css`: `html { scroll-padding-top: 9rem }` below `lg`; raise `--track` to 3:1 in both themes.
20. `src/app/(auth)/fragment-forms.tsx:41`: carry `next` into the Sign in link.
21. `src/components/site-footer.tsx`: add a "Report a problem" mailto as a stopgap; set a real `LEGAL_CONTACT_EMAIL`.
22. `content/c-allocators/07-size-class-allocator/hints.md`: write hints specific to the lesson (it is byte-identical to lesson 06's).
23. `content/rust-http/06` and `07`: change `difficulty: impossible` to `medium` (then `recompute-xp`).
24. `.github/dependabot.yml` for `npm`, `github-actions`, `docker`; `timeout-minutes` on the three CI jobs that lack it.
25. `package.json`: `"engines": {"node": ">=22"}`; add `.nvmrc`; move `tsx` to `dependencies`.
26. `.dockerignore`: add `.claude`, `**/.env*`, `*.pem`, `SECURITY-FIX-PLAN-*`, `UPGRADE-PLAN*`, `test-results`.
27. `CLAUDE.md` and `CONTRIBUTING.md:69`: correct the `runner.ts` description, the `fixtures-forgery.mts` path and "There is no unit-test framework".
28. `content/legal/terms.md:13`: state one minimum age; bump `SITE.legal.lastUpdated`.

---

## 7. Feature & content ideas

Ranked by expected value for learners against effort.

1. **Stuck ladder with solution reveal.** Removes the main reason to quit; cheap; consistent with the existing "help never costs XP" principle.
2. **Memory and register visualiser.** The differentiator. Start with C: instrument the reference harness to emit stack frames and heap blocks per step, render them beside the editor, and let the learner scrub. Then registers for assembly.
3. **"Show the assembly" for the learner's own C.** `gcc -S` already runs in the pipeline for the tamper scan; surface it with source-line mapping. Connects the C and assembly tracks and answers the Compiler Explorer comparison.
4. **A tooling track.** gdb in the Firecracker shell, reading ASan and UBSan reports, Makefiles, the link model. The platform teaches low-level programming without ever using the tools low-level programmers use.
5. **Real exploitation labs** in the shell with ASLR, NX, canaries and PIE toggled one at a time. The largest gap against pwn.college, and the infrastructure is mostly built.
6. **Report a problem and a public changelog of lesson fixes.** Turns learners into testers of 627 lessons.
7. **Multi-file capstones** per path (a shell, an allocator, an HTTP server, a tiny kernel) with staged tests and a shareable completion page.
8. **Post-pass community solutions**, opt-in, with one-line annotations. Gives Exercism's best feature without mentors.
9. **Diagnostic placement quiz** at signup, so experienced learners skip `first-steps` instead of hitting the pace limit.
10. **Vim keymap and editor themes.** Small, and matters to this audience.
11. **Monthly leaderboard and "learners near you"**, once grading is trustworthy.
12. **Certificates only for tracks graded by the external verdict**, verifiable by URL. Do not issue them for harness-graded tracks.
13. **Offline reading** of lesson text through the service worker.
14. **A weekly "kernel bug of the week" or "CVE explained" review lesson** drawn from the existing security content, to give returning learners something new.
15. **Rust and Go low-level lessons**: memory layout diagrams in both foundations tracks, real libc FFI, `unsafe` rules, the Go scheduler and GC.

---

## 8. Appendix

### Commands run and results

| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0, no output |
| `npm run lint` | exit 0, no warnings |
| `npm run test:unit` | 111 tests, 111 pass, 0 fail (2.5 s) |
| `npm audit` | 7 moderate, all in the `typescript-eslint` dev toolchain |
| `npm audit --omit=dev` | found 0 vulnerabilities |
| `npm outdated` | 14 packages behind; majors only for `eslint` (10), `typescript` (7), `@types/node` |
| `npm run check:theme` | "theme ok (0 allowlisted line(s) in 0 files)" |
| `npm run check:legal` | "Legal pages cover 22 collections, 10 storage keys and 4 cookie-like names." |
| `npm run check:learning`, `check:curriculum`, `check:set-values`, `check:ids` | all pass; "lesson ids ok (627 lessons)" |
| `npm run build` | exit 0 in 15 s; lesson and track pages partially prerendered, OG images static |
| `npm run test:sandbox` | "All sandbox escape checks were contained." |
| `node --import tsx scripts/security/integrity/fixtures-forgery.mts` | "All checks passed." |
| `npm run audit:grading` | most lessons at trust level `harness` or `stdout` |
| `npm run verify:content` | exit 0, "All lessons verified." 625 lessons reported ok, 0 failures, in 24 min 50 s wall. Most of that time was cold Go compiles (see PERF-02) |
| Forgery proof (`poc-forge.mts`) | Go: forged `allPassed: true`, 8 results. Rust: forged `allPassed: true`, 10 results |
| Sandbox probe (`probe.mts`, `probe2.mts`) | results quoted in section 3.1 |
| `safeNext` against bypass payloads | three payloads return `//evil.com` |
| `as` on `and rax, 0x80000000` | `Error: operand type mismatch for 'and'` |
| `grep -rniE "computer misuse\|misuse act" content src` | 0 matches |
| `grep -rn '"use cache"' src` | 0 matches |
| `grep -rn GO_CACHE_SEED deploy` | 0 matches |
| Tutor offline checks (by the tutor audit) | `leak-checks`, `stream-guard-checks`, `cost-checks` pass; 15/15 tutor unit tests pass |
| Git history secret search (by the web audit) | only placeholders; `.env.local` never committed |

The first attempt at the tooling batch failed because of a quoting error in my wrapper script (every command reported "command not found"); it was rerun correctly and the results above are from the rerun.

Proof-of-concept and probe scripts were written to the session scratch directory outside the repository and are not part of the repo. The forgery works as described in SEC-01; ask if you want the scripts turned into regression fixtures.

### Files reviewed

- **Read in full by me:** `src/lib/runner-engine.ts`, `runner-resources.ts`, `runner-client.ts`, `runner-protocol.ts`, `runner.ts`, `scripts/runner-service.mts`, `scripts/runner-host.mts`, `src/app/api/run/route.ts`, `deploy/systemd/baremetal-runner.service`, `deploy/docker/runner-entrypoint.sh`, `next.config.ts`, `package.json`, `.github/workflows/ci.yml` (first 150 lines), `src/lib/redirects.ts`; parts of `docs/security.md`, `docs/interactive-shell-isolation.md`, `deploy/docker/compose.yaml`, `deploy/k8s/20-app.yaml`, `deploy/k8s/40-networkpolicy.yaml`.
- **Read by the area audits:** all of `src/lib/` auth, session, crypto, rate-limit, security, captcha, TOTP, CSP, email, community and shell web code; every `src/app/api/**/route.ts`; all server actions; all tutor modules and scripts; `src/components/workspace/*` and the shared components; `globals.css`; every file under `deploy/`; the backup scripts; `scripts/verify-curriculum.mts`; the docs; `content/legal/*`.
- **Lessons read in full:** `first-steps` (20 of 21), `c-memory` (14 of 16), `asm-first-steps`, `asm-intermediate`, `rust-foundations`, `rust-intermediate`, `rust-traits`, `rust-concurrency`, `rust-ffi-boundaries`, `go-foundations`, `go-concurrency`, `go-practice`, `go-compression`, `go-distributed`, `ethical-hacking`, `sec-toy-maldev`, `sec-infra-offense`, `sec-synthetic-labs`, `sec-c-bugs`, `sec-malware`, and all `sec-crypto` lesson bodies.
- **Lessons sampled** (first, middle and last, or about half): `osdev` (16 of 24), `osdev-2` (6 of 12), `asm-systems` (10 of 15), the other C tracks (2–7 lessons each), `rust-bridge`, `rust-http`, `rust-interpreter`, `rust-practice`, the applied Go tracks, and the remaining security tracks.
- **Not read:** roughly 150 lesson bodies in the sampled tracks, most `hints.md` files, and most hidden test files (tests were read in detail for about 70 lessons). Findings about content apply to what was read; the unread lessons may contain further errors.

### Assumptions

- The intended production layout is the single-host systemd deployment in `deploy/systemd/`, with Docker and Kubernetes as alternatives in progress.
- The uncommitted `deploy/` files are about to be committed, so they were reviewed as if they were.
- Severity is judged for a public launch with anonymous code execution enabled.
- Cost and capacity figures are estimates from code constants, labelled as such.

### Could not verify

- **Anything on a real production host.** No systemd unit, Docker image or Kubernetes manifest was built or run (Docker and kubectl are not installed here). SEC-03, OPS-01 to OPS-04 and OPS-10 come from reading. The cgroup limits have never run anywhere (the docs say so).
- **The last hop of WEB-01**: the `safeNext` bypass is reproduced; the browser navigation to the external host was traced in Next's source and not driven end to end.
- **Model facts**: Haiku 5.5 pricing and default thinking behaviour (TUT-05, TUT-06) come from a cached reference, not live documentation. The paid API was not called and no tutor reply was observed.
- **Index use** for PERF-03, PERF-05 and PERF-10 needs `explain()` on a populated database.
- **Rendered pixels and assistive technology.** No screenshots or screen reader were used; the UX findings marked [U] need a browser check at 375×667 and an NVDA or VoiceOver pass.
- **Production cache headers and real TTFB**: the dev server sends `no-store`.
- **GitHub settings**: branch protection, required checks, secret scanning, and whether the repository is public.
- **Facts recalled rather than re-checked**: the Go 1.23 timer-channel change, the DEFLATE ratio ceiling, the Debian and Ubuntu packaged `rustc` versions, ingress-nginx snippet defaults.
- **Legal conclusions.** The Computer Misuse Act, UK GDPR and Age Appropriate Design Code points are flags for a solicitor, not advice.
