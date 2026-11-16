import { connect } from "node:net";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

// Readiness for monitors and load balancers: can this instance reach MongoDB and the runner? It says
// nothing else (no versions, counts or configuration). Do NOT use it as a liveness probe: a database
// blip would then restart every instance (docs/production.md, "Probes"). Results are shared for 5 s so
// polling it cannot load the database.
type Status = { ok: boolean; db: boolean; runner: boolean | null };
let cached: { at: number; value: Promise<Status> } | null = null;

const probeSocket = (path: string) => new Promise<boolean>((resolve) => {
  const sock = connect(path);
  const done = (ok: boolean) => { sock.destroy(); resolve(ok); };
  sock.setTimeout(1000, () => done(false));
  sock.once("connect", () => done(true));
  sock.once("error", () => done(false));
});

async function check(): Promise<Status> {
  const socket = process.env.RUNNER_SOCKET;
  const [db, runner] = await Promise.all([
    getDb().then((d) => Promise.race([d.command({ ping: 1 }).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 2000))])).catch(() => false),
    socket ? probeSocket(socket) : Promise.resolve(null),
  ]);
  return { ok: db && runner !== false, db, runner };
}

export async function GET() {
  const now = Date.now();
  if (!cached || now - cached.at > 5000) cached = { at: now, value: check() };
  const status = await cached.value;
  return NextResponse.json(status, { status: status.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
