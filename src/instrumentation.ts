/** True when a MongoDB connection string authenticates: a user in the URI, or an explicit authMechanism (X.509, AWS, OIDC). */
export function mongoUriAuthenticates(uri: string): boolean {
  return /^mongodb(\+srv)?:\/\/[^/@?:]+(:[^/@?]*)?@/.test(uri.trim()) || /[?&]authMechanism=/i.test(uri);
}

/** Settings that have unsafe or placeholder fallbacks and so must be explicit in production. */
export function productionConfigProblems(env: NodeJS.ProcessEnv): string[] {
  const problems: string[] = [];
  if (env.BM_INSECURE_COOKIES === "1") problems.push("BM_INSECURE_COOKIES must not be enabled in production");
  if (!env.NEXT_PUBLIC_SITE_URL?.startsWith("https://")) problems.push("NEXT_PUBLIC_SITE_URL must be set to the public https:// URL (it is inlined at build time, and emailed links use it)");
  for (const name of ["LEGAL_ENTITY_NAME", "LEGAL_ADDRESS", "LEGAL_CONTACT_EMAIL", "SMTP_URL", "EMAIL_FROM"]) {
    if (!env[name]?.trim()) problems.push(`${name} is not set`);
  }
  if (!env.MONGODB_URI?.trim()) problems.push("MONGODB_URI is not set (the localhost fallback is for development only)");
  else if (!mongoUriAuthenticates(env.MONGODB_URI) && env.MONGODB_ALLOW_UNAUTHENTICATED !== "1") {
    problems.push("MONGODB_URI has no credentials: run mongod with --auth and put the app user in the URI (docs/deployment-hardening.md, \"MongoDB authentication\"). Without auth, any local process can read and change every account");
  }
  if (env.BM_INSECURE_COOKIES === "1") problems.push("BM_INSECURE_COOKIES=1 drops Secure and the __Host- prefix from session cookies; it is for Safari on http://localhost only");
  if ((env.AUTH_SECRET ?? "").length < 32) problems.push("AUTH_SECRET must be at least 32 characters");
  return problems;
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const hops = process.env.TRUSTED_PROXY_HOPS;
  if ((process.env.NODE_ENV === "production" || hops !== undefined) && (!hops || !/^[1-9][0-9]*$/.test(hops) || !Number.isSafeInteger(Number(hops)))) {
    throw new Error(
      "TRUSTED_PROXY_HOPS is not set. Per-IP rate limits trust X-Forwarded-For, so production needs the number of reverse proxies in front of the app (see docs/deployment-hardening.md).",
    );
  }
  if (process.env.NODE_ENV === "production") {
    const missing = productionConfigProblems(process.env);
    if (missing.length) {
      throw new Error(`Production configuration is incomplete:\n - ${missing.join("\n - ")}\nSee docs/deployment-hardening.md.`);
    }
    if (process.env.MONGODB_ALLOW_UNAUTHENTICATED === "1" && !mongoUriAuthenticates(process.env.MONGODB_URI ?? "")) {
      console.warn("[db] MONGODB_ALLOW_UNAUTHENTICATED=1: connecting without credentials. Use this only for isolated test databases.");
    }
    if (process.env.SHELL_BROKER_SOCKET && process.env.SHELL_HOST_VERIFIED !== "1") {
      console.warn("[shell] production access disabled: complete host validation before setting SHELL_HOST_VERIFIED=1 (docs/shell-deployment.md).");
    }
  }
  const { assertRunnerConfiguration } = await import("./lib/runner-client");
  assertRunnerConfiguration();
  if (!process.env.RUNNER_SOCKET) {
    const { cleanupStaleWorkdirs } = await import("./lib/runner-engine");
    const { cleanupStaleCgroups } = await import("./lib/runner-resources");
    await Promise.all([cleanupStaleWorkdirs(), cleanupStaleCgroups()]);
  }
  // Settle first passes whose XP decision was interrupted by a crash (see reconcilePendingXp).
  const { reconcilePendingXp } = await import("./lib/progress");
  const settle = () => reconcilePendingXp().catch((error) => console.error("[xp] pending-XP reconciliation failed", error));
  void settle();
  setInterval(settle, 10 * 60_000).unref();
  // Schedule changes retain their history event until its independent write succeeds.
  const { reconcilePendingReviewEvents } = await import("./lib/review-events");
  const recoverReviews = () => reconcilePendingReviewEvents().then((report) => {
    if (report.recovered || report.failed) console.log(JSON.stringify({ event: "review_event_reconciliation", ...report }));
  }).catch((error) => console.error("[review] event reconciliation failed", error));
  void recoverReviews();
  setInterval(recoverReviews, 10 * 60_000).unref();
  const { getDb } = await import("./lib/db");
  const { reconcileTutorReservations } = await import("./lib/tutor-budget");
  const recoverTutorBudget = async () => {
    try {
      const report = await reconcileTutorReservations(await getDb());
      if (report.settled || report.failed) console.log(JSON.stringify({ event: "tutor_budget_reconciliation", ...report }));
    }
    catch (error) { console.error("[tutor-budget] reservation reconciliation failed", error); }
  };
  void recoverTutorBudget();
  setInterval(recoverTutorBudget, 10 * 60_000).unref();
  console.log(`[boot] TRUSTED_PROXY_HOPS=${process.env.TRUSTED_PROXY_HOPS ?? "(unset, dev)"}`);
}
