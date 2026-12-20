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
          geometry: {
            coordinates: [
              [-46.85, -23.5],
              [-46.7, -23.54],
            ],
          },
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

test("Rua Catarina e Shopping Tamboré consultam endereços sem pedir rota", async (t) => {
  const fetchBase = globalThis.fetch;
  let searches = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const u = new URL(url);
    if (u.hostname !== "api.heigit.org") return fetchBase(url, opts);
    assert.equal(u.pathname, "/photon/v1/api");
    assert.equal(u.searchParams.get("countrycode"), "BR");
    assert.equal(u.searchParams.get("lon"), "-46.91");
    assert.equal(opts.headers.Authorization, "test");
    searches++;
    const name = u.searchParams.get("q");
    const feature = (properties, coordinates) => ({
      properties: { countrycode: "BR", ...properties },
      geometry: { coordinates },
    });
    const street = {
      street: "Rua Catarina",
      city: "Jandira",
      district: "Vila Ercília",
    };
    const point = [-46.91, -23.52];
    const f = feature({ ...street, housenumber: "54" }, point);
    return js({
      features:
        name === "Shopping Tamboré"
          ? [feature({ name, city: "Barueri" }, point)]
          : [
              feature(street, point),
              f,
              f,
              feature(street, [300, 90]),
              feature({ ...street, housenumber: "56" }, point),
            ],
    });
  });
  const result = await call({
    op: "search",
    query: "Rua Catarina",
    near: [-46.91, -23.52],
  });
  assert.equal(result.length, 3);
  assert.equal(result[0].street, true);
  assert.equal(result[1].label, "Rua Catarina, 54, Vila Ercília, Jandira");
  assert.equal(result[1].street, false);
  assert.match(result[2].label, /56/);
  assert.equal(
    (
      await call({
        op: "search",
        query: "Shopping Tamboré",
        near: [-46.91, -23.52],
      })
    )[0].label,
    "Shopping Tamboré, Barueri",
  );
  assert.equal(searches, 2);
});
test("falhas de busca não indicam falha de rota", async (t) => {
  const base = globalThis.fetch;
  let status = 403;
  t.mock.method(globalThis, "fetch", async (url, opts) =>
    new URL(url).hostname === "api.heigit.org"
      ? new Response(null, { status })
      : base(url, opts),
  );
  for (status of [403, 429, 500]) {
    const { error } = await call({ op: "search", query: "Rua Horizonte" });
    assert.match(error, /endereços|Busca/);
    assert.doesNotMatch(error, /rota/i);
  }
});
test("localização por GPS usa latitude e longitude na ordem correta", async (t) => {
  const base = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const u = new URL(url);
    if (u.hostname !== "api.heigit.org") return base(url, opts);
    assert.equal(u.pathname, "/photon/v1/reverse");
    assert.equal(u.searchParams.get("lat"), "-23.5");
    return js({
      features: [
        {
          properties: { countrycode: "BR", street: "Rua A", city: "Barueri" },
          geometry: { coordinates: [-46.85, -23.5] },
        },
      ],
    });
  });
  assert.equal(
    (await call({ op: "reverse", point: [-46.85, -23.5] })).label,
    "Rua A, Barueri",
  );
});
test("a interface recebe a identificação da API 2.2", async () => {
  assert.equal((await call({ op: "info" })).apiVersion, "2.2.0");
});

test("falha no GPS não bloqueia info, orçamento nem agendamento", async (t) => {
  const base = globalThis.fetch;
  driver = "available";
  distance = 1500;
  let rpc = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const u = new URL(url);
    if (u.pathname.endsWith("get_driver_availability")) {
      rpc++;
      return Response.json({ code: "42501" }, { status: 400 });
    }
    if (u.pathname.endsWith("driver_locations"))
      return Response.json({ code: "42501" }, { status: 403 });
    return base(url, opts);
  });
  const info = await call({ op: "info" });
  assert.equal(info.online, false);
  assert.equal(info.unknown, true);
  assert.deepEqual(info.settings.payment_methods, ["pix"]);
  const q = await call({ op: "quote", now: false });
  assert.equal(q.route.km, 1.5);
  const savedRide = await call({ now: false, date: "2099-01-01T15:00:00Z" });
  assert.equal(savedRide.status, "pending");
  assert.equal(saved.ride_type, "scheduled");
  assert.ok((await call({ now: true })).error);
  assert.equal(rpc, 0);
});
test("disponibilidade exige GPS recente e preciso e não expõe a posição", async (t) => {
  const base = globalThis.fetch;
  driver = "available";
  let age = 90001,
    accuracy = 10;
  t.mock.method(globalThis, "fetch", async (url, opts) =>
    new URL(url).pathname.endsWith("driver_locations")
      ? js([
          {
            latitude: -23.5,
            longitude: -46.8,
            accuracy_m: accuracy,
            updated_at: new Date(Date.now() - age).toISOString(),
          },
        ])
      : base(url, opts),
  );
  assert.equal((await call({ op: "available" })).online, false);
  age = 100;
  accuracy = 101;
  assert.equal((await call({ op: "available" })).online, false);
  accuracy = 25;
  const state = await call({ op: "available" });
  assert.equal(state.online, true);
  assert.deepEqual(Object.keys(state).sort(), ["online", "server", "unknown"]);
  driver = "offline";
  assert.equal((await call({ op: "available" })).online, false);
});
test("Mateus ocupado pode aceitar somente uma próxima corrida", async (t) => {
  const base = globalThis.fetch;
  let queue = false;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const u = new URL(url);
    if (u.pathname.endsWith("drivers"))
      return js({
        id: "d",
        status: "busy",
        accept_next: true,
        max_pickup_km: 10,
      });
    if (u.pathname.endsWith("rides"))
      return js(
        u.searchParams.has("queued")
          ? queue
            ? [{ id: "next" }]
            : []
          : [{ destination_lng: -46.81, destination_lat: -23.51 }],
      );
    return base(url, opts);
  });
  assert.equal((await call({ op: "available" })).online, true);
  queue = true;
  assert.equal((await call({ op: "available" })).online, false);
});
test("reserva vencida é recusada pelo servidor", async () => {
  assert.match(
    (await call({ now: false, date: "2020-01-01T15:00:00Z" })).error,
    /futuro/,
  );
});
