import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Container, Skeleton } from "@/components/ui";
import { getSystemHealth, getTutorCost, type Health } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { getPopularTutorAnswers } from "@/lib/tutor-popular";
import { failingChecks, healthItems, healthStatus } from "@/lib/admin-health";
import { getHeadlineTrend, getSiteStats } from "@/lib/stats";
import { purgeTutorAnswer } from "./actions";
import styles from "./dashboard.module.css";
import { first, usd } from "./admin-ui";

export const metadata: Metadata = {
  title: "Admin: analytics",
  description: "Site analytics and security overview.",
  robots: { index: false, follow: false },
};

const RANGES = [7, 30, 90, 180];

export function DashboardPage({ searchParams, operations = false }: { searchParams: Promise<Record<string, string | string[] | undefined>>; operations?: boolean }) {
  return (
    <Container className="max-w-[80rem] py-6">
      <h1 className="display text-3xl font-bold">{operations ? "Operations" : "Overview"}</h1>
      <p className="mt-1 text-sm text-muted">{operations ? "Service health, tutor allowances and cache controls." : "Platform performance, learner progress and issues requiring attention."}</p>
      <Suspense fallback={<AdminSkeleton />}>
        <AdminBody searchParams={searchParams} operations={operations} />
      </Suspense>
    </Container>
  );
}


async function AdminBody({ searchParams, operations }: { searchParams: Promise<Record<string, string | string[] | undefined>>; operations: boolean }) {
  await connection();
  // Authorization happens here, on the server: role must be admin AND 2FA must be on.
  await requireAdmin();
  const params = await searchParams;
  if (!operations && first(params.tab) === "operations") redirect(`/admin/operations?days=${Number(first(params.days)) || 30}`);
  const requested = Number(first(params.days));
  const days = RANGES.includes(requested) ? requested : 30;
  const [s, popular, health, cost, trend] = await Promise.all([getSiteStats(days), operations ? getPopularTutorAnswers(20) : Promise.resolve([]), getSystemHealth(), getTutorCost(days), getHeadlineTrend(days)]);
  const checkedAt = new Date();
  const dashboardHref = (range: number, ops = operations) => `/admin${ops ? "/operations" : ""}?days=${range}`;

  const maxDaily = Math.max(1, ...s.daily.map((d) => d.views));
  const dayKeys = lastDays(days);
  const series = (rows: { day: string; n: number }[]) => {
    const m = new Map(rows.map((r) => [r.day, r.n]));
    return dayKeys.map((k) => m.get(k) ?? 0);
  };
  const dailyMap = new Map(s.daily.map((d) => [d.day, d]));
  const trafficDays = [...new Set([...dayKeys, ...s.daily.map((d) => d.day)])].sort();
  const headline: { label: string; value: number; prior: number; spark: number[] }[] = [
    { label: "Pageviews", value: s.pageviews, prior: trend.prior.pageviews, spark: dayKeys.map((k) => dailyMap.get(k)?.views ?? 0) },
    { label: "Unique visitors", value: s.visitors, prior: trend.prior.visitors, spark: dayKeys.map((k) => dailyMap.get(k)?.visitors ?? 0) },
    { label: "Sign-ups", value: s.funnel.signups, prior: trend.prior.signups, spark: series(trend.signupsDaily) },
    { label: "Lessons completed", value: s.funnel.testPasses, prior: trend.prior.testPasses, spark: series(trend.passesDaily) },
  ];
  return (
    <div className={`${styles.dashboard} mt-4`}>
      <div className={styles.toolbar}>
        <p className="text-muted">Last {days} days · UTC · traffic requires consent</p>
        <nav aria-label="Date range" className="flex gap-1.5">
          {RANGES.map((r) => (
            <Link key={r} href={dashboardHref(r)} aria-current={r === days ? "true" : undefined} className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm ${r === days ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:text-text"}`}>
              {r}d
            </Link>
          ))}
        </nav>
        <a href={`/api/admin/stats?days=${days}&format=csv`} className={styles.secondaryButton}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5" /></svg>Export CSV</a>
      </div>

      {(operations || failingChecks(health).length > 0) && <HealthPanel h={health} checkedAt={checkedAt} expanded={operations} />}
      {!operations && <>
        <section aria-labelledby="platform-metrics">
          <h2 id="platform-metrics">Core platform metrics &amp; learner activity</h2>
          <dl className={styles.metrics}>
            {headline.map((c) => <div key={c.label}>
              <dt>{c.label}</dt><dd>{c.value.toLocaleString("en-GB")}</dd>
              <dd className={styles.metricDetail}><Delta value={c.value} prior={c.prior} days={days} />
              <Sparkline values={c.spark} label={c.label} /></dd>
            </div>)}
          </dl>
        </section>
      <section className={styles.section} aria-labelledby="learning-activity">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="learning-activity">Learning activity</h2><Link href="/admin/learning" className="text-sm text-accent underline">Explore lesson difficulty and course cohorts →</Link></div>
        <p className="mt-2 text-sm text-muted">{s.funnel.testPasses} first lesson completions recorded in this period. Counts learner–lesson passes, rather than repeated successful runs.</p>
        {trend.passesDaily.length ? <><Sparkline values={series(trend.passesDaily)} label={`Daily lesson completions over ${days} days`} /><details><summary>Daily completion counts</summary><StatTable title="Lesson completions by day (UTC)" head={["Day", "Completions"]} rows={trend.passesDaily.map((d) => [d.day, d.n])} /></details></> : <p className="mt-2 text-sm text-muted">No lesson completions recorded during this period.</p>}
      </section>
      </>}
      <section className={styles.section} aria-labelledby="tutor-usage">
        <h2 id="tutor-usage">AI tutor usage &amp; spend</h2>
        <dl className={styles.metrics}>
          <div><dt>Questions answered</dt><dd>{s.tutor.requests.toLocaleString("en-GB")}</dd></div>
          <div><dt>Response cache hit rate</dt><dd>{s.tutor.requests ? `${Math.round(s.tutor.responseCacheHits / s.tutor.requests * 100)}%` : "—"}</dd><dd className={styles.metricDetail}>{s.tutor.responseCacheHits} of {s.tutor.requests} answered questions</dd></div>
          <div><dt>Estimated spend</dt><dd>{usd(cost.totalUsd)}</dd></div>
          <div><dt>Daily site allowance</dt><dd>{cost.ceilings.globalDayUsd > 0 ? usd(cost.ceilings.globalDayUsd) : "Disabled"}</dd><dd className={styles.metricDetail}>{cost.globalCeilingDays} days reached the ceiling</dd></div>
        </dl>
        <p className="text-xs text-muted">Model cost estimates, not billed expenditure. Allowances apply per UTC day; this period total is not a daily budget utilisation measure.</p>
        <details><summary>Token, cost and allowance breakdowns ({days} days)</summary>
        <div className={styles.tables}>
        <StatTable
          title={`AI tutor (${days} days)`}
          head={["Metric", "Value"]}
          rows={[
            ["Questions answered", s.tutor.requests],
            ["Served from response cache (no model call)", s.tutor.responseCacheHits],
            ["Input tokens (uncached)", s.tutor.inputTokens],
            ["Input tokens read from prompt cache", s.tutor.cacheReadTokens],
            ["Input tokens written to prompt cache", s.tutor.cacheWriteTokens],
            ["Output tokens", s.tutor.outputTokens],
          ]}
        />
        <StatTable
          title={`Tutor cost estimate (${days} days)`}
          head={["Metric", "Value"]}
          rows={[
            ["Estimated spend", usd(cost.totalUsd)],
            ["Average per day", usd(cost.totalUsd / days)],
            ["Average per answered question", cost.requests ? usd(cost.totalUsd / cost.requests) : "—"],
            ["Served from cache", cost.requests ? `${Math.round((cost.cacheHits / cost.requests) * 100)}%` : "—"],
            [`Users who hit the daily allowance (${usd(cost.ceilings.userDayUsd)})`, cost.userCeilingHits],
            [`Days the site ceiling was hit (${usd(cost.ceilings.globalDayUsd)})`, cost.globalCeilingDays],
          ]}
        />
        </div>
        {cost.perDay.length > 0 && <StatTable title="Daily estimated expenditure (UTC)" head={["Day", "Estimated spend"]} rows={cost.perDay.map((d) => [d.day, usd(d.usd)])} />}
        </details>
      </section>
      {!operations && <>
      {!s.daily.length && <section className={styles.empty} aria-label="Traffic analytics">
        <h2>No traffic data available</h2><p>No consented visits were recorded during this period.</p>
      </section>}
      {s.daily.length > 0 && <section className={styles.section}>
        <h2 className="display-sm font-semibold">Traffic trends</h2>
          <>
            <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted">
              <span><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-sm bg-accent" />Pageviews</span>
              <span><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-sm bg-text" />Unique visitors</span>
              <span>Peak: {maxDaily.toLocaleString("en-GB")} views</span>
            </p>
            <div className="mt-3 flex">
              <div className="flex h-40 w-10 shrink-0 flex-col justify-between pr-2 text-right text-xs tabular-nums text-muted" aria-hidden="true">
                <span>{maxDaily.toLocaleString("en-GB")}</span>
                <span>0</span>
              </div>
              <div className="flex h-40 min-w-0 flex-1 items-end border-b border-border" role="img" aria-label={`Daily pageviews and unique visitors, ${trafficDays.length} calendar days; ${s.daily.length} days with data, peak ${maxDaily} views`}>
                {trafficDays.map((day) => dailyMap.get(day) ?? { day, views: 0, visitors: 0 }).map((d) => (
                  <div key={d.day} className="relative flex h-full flex-1 items-end" title={`${d.day}: ${d.views} views, ${d.visitors} visitors`}>
                    <div className="relative w-full rounded-t bg-accent" style={{ height: `${(d.views / maxDaily) * 100}%` }}>
                      <div className="absolute inset-x-1/4 bottom-0 rounded-t bg-text" style={{ height: `${d.views ? Math.min(100, (d.visitors / d.views) * 100) : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-1 flex justify-between pl-10 text-xs text-muted">
              <span>{trafficDays[0]}</span>
              <span>{trafficDays[trafficDays.length - 1]}</span>
            </p>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted">Show data table</summary>
              <div className="mt-2 max-h-72 overflow-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Daily pageviews and unique visitors</caption>
                  <thead><tr className="text-left text-muted"><th scope="col" className="py-1 font-medium">Day</th><th scope="col" className="py-1 text-right font-medium">Pageviews</th><th scope="col" className="py-1 text-right font-medium">Visitors</th></tr></thead>
                  <tbody>
                    {s.daily.map((d) => (
                      <tr key={d.day} className="border-t border-border"><th scope="row" className="py-1 text-left font-mono text-xs font-normal">{d.day}</th><td className="py-1 text-right tabular-nums">{d.views.toLocaleString("en-GB")}</td><td className="py-1 text-right tabular-nums">{d.visitors.toLocaleString("en-GB")}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
      </section>}

      <div className={styles.tables}>
        {s.topPages.length > 0 && <StatTable title="Top pages" head={["Path", "Views"]} rows={s.topPages.map((p) => [p.path, p.views])} />}
        {s.topReferrers.length > 0 && <StatTable title="Top referrers" head={["Site", "Visits"]} rows={s.topReferrers.map((r) => [r.ref, r.visits])} />}
        {s.devices.length > 0 && <StatTable title="Devices" head={["Device", "Views"]} rows={s.devices.map((d) => [d.device, d.count])} />}
      </div>
      </>}
      {operations ? <>
      <section className={styles.section}>
        <h2 className="display-sm font-semibold">Popular tutor answers</h2>
        <p className="mt-2 text-sm text-muted">Shared answers served at least five times. Frequently used entries stay cached for 90 days.</p>
        {popular.length === 0 ? <p className="mt-3 text-sm text-muted">No popular answers yet.</p> : (
          <ul className="mt-4 space-y-3">
            {popular.map((answer, i) => (
              <li key={`${answer.exerciseId}:${answer.kind}:${i}`} className="border-t border-border py-3">
                <p className="text-sm font-medium">{answer.exerciseId} · {answer.kind} · {answer.hits} hits</p>
                {answer.question && <p className="mt-1 text-sm">{answer.question}</p>}
                <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted">Show cached reply</summary><p className="mt-2 whitespace-pre-wrap break-words">{answer.reply}</p></details>
                <form action={purgeTutorAnswer} className="mt-2"><input type="hidden" name="id" value={answer.id} /><button type="submit" className="text-sm text-err underline underline-offset-2">Remove from cache</button></form>
              </li>
            ))}
          </ul>
        )}
      </section>

        <StatTable
          title={`Security (${days} days)`}
          head={["Event", "Count"]}
          rows={[
            ["Failed sign-ins", s.security.failedLogins],
            ["Locked-out attempts", s.security.lockouts],
            ["Rate-limited requests", s.security.rateLimited],
          ]}
        />
      </> : <section className={styles.section}><h2>Security &amp; operations</h2>{failingChecks(health).length === 0 && <p className="mt-2 text-sm text-ok">✓ {healthItems(health).filter((i) => i.ok && !i.developmentOnly).length} services healthy{healthItems(health).some((i) => i.developmentOnly) ? " · local development runner" : ""}</p>}<p className="mt-2 text-sm text-muted">{s.security.failedLogins} failed sign-ins · {s.security.lockouts} locked-out attempts · {s.security.rateLimited} rate-limited requests. Tutor allowances reached: {cost.userCeilingHits} user-days · {cost.globalCeilingDays} site-days.</p><Link href={dashboardHref(days, true)} className="mt-2 inline-block text-sm text-accent underline">Open monitoring and cache controls →</Link><Link href="/admin/security" className="ml-4 inline-block text-sm text-accent underline">Review security events →</Link></section>}
    </div>
  );
}

function HealthPanel({ h, checkedAt, expanded }: { h: Health; checkedAt: Date; expanded: boolean }) {
  const items = healthItems(h);
  const faults = failingChecks(h);
  const healthy = items.filter((i) => i.ok && !i.developmentOnly);
  const informational = items.filter((i) => i.developmentOnly);
  const rows = (checks: typeof items) => <ul className={styles.statusList}>{checks.map((i) => <li key={i.label}>
    <strong>{i.label}<span className="mt-1 block text-xs text-muted">{healthStatus(i)}</span></strong><span className={i.developmentOnly ? "text-muted" : i.ok ? "text-ok" : i.label === "Email (SMTP)" || i.label === "AI tutor" ? "text-accent" : "text-err"}>{i.developmentOnly ? "ℹ" : i.ok ? "✓" : "!"} {i.value}</span><span className="text-muted">{i.detail}</span>
  </li>)}</ul>;
  return <section aria-labelledby="health" className={faults.length ? styles.healthAlert : styles.section}>
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 id="health">System health</h2>
      <p className={`text-sm font-medium ${faults.length ? "text-accent" : "text-ok"}`}>{faults.length ? `${faults.length} checks need attention` : "All checks passing"}</p>
      <p className="text-xs text-muted">Checked <time dateTime={checkedAt.toISOString()}>{checkedAt.toISOString().slice(11, 19)} UTC</time></p>
    </div>
    {rows(faults)}
    {expanded ? <>{rows([...healthy, ...informational])}</> : <><p className="mt-2 text-xs text-muted">{healthy.length} services healthy{informational.length ? ` · ${informational.length} development condition` : ""}</p><Link href="/admin/operations" className="mt-2 inline-flex min-h-11 items-center text-sm text-accent underline">View configuration details →</Link></>}
  </section>;
}

function lastDays(n: number): string[] {
  const out: string[] = [];
  const now = Date.now();
  for (let i = n; i >= 0; i--) out.push(new Date(now - i * 86_400_000).toISOString().slice(0, 10));
  return out;
}

function Delta({ value, prior, days }: { value: number; prior: number; days: number }) {
  const vs = `vs prior ${days}d`;
  if (prior === 0) {
    return <p className="mt-1 text-xs text-muted">{`${value.toLocaleString("en-GB")} this period · 0 previously`}</p>;
  }
  const pct = Math.round(((value - prior) / prior) * 100);
  if (pct === 0) return <p className="mt-1 text-xs text-muted">{`${value.toLocaleString("en-GB")} this period · ${prior.toLocaleString("en-GB")} previously`}</p>;
  const up = pct > 0;
  return (
    <p className="mt-1 text-xs font-medium text-muted">
      <span aria-hidden="true">{up ? "▲" : "▼"} </span>
      {up ? "+" : "−"}{Math.abs(pct).toLocaleString("en-GB")}% {vs}
      <span className="sr-only"> ({up ? "increase" : "decrease"} from {prior.toLocaleString("en-GB")})</span>
    </p>
  );
}

function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const w = 100, h = 32;
  const max = Math.max(...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="mt-3 h-8 w-full text-accent" role="img" aria-label={`${label} daily trend, peak ${max.toLocaleString("en-GB")}`}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function StatTable({ title, head, rows }: { title: string; head: [string, string]; rows: (string | number)[][] }) {
  return (
    <section className={styles.section}>
      <h2 className="display-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No data yet.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="py-2.5 font-medium">{head[0]}</th>
              <th scope="col" className="py-2.5 text-right font-medium">{head[1]}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([a, b]) => (
              <tr key={String(a)} className="border-t border-border">
                <td className="py-2.5 text-xs break-words">{a}</td>
                <td className="py-2.5 text-right tabular-nums">{typeof b === "number" ? b.toLocaleString("en-GB") : b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function AdminSkeleton() {
  return (
    <div className={`${styles.dashboard} mt-6`} role="status" aria-busy="true" aria-label="Loading analytics">
      <span className="sr-only">Loading admin analytics and system health…</span>
      <div className={styles.metrics}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-56" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}
