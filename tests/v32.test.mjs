import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { job, verify, repeat, enqueue } from "../netlify/lib/repeat.mjs";
process.env.SUPABASE_SECRET_KEY = "local-test";
test("agendamento da função com assinatura e prazo", async (t) => {
  const task = job("r", 0);
  assert.equal(verify(task.body, task.signature, 1).id, "r");
  assert.equal(verify(task.body, task.signature, 60000), null);
  assert.equal(verify(task.body, "", 0), null);
  delete process.env.DEPLOY_URL;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(
      url.href,
      "https://exemplo.netlify.app/.netlify/functions/reminder-background",
    );
    assert.equal(verify(opts.body, opts.headers["x-castrioto"]).id, "r");
    return new Response(null, { status: 202 });
  });
  assert.ok(await enqueue("r", "https://exemplo.netlify.app"));
});
async function run(status = "pending", until = 60000, ride_type = "immediate") {
  let now = 0;
  const sent = [];
  await repeat(
    { at: 0, id: "r" },
    async () => ({
      ride_type,
      status: now < 30000 ? "pending" : status,
      offer_until: new Date(until).toISOString(),
    }),
    async (_, ttl) => sent.push([now, ttl]),
    () => now,
    async (d) => {
      now += d;
    },
  );
  return sent;
}
test("três lembretes com validade limitada ao prazo restante", async () =>
  assert.deepEqual(await run(), [
    [15000, 45],
    [31000, 29],
    [46000, 14],
  ]));
for (const status of ["accepted", "rejected", "cancelled", "on_the_way"])
  test("interrompe após " + status, async () =>
    assert.deepEqual(await run(status), [[15000, 45]]),
  );
test("não repete reservas ou corridas expiradas", async () => {
  assert.deepEqual(await run("pending", 13000), []);
  assert.deepEqual(await run("pending", 60000, "scheduled"), []);
});
function worker() {
  const notices = [],
    handlers = {},
    writes = [];
  const self = {
    addEventListener: (name, fn) => (handlers[name] = fn),
    registration: {
      showNotification: async (title, v) => notices.push([title, v]),
    },
    clients: { matchAll: async () => [] },
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self,
    Response,
    caches: {
      open: async () => ({
        put: async (url, resp) => writes.push([url, await resp.json()]),
      }),
    },
  });
  return {
    notices,
    writes,
    async push(v) {
      let work;
      handlers.push({
        data: { json: () => v },
        waitUntil: (p) => {
          work = p;
        },
      });
      await work;
    },
  };
}
test("service worker registra a hora após exibir o teste", async () => {
  const w = worker();
  await w.push({
    test: true,
    url: "#motorista",
    urgent: true,
    expires: Date.now() + 60000,
  });
  assert.equal(w.writes[0][0], "/push-test-receipt");
  assert.ok(w.writes[0][1].time <= Date.now());
  assert.equal(w.notices[0][1].silent, false);
});
test("lembrete reaproveita a notificação e pede novo som e vibração", async () => {
  const w = worker(),
    msg = {
      offer: "a",
      url: "#motorista",
      urgent: true,
      expires: Date.now() + 30000,
    };
  await w.push(msg);
  await w.push(msg);
  await w.push({ ...msg, expires: 1 });
  assert.equal(w.notices.length, 2);
  assert.ok(
    w.notices.every(
      ([, v]) =>
        v.tag === "corrida-a" &&
        v.renotify &&
        v.requireInteraction &&
        v.vibrate.length === 9,
    ),
  );
});
