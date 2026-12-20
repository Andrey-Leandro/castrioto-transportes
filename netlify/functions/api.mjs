import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { check, price, validate, coords } from "../lib/rules.mjs";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function data(q) {
  let { data, error } = await q;
  if (error) {
    if (error.code === "P0001") throw new Error(error.message);
    throw new Error("Verifique a configuração do banco e o SQL 008.");
  }
  return data;
}
const env = process.env;
async function ors(path, body) {
  try {
    const r = await fetch("https://api.openrouteservice.org/" + path, {
      headers: {
        Authorization: env.ORS_API_KEY,
        "Content-Type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5500),
    });
    if (r.ok) return await r.json();
  } catch {}
  throw new Error(
    "Rota indisponível. Ajuste os pontos ou agende para orçamento.",
  );
}
async function route(points) {
  check(points.every(coords), "Marque os pontos no mapa.");
  let r = (
    await ors("v2/directions/driving-car/geojson", {
      coordinates: points,
      instructions: false,
      radiuses: points.map(() => 350),
    })
  ).features[0];
  return {
    km: r.properties.summary.distance / 1000,
    min: Math.ceil(r.properties.summary.duration / 60),
    path: r.geometry.coordinates,
  };
}
async function pickup(db, d, a) {
  const l = await data(
    db.from("driver_locations").select("*").eq("driver_id", d.id).maybeSingle(),
  );
  check(
    d.status === "available" &&
      l &&
      Date.parse(l.updated_at) > Date.now() - 90000 &&
      l.accuracy_m != null &&
      l.accuracy_m <= 100,
    "Motorista indisponível. Selecione agendamento.",
  );
  const r = await route([[l.longitude, l.latitude], a]);
  check(
    r.km <= Number(d.max_pickup_km),
    "Fora do raio de busca. Você pode agendar.",
  );
  return { pickup_minutes: r.min, gps_checked_at: l.updated_at };
}
export default async function handler(req, ctx) {
  try {
    check(
      req.method === "POST" &&
        req.headers.get("content-type")?.startsWith("application/json"),
      "Requisição inválida.",
    );
    const body = await req.text();
    check(body.length < 6000);
    const x = JSON.parse(body);
    check(
      env.SUPABASE_SECRET_KEY && env.VITE_SUPABASE_URL,
      "Configure o Netlify para receber pedidos.",
    );
    const db = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const limit = async (key, n, sec) =>
      check(
        await data(
          db.rpc("consume_request", {
            p_key: hash(key),
            p_limit: n,
            p_seconds: sec,
          }),
        ),
        "Muitas tentativas. Aguarde um pouco.",
      );
    const ip = ctx.ip || "local";
    await limit(ip, 100, 60);
    if (x.op === "track" || x.op === "order") {
      check(/^[a-f0-9]{64}$/.test(x.token));
      let ticket = await data(
        db
          .from("rides")
          .select(
            "id,status,scheduled_at,estimated_price,final_price,payment_status,rejection_reason,service,created_at,ride_type",
          )
          .eq("ticket_hash", hash(x.token))
          .maybeSingle(),
      );
      if (ticket) return reply(ticket);
      check(x.op !== "track", "Link não encontrado.");
    }
    if (x.op === "available")
      return reply({
        online:
          !!env.ORS_API_KEY &&
          (await data(db.rpc("get_driver_availability"))).available,
      });
    if (x.op === "search") {
      await limit(ip + "geo", 18, 60);
      check(
        typeof x.query === "string" &&
          x.query.length >= 4 &&
          x.query.length <= 250,
      );
      const r = await ors(
        "geocode/search?boundary.country=BR&size=4&focus.point.lat=-23.5&focus.point.lon=-46.85&text=" +
          encodeURIComponent(x.query),
      );
      return reply(
        r.features.map((f) => ({
          label: f.properties.label,
          point: f.geometry.coordinates,
        })),
      );
    }
    const d = await data(
      db
        .from("drivers")
        .select(
          "id,user_id,display_name,bio,avatar_url,status,max_pickup_km,vehicle_model,vehicle_year,vehicle_color",
        )
        .single(),
    );
    if (x.op === "refresh") {
      const {
        data: { user },
      } = await db.auth.getUser(
        req.headers.get("Authorization")?.slice(7) || "",
      );
      check(user && user.id === d.user_id, "Login necessário.");
      const ride = await data(
        db
          .from("rides")
          .select("*")
          .eq("driver_id", d.id)
          .eq("id", x.id)
          .eq("status", "pending")
          .eq("ride_type", "immediate")
          .single(),
      );
      await data(
        db
          .from("rides")
          .update(await pickup(db, d, [ride.origin_lng, ride.origin_lat]))
          .eq("id", ride.id),
      );
      return reply({ ok: true });
    }
    const settings = Object.fromEntries(
      (
        await data(
          db
            .from("settings")
            .select("*")
            .in("key", [
              "company",
              "pricing",
              "daily_rates",
              "payment_methods",
            ]),
        )
      ).map((s) => [s.key, s.value]),
    );
    const fares = await data(
      db
        .from("fixed_fares")
        .select("*")
        .eq("active", true)
        .order("destination"),
    );
    if (x.op === "info") {
      const {
        display_name,
        bio,
        avatar_url,
        vehicle_model,
        vehicle_year,
        vehicle_color,
      } = d;
      return reply({
        settings,
        fares,
        driver: {
          display_name,
          bio: bio?.replace("seguranca", "segurança"),
          avatar_url,
          vehicle_model,
          vehicle_year,
          vehicle_color,
        },
        online:
          !!env.ORS_API_KEY &&
          (await data(db.rpc("get_driver_availability"))).available,
      });
    }
    check(["order", "quote"].includes(x.op));
    await limit(ip + "routes", 12, 60);
    if (x.now) await limit(ip + "pickup", 8, 300);
    if (x.op === "order") {
      validate(x);
      check(settings.payment_methods.includes(x.pay));
      await limit(ip + "orders", 6, 600);
      await limit("tel" + x.phone, 4, 600);
    }
    let r = null,
      extra = {};
    if (coords(x.a) && coords(x.b)) {
      try {
        r = await route(
          x.service === "Viagem por km" ? [x.a, x.b, x.a] : [x.a, x.b],
        );
      } catch (e) {
        if (x.now || x.op === "quote") throw e;
      }
    }
    if (x.now) {
      check(r, "Localize os dois endereços no mapa.");
      extra = await pickup(db, d, x.a);
    }
    const value = price(x, settings, fares, r?.km);
    if (x.op === "quote") return reply({ price: value, route: r });
    const day = settings.daily_rates;
    const mins =
      x.service === "Diária"
        ? day.full_day_hours * 60
        : x.service === "Meia diária"
          ? day.half_day_hours * 60
          : r?.min || 60;
    const fare = fares.find((f) => f.id === x.fare);
    const row = {
      ...extra,
      driver_id: d.id,
      ticket_hash: hash(x.token),
      customer_name: x.name.trim(),
      customer_phone: x.phone,
      ride_type: x.now ? "immediate" : "scheduled",
      scheduled_at: x.now ? null : x.date,
      passengers: x.people,
      service: x.service,
      payment_method: x.pay,
      origin_address: x.from,
      destination_address: x.to,
      estimated_price: value,
      distance_km: r?.km,
      estimated_minutes: mins,
      notes: [
        x.alpha ? "Saída de Alphaville" : "Outra origem",
        fare?.destination,
        x.note?.slice(0, 400),
      ]
        .filter(Boolean)
        .join(" · "),
    };
    if (coords(x.a)) [row.origin_lng, row.origin_lat] = x.a;
    if (coords(x.b)) [row.destination_lng, row.destination_lat] = x.b;
    return reply(
      await data(
        db
          .from("rides")
          .insert(row)
          .select("id,status,estimated_price")
          .single(),
      ),
    );
  } catch (e) {
    return reply(
      {
        error:
          e instanceof TypeError || e instanceof SyntaxError
            ? "Não foi possível processar a solicitação."
            : e.message,
      },
      400,
    );
  }
}
