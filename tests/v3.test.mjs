import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { waze, point, pixPayload, needsPix } from "../src/trip.mjs";
import { route } from "../netlify/lib/maps.mjs";
import QRCode from "../src/vendor/qr.mjs";
import { valid } from "../netlify/lib/notify.mjs";
process.env.ORS_API_KEY = "test";
const sample = {
  origin_lat: -23.54,
  origin_lng: -46.91,
  destination_lat: -23.5,
  destination_lng: -46.81,
};
test("Waze envia latitude antes da longitude e muda o alvo", () => {
  for (const [stage, ll] of [
    ["origin", "-23.54,-46.91"],
    ["destination", "-23.5,-46.81"],
  ]) {
    const u = new URL(waze(sample, stage));
    assert.equal(u.origin, "https://www.waze.com");
    assert.equal(u.searchParams.get("ll"), ll);
    assert.equal(u.searchParams.get("navigate"), "yes");
  }
  assert.deepEqual(point(sample, "origin"), [-46.91, -23.54]);
});
test("Waze usa a busca por endereço quando o agendamento não tem coordenadas", () => {
  const address = "Rua São João, 54 & Praça";
  const u = new URL(waze({ origin_address: address }, "origin"));
  assert.equal(u.searchParams.get("q"), address);
  assert.equal(u.searchParams.has("ll"), false);
});
const id = "11223344-5566-7788-9900-112233445566";
test("Pix tem valor exato, chave e referência da corrida", () => {
  const data = pixPayload(id, 35);
  assert.ok(data.includes("0124teteucastrioto@gmail.com"));
  assert.ok(data.includes("540535.00"));
  assert.ok(data.endsWith("05201122334455667788990063044C44"));
  const q = new QRCode(0, 0);
  q.addData(data);
  q.make();
  assert.equal(q.getModuleCount(), 53);
});
test("Pix recusa preços inválidos", () => {
  for (const v of [0, null, -20, 0.005, "trinta", Infinity])
    assert.throws(() => pixPayload(id, v));
});
test("aviso do cliente não confirma Pix e pedido pendente não cobra", () => {
  const r = { pix_required: true, status: "pending" };
  assert.equal(needsPix(r), false);
  r.status = "arrived";
  r.pix_reported_at = "agora";
  assert.equal(needsPix(r), true);
  r.pix_confirmed_at = "ok";
  assert.equal(needsPix(r), false);
});
test("rota interna tenta geometria se o guia falhar e remove elevação", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { instructions } = JSON.parse(init.body);
    calls.push(instructions);
    return instructions
      ? new Response(null, { status: 400 })
      : Response.json({
          features: [
            {
              geometry: {
                coordinates: [
                  [-46, -23, 120],
                  [-46.01, -23, 130],
                ],
              },
              properties: { summary: { distance: 1200, duration: 160 } },
            },
          ],
        });
  });
  const v = await route(
    [
      [-46, -23],
      [-46.01, -23],
    ],
    true,
  );
  assert.deepEqual(calls, [true, false]);
  assert.deepEqual(v.path, [
    [-46, -23],
    [-46.01, -23],
  ]);
  assert.equal(v.min, 3);
});
test("notificação urgente do service worker e clique para o motorista", async () => {
  let handlers = {},
    notice,
    opened;
  const self = {
    addEventListener: (type, fn) => (handlers[type] = fn),
    registration: { showNotification: (title, p) => (notice = p) },
    clients: { matchAll: async () => [], openWindow: (url) => (opened = url) },
  };
  vm.runInNewContext(
    readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"),
    { self, URL },
  );
  const waitUntil = (p) => p;
  handlers.push({
    data: {
      json: () => ({
        text: "Nova corrida",
        urgent: true,
        expires: Date.now() + 60000,
        url: "#motorista",
      }),
    },
    waitUntil,
  });
  assert.equal(notice.silent, false);
  assert.ok(notice.vibrate.length > 3);
  let click;
  handlers.notificationclick({
    notification: { ...notice, close() {} },
    waitUntil: (p) => (click = p),
  });
  await click;
  assert.equal(opened, "/#motorista");
});
test("cadastro de alerta aceita endpoint Android e rejeita origem alheia", () => {
  const keys = { auth: "test", p256dh: "test" };
  assert.equal(
    valid({ endpoint: "https://fcm.googleapis.com/fcm/send/test", keys }),
    true,
  );
  assert.equal(valid({ endpoint: "https://example.org/", keys }), false);
});
