import test from "node:test";
import assert from "node:assert/strict";

const { devHostAllowed } = await import("../../src/lib/dev-hosts");

test("dev server accepts loopback and DEV_ORIGINS hosts only (DNS rebinding)", () => {
  const saved = process.env.DEV_ORIGINS;
  process.env.DEV_ORIGINS = "192.168.5.150, 10.0.0.7";
  try {
    for (const h of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "app.localhost:3000", "LOCALHOST", "192.168.5.150:3000", "10.0.0.7"]) assert.equal(devHostAllowed(h), true, h);
    for (const h of [null, "", "rebind.attacker.example:3000", "127.0.0.1.attacker.example", "localhost.attacker.example", "192.168.5.151:3000", "127.0.0.2", "evil@127.0.0.1", "0.0.0.0:3000"]) assert.equal(devHostAllowed(h), false, String(h));
  } finally {
    if (saved === undefined) delete process.env.DEV_ORIGINS; else process.env.DEV_ORIGINS = saved;
  }
});
