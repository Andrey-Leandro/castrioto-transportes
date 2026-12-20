import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/functions/api.mjs";
process.env.VITE_SUPABASE_URL = "https://mock.supabase.co";
process.env.SUPABASE_SECRET_KEY = "test";
process.env.ORS_API_KEY = "test";
let driver = "offline",
  distance = 2300,
  saved = null;
const js = (data) => Response.json(data);
globalThis.fetch = async (url, init) => {
  const path = new URL(url).pathname.split("/").pop();
  if (path === "consume_request") return js(true);
  if (path === "rides") {
    if (init.method === "POST") {
      saved = JSON.parse(init.body);
      return js({
        id: "test",
        status: "pending",
        estimated_price: saved.estimated_price,
      });
    }
    return js([]);
  }
  if (path === "drivers")
    return js({ status: driver, id: "driver", max_pickup_km: 10 });
  if (path === "driver_locations")
    return js([
      {
        latitude: -23.5,
        longitude: -46.8,
        accuracy_m: 10,
        updated_at: new Date().toISOString(),
      },
    ]);
  if (path === "geojson")
    return js({
      features: [
        {
          properties: { summary: { distance, duration: 600 } },
          geometry: { coordinates: [] },
        },
      ],
    });
  if (path === "fixed_fares")
    return js([
      {
        destination: "Lapa",
        id: "f",
        active: true,
        origin: "Alphaville",
        price: 90,
      },
    ]);
  if (path === "settings")
    return js([
      { key: "payment_methods", value: ["pix"] },
      { key: "daily_rates", value: { full_day_hours: 10 } },
    ]);
  return js(false);
};
const order = {
  token: "a".repeat(64),
  name: "Ana",
  phone: "11999999999",
  people: 1,
  service: "Corrida",
  a: [-46.85, -23.5],
  b: [-46.7, -23.54],
  from: "Alphaville",
  to: "Lapa",
  fare: "f",
  alpha: true,
  op: "order",
  now: true,
  pay: "pix",
  estimated_price: 1,
};
async function call(x) {
  return (
    await handler(
      new Request("https://example.org", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...order, ...x }),
      }),
      { ip: "127.0.0.1" },
    )
  ).json();
}
test("indisponível não aceita imediata", async () =>
  assert.match((await call({})).error, /indisponível/));
test("agendamento offline permanece pendente", async () => {
  const r = await call({ now: false, date: "2099-01-01T15:00:00Z" });
  assert.equal(r.status, "pending");
  assert.equal(saved.estimated_price, 90);
  assert.notEqual(saved.ticket_hash, order.token);
});
test("motorista disponível permite imediata próxima", async () => {
  driver = "available";
  const r = await call({});
  assert.equal(r.status, "pending");
  assert.equal(saved.pickup_minutes, 10);
});
test("bloqueia raio excedido", async () => {
  driver = "available";
  distance = 12500;
  assert.match((await call({})).error, /raio/);
});
