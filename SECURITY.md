# Security policy

## Reporting a vulnerability

Email the address in `/.well-known/security.txt` (the operator's `LEGAL_CONTACT_EMAIL`). Please do not open a public issue for something exploitable.

Include what you found, how to reproduce it and what you think the impact is. We will acknowledge a report promptly, keep you informed, and credit you if you want that once it is fixed.

## What is in scope

- The web application, the code runner and its sandbox (`src/lib/runner-engine.ts`), authentication and sessions, the AI tutor and its spend controls, and the deployment files in `deploy/`.
- Sandbox escapes, cross-account data access, authentication or authorisation bypasses, injection and anything that lets one learner affect another.

## What is not

- Forging a lesson pass from inside your own submission: the grading model and its known limits are described in [docs/security.md](docs/security.md) (L1). Reports of *new* bypasses of the nonce-tagged result channel are welcome.
- Denial of service by volume, social engineering, and physical attacks.
- Anything that requires access to an operator's own server or secrets.

## Testing rules

Test only against your own deployment. Do not access other people's accounts or data, and stop and report as soon as you confirm an issue. The security lessons on the site are written for simulated targets and carry the same rule.

The security model, accepted limitations and deployment hardening are documented in [docs/security.md](docs/security.md) and [docs/deployment-hardening.md](docs/deployment-hardening.md).
