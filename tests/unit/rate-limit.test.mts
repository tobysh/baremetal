import test from "node:test";
import assert from "node:assert/strict";

const rl = await import("../../src/lib/rate-limit");
const h = (xff?: string) => new Headers(xff === undefined ? {} : { "x-forwarded-for": xff });

test("clientIp reads the entry our proxy added, never the client-controlled left end", () => {
  delete process.env.TRUSTED_PROXY_HOPS;
  assert.equal(rl.clientIp(h("6.6.6.6, 203.0.113.9")), "203.0.113.9");
  process.env.TRUSTED_PROXY_HOPS = "2";
  assert.equal(rl.clientIp(h("6.6.6.6, 203.0.113.9, 10.0.0.1")), "203.0.113.9");
  delete process.env.TRUSTED_PROXY_HOPS;
});

test("a chain shorter than the hop count falls into the unknown bucket", () => {
  process.env.TRUSTED_PROXY_HOPS = "2";
  assert.equal(rl.clientIp(h("6.6.6.6")), rl.UNKNOWN_IP);
  assert.equal(rl.clientIp(h()), rl.UNKNOWN_IP);
  process.env.TRUSTED_PROXY_HOPS = "0"; // clamps to 1
  assert.equal(rl.clientIp(h("1.1.1.1")), "1.1.1.1");
  process.env.TRUSTED_PROXY_HOPS = "junk";
  assert.equal(rl.clientIp(h("1.1.1.1")), "1.1.1.1");
  delete process.env.TRUSTED_PROXY_HOPS;
});

test("ipLimit quarters the unknown bucket only", () => {
  assert.equal(rl.ipLimit(rl.UNKNOWN_IP, 40), 10);
  assert.equal(rl.ipLimit(rl.UNKNOWN_IP, 2), 1);
  assert.equal(rl.ipLimit("1.2.3.4", 40), 40);
});

test("IPv6 clients are counted per /64, IPv4 per address (no fresh allowance per address)", async () => {
  const { ipNetwork, clientIp } = await import("../../src/lib/rate-limit");
  const cases: [string, string][] = [
    ["203.0.113.9", "203.0.113.9"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:ffff:eeee:dddd:cccc", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002::1", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["[2001:db8:1:2::9]:443", "2001:db8:1:2::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
    ["::ffff:198.51.100.7", "198.51.100.7"],
    ["::1", "0:0:0:0::/64"],
    ["::", "0:0:0:0::/64"],
    ["2001:db8:1:2::203.0.113.9", "2001:db8:1:2::/64"],
  ];
  for (const [input, want] of cases) assert.equal(ipNetwork(input), want, input);
  const saved = process.env.TRUSTED_PROXY_HOPS;
  process.env.TRUSTED_PROXY_HOPS = "1";
  try {
    const a = clientIp(new Headers({ "x-forwarded-for": "2001:db8:aa:bb::1" }));
    const b = clientIp(new Headers({ "x-forwarded-for": "2001:db8:aa:bb:dead:beef:1:2" }));
    assert.equal(a, b);
  } finally {
    if (saved === undefined) delete process.env.TRUSTED_PROXY_HOPS; else process.env.TRUSTED_PROXY_HOPS = saved;
  }
});
