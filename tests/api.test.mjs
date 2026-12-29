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
      { key: "pricing", value: { price_per_km: 2 } },
    ]);
  return js(false);
};
const order = {
  token: "a".repeat(64),
  name: "Ana",
  cpf: "52998224725",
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
test("a interface recebe a identificação da API 3.2", async () => {
  assert.equal((await call({ op: "info" })).apiVersion, "3.4.0");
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
test("aviso de Pix usa o hash do pedido e não marca pagamento", async (t) => {
  const base = globalThis.fetch;
  let args;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (new URL(url).pathname.endsWith("report_pix")) {
      args = JSON.parse(opts.body);
      return js("driver");
    }
    return base(url, opts);
  });
  assert.equal((await call({ op: "reportPix", amount: 35 })).ok, true);
  assert.deepEqual(Object.keys(args).sort(), ["p_amount", "p_hash"]);
  assert.notEqual(args.p_hash, order.token);
  assert.equal(args.p_amount, 35);
});
test("aceite revalida a distância mesmo se GPS já tinha sido validado", async (t) => {
  const base = globalThis.fetch;
  let updated = false,
    routeCalled = false,
    missing = false;
  distance = 2300;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const u = new URL(url);
    if (u.pathname.endsWith("user")) return js({ id: "owner" });
    if (u.pathname.endsWith("drivers"))
      return js({ id: "d", status: "available", user_id: "owner", max_pickup_km:10 });
    if (u.pathname.endsWith("rides")) {
      if (opts.method === "PATCH") {
        updated = true;
        return js(missing ? [] : [{id:"r",status:"pending"}]);
      }
      return js({
        id: "r",
        queued: false, origin_lat:-23.5, origin_lng:-46.81,
        gps_checked_at: new Date().toISOString(),
      });
    }
    if (u.hostname === "api.heigit.org") routeCalled = true;
    return base(url, opts);
  });
  const result = await handler(
    new Request("https://example.org", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer fake",
      },
      body: JSON.stringify({ op: "refresh", id: "r" }),
    }),
    { ip: "127.0.0.1" },
  );
  assert.equal((await result.json()).ok, true);
  assert.ok(updated);
  assert.equal(routeCalled, true);
  updated = false;
  distance = 11000;
  const denied = await handler(new Request("https://example.org", {
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer fake"},
    body:JSON.stringify({op:"refresh",id:"r"}),
  }),{ip:"127.0.0.1"});
  assert.match((await denied.json()).error,/raio/);
  assert.equal(updated,false);
  distance = 2300;
  missing = true;
  const race = await handler(new Request("https://example.org", {
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer fake"},
    body:JSON.stringify({op:"refresh",id:"r"}),
  }),{ip:"127.0.0.1"});
  assert.match((await race.json()).error,/Pedido já atualizado/);
});

test("passageiro vê o trajeto até o embarque e depois até o destino", async (t) => {
  const base = globalThis.fetch;
  let pair,
    stale = false;
  const ride = {
    id: "1",
    driver_id: "d",
    status: "pending",
    queued: false,
    origin_lng: -46.87,
    origin_lat: -23.52,
    destination_lng: -46.9,
    destination_lat: -23.6,
  };
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const u = new URL(url);
    if (u.pathname.endsWith("rides")) return js([ride]);
    if (u.pathname.endsWith("driver_locations") && stale)
      return js([
        {
          latitude: -23.5,
          longitude: -46.8,
          accuracy_m: 5,
          updated_at: new Date(Date.now() - 50000).toISOString(),
        },
      ]);
    if (u.pathname.endsWith("geojson"))
      pair = JSON.parse(opts.body).coordinates;
    return base(url, opts);
  });
  const info = () => call({ op: "track" });
  const path = () => call({ op: "trackPath" });
  assert.equal((await info()).position, undefined);
  await path();
  assert.deepEqual(pair, [
    [-46.87, -23.52],
    [-46.9, -23.6],
  ]);
  ride.status = "on_the_way";
  assert.deepEqual((await info()).position, [-46.8, -23.5]);
  await path();
  assert.deepEqual(pair, [
    [-46.8, -23.5],
    [-46.87, -23.52],
  ]);
  ride.status = "in_progress";
  await path();
  assert.deepEqual(pair, [
    [-46.8, -23.5],
    [-46.9, -23.6],
  ]);
  stale = true;
  assert.equal((await info()).position, undefined);
  assert.equal((await path()).path, null);
  stale = false;
  ride.status = "completed";
  assert.equal((await info()).position, undefined);
  assert.equal((await path()).path, null);
  ride.status = "accepted";
  ride.queued = true;
  assert.equal((await info()).position, undefined);
});
test("trajeto do passageiro exige link válido", async () => {
  assert.ok((await call({ op: "trackPath", token: "inválido" })).error);
  assert.match((await call({ op: "trackPath" })).error, /Link/);
});

test("ON sem GPS recente aceita oferta pendente, sem inventar distância", async (t) => {
  driver = "available";
  distance = 1500;
  const base = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, opts) =>
    new URL(url).pathname.endsWith("driver_locations")
      ? js([])
      : base(url, opts),
  );
  const info = await call({ op: "available" });
  assert.equal(info.standby, true);
  assert.equal(info.online, false);
  assert.equal((await call({})).status, "pending");
  assert.equal(saved.gps_checked_at, null);
  assert.equal(saved.pickup_minutes, 0);
  driver = "offline";
  assert.ok((await call({})).error);
});
test("oferta sem GPS não libera aceite fora do raio e atualiza tempo dentro do raio", async (t) => {
  const base = globalThis.fetch;
  let patch = null,
    fix = false;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const path = new URL(url).pathname.split("/").pop();
    if (path === "user") return js({ id: "owner" });
    if (path === "drivers")
      return js({
        id: "d",
        user_id: "owner",
        status: "available",
        max_pickup_km: 10,
      });
    if (path === "driver_locations" && !fix) return js([]);
    if (path === "rides") {
      if (opts.method === "PATCH") {
        patch = JSON.parse(opts.body);
        return js([{id:"r",status:"pending"}]);
      }
      return js({
        id: "r",
        queued: false,
        origin_lat: -23.5,
        origin_lng: -46.81,
        gps_checked_at: null,
      });
    }
    return base(url, opts);
  });
  const refresh = async () =>
    (
      await handler(
        new Request("https://example.org", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer fake",
          },
          body: JSON.stringify({ op: "refresh", id: "r" }),
        }),
        { ip: "127.0.0.1" },
      )
    ).json();
  assert.match((await refresh()).error, /GPS/);
  fix = true;
  distance = 12500;
  assert.match((await refresh()).error, /raio/);
  assert.equal(patch, null);
  distance = 4000;
  assert.ok((await refresh()).ok);
  assert.equal(patch.pickup_minutes, 10);
  assert.ok(patch.gps_checked_at);
});
test("Guarulhos agendado por texto usa tarifa ativa do banco e detecta alteração antes de gravar", async (t) => {
  const base = globalThis.fetch;
  let amount = 130;
  t.mock.method(globalThis, "fetch", async (url, opts) =>
    new URL(url).pathname.endsWith("fixed_fares")
      ? js([
          {
            id: "gru",
            destination: "Aeroporto de Guarulhos (GRU)",
            origin: "Alphaville",
            active: true,
            price: amount,
          },
        ])
      : base(url, opts),
  );
  const x = {
    a: null,
    b: null,
    now: false,
    date: "2099-01-01T15:00:00Z",
    to: "Aeroporto Internacional de Guarulhos",
    fare: "f",
    expectedPrice: 130,
  };
  assert.equal((await call(x)).estimated_price, undefined);
  assert.equal(saved.estimated_price, 130);
  assert.equal(saved.payment_method, "pix");
  amount = 145;
  assert.equal((await call(x)).status, "pending");
  assert.equal(saved.estimated_price, 145);
  assert.equal((await call({ ...x, expectedPrice: 145 })).status, "pending");
  assert.equal(saved.estimated_price, 145);
  assert.equal(
    (await call({ ...x, from: "Jandira", expectedPrice: null }))
      .estimated_price,
    undefined,
  );
  assert.equal(saved.estimated_price, null);
});
test("Rua Olga com motorista no embarque não exige segunda rota e não cobra tarifa de Alphaville", async (t) => {
  driver = "available";
  const base = globalThis.fetch;
  let routes = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (new URL(url).pathname.endsWith("geojson")) routes++;
    return base(url, opts);
  });
  distance = 4000;
  const x = {from:"Rua Olga, Parque dos Camargos", a:[-46.80001,-23.5]};
  const q = await call({...x,op:"quote"});
  assert.equal(q.pickup,0);
  assert.equal(q.price,undefined);
  assert.equal(routes,1);
  assert.equal((await call({...x,expectedPrice:8})).status,"pending");
  assert.equal(routes,2);
  assert.equal(saved.estimated_price,8);
});
test("diferencia problemas de embarque e destino e limita tentativas", async (t) => {
  driver = "available";
  const base = globalThis.fetch;
  let count = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (new URL(url).pathname.endsWith("geojson") && ++count !== 3)
      return js({features:[]});
    return base(url, opts);
  });
  assert.match((await call({op:"quote"})).error,/entre embarque e destino/);
  assert.equal(count,2);
  assert.match((await call({op:"quote"})).error,/motorista até o embarque/);
  assert.equal(count,5);
});
test("recupera a rota pelos trechos após resposta vazia",async(t)=>{
  const base = globalThis.fetch;
  let count=0;
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    if(!new URL(url).pathname.endsWith("geojson")) return base(url,opts);
    if(++count===1) return js({features:[]});
    return js({features:[{geometry:{coordinates:[order.a,order.b]},properties:{segments:[{distance:2300,duration:125}]}}]});
  });
  const q=await call({op:"quote",now:false});
  assert.equal(q.route.km,2.3);
  assert.equal(q.route.min,3);
  assert.equal(count,2);
});

test("CPF obrigatório e dados privados não vazam no envio ou orçamento", async () => {
  driver = "offline";
  const x = { now: false, date: "2099-01-01T15:00:00Z" };
  assert.match((await call({...x,cpf:""})).error,/CPF/);
  assert.match((await call({...x,cpf:"11111111111"})).error,/CPF/);
  const response = await call({...x,cpf:"529.982.247-25",from:"Alphaville, Nº 123", to:"Lapa, Nº 456"});
  assert.equal(response.status,"pending");
  assert.equal(response.estimated_price,undefined);
  assert.equal(response.customer_cpf,undefined);
  assert.equal(saved.customer_cpf,"52998224725");
  assert.equal(saved.origin_address,"Alphaville, Nº 123");
  assert.equal(saved.destination_address,"Lapa, Nº 456");
  const info = await call({op:"info"});
  assert.equal(info.fares,undefined);
  assert.equal(info.settings.pricing,undefined);
  assert.equal(info.settings.daily_rates.full_day_price,undefined);
  assert.equal((await call({op:"quote",now:false})).price,undefined);
});
