import { enqueue } from "../lib/repeat.mjs";
export const apiVersion = "3.4.0";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { check, price, validate, coords, validCpf } from "../lib/rules.mjs";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function data(q) {
  let { data, error } = await q;
  if (error) {
    console.warn("Supabase", error.code || "sem código");
    if (error.code === "P0001") throw new Error(error.message);
    throw new Error("Confira a conexão e a atualização SQL 010.");
  }
  return data;
}
const env = process.env;
import { route, suggest, infer, reverse } from "../lib/maps.mjs";
import { notify, key, valid } from "../lib/notify.mjs";
async function auth(db, req, d) {
  const {
    data: { user },
  } = await db.auth.getUser(req.headers.get("Authorization")?.slice(7) || "");
  check(user && user.id === d.user_id, "Entre como motorista.");
}
// Mesmo critério de can_offer (009). Nenhuma coordenada sai na resposta pública.
async function pickupOrigin(db, d) {
  if (
    d.status !== "available" &&
    !(d.status === "busy" && d.accept_next === true)
  )
    return null;
  const l = await data(
    db
      .from("driver_locations")
      .select("longitude,latitude,updated_at,accuracy_m")
      .eq("driver_id", d.id)
      .maybeSingle(),
  );
  const age = Date.now() - Date.parse(l?.updated_at);
  if (
    !l ||
    !(age >= -5000 && age < 90000) ||
    l.accuracy_m == null ||
    !(l.accuracy_m >= 0 && l.accuracy_m <= 100) ||
    !coords([l.longitude, l.latitude])
  )
    return null;
  let start = [l.longitude, l.latitude];
  if (d.status === "busy") {
    const [active, queued] = await Promise.all([
      data(
        db
          .from("rides")
          .select("destination_lng,destination_lat")
          .eq("driver_id", d.id)
          .eq("status", "in_progress")
          .maybeSingle(),
      ),
      data(
        db
          .from("rides")
          .select("id")
          .eq("driver_id", d.id)
          .eq("status", "accepted")
          .eq("queued", true)
          .maybeSingle(),
      ),
    ]);
    if (
      !active ||
      queued ||
      !coords([active.destination_lng, active.destination_lat])
    )
      return null;
    start = [active.destination_lng, active.destination_lat];
  }
  return { start, checked: l.updated_at };
}
async function availability(db, d) {
  if (!env.ORS_API_KEY?.trim()) return { online: false, unknown: true };
  try {
    const origin = await pickupOrigin(db, d);
    return !origin && d.status === "available"
      ? { online: false, standby: true, unknown: false }
      : { online: !!origin, unknown: false };
  } catch {
    console.warn("Falha ao consultar GPS ou fila");
    return { online: false, unknown: true };
  }
}
async function pickup(db, d, a, knownOrigin) {
  const origin = knownOrigin ?? await pickupOrigin(db, d);
  if (!origin && d.status === "available")
    return { gps_checked_at: null, pickup_minutes: 0 };
  check(origin, "Motorista indisponível. Selecione agendamento.");
  const { start, checked } = origin;
  // GPS no mesmo local pode gerar um trajeto de um único ponto.
  const meters = 111320 * Math.hypot(
    (start[0] - a[0]) * Math.cos(a[1] * Math.PI / 180),
    start[1] - a[1],
  );
  if (meters <= Math.min(15, Number(d.max_pickup_km) * 1000))
    return { pickup_minutes: 0, gps_checked_at: checked };
  const r = await route([start, a]).catch((error) => {
    if (!error.message.startsWith("Trajeto não encontrado")) throw error;
    throw Error("Não foi possível traçar o caminho do motorista até o embarque. Tente de novo em instantes.");
  });
  check(
    r.km <= Number(d.max_pickup_km),
    "Fora do raio de busca. Você pode agendar.",
  );
  return { pickup_minutes: r.min, gps_checked_at: checked };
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
    if (x.op === "reportPix") {
      check(/^[a-f0-9]{64}$/.test(x.token) && Number(x.amount) > 0);
      await limit(ip + "pix", 8, 60);
      const driver = await data(
        db.rpc("report_pix", {
          p_hash: hash(x.token),
          p_amount: Number(x.amount),
        }),
      );
      if (driver)
        await notify(
          db,
          "driver_id",
          driver,
          "Pix informado. Confira o extrato antes de liberar a viagem.",
        ).catch(() => {});
      else throw Error("Confira o estado do pedido. Não repita o pagamento.");
      return reply({ ok: true });
    }
    if (["track", "trackPath", "order"].includes(x.op)) {
      check(/^[a-f0-9]{64}$/.test(x.token));
      let ticket = await data(
        db
          .from("rides")
          .select(
            "id,status,scheduled_at,estimated_price,final_price,payment_method,pix_required,pix_reported_at,pix_confirmed_at,payment_status,rejection_reason,service,created_at,ride_type,queued,eta_at,offer_until,driver_id,pickup_minutes,origin_address,destination_address,origin_lat,origin_lng,destination_lat,destination_lng",
          )
          .eq("ticket_hash", hash(x.token))
          .maybeSingle(),
      );
      if (ticket) {
        const { driver_id, ...v } = ticket;
        if (
          !v.queued &&
          ["on_the_way", "arrived", "in_progress"].includes(v.status)
        ) {
          const l = await data(
            db
              .from("driver_locations")
              .select("latitude,longitude,updated_at,accuracy_m")
              .eq("driver_id", driver_id)
              .maybeSingle(),
          ).catch(() => null);
          if (
            l &&
            Date.parse(l.updated_at) > Date.now() - 45000 &&
            Date.parse(l.updated_at) <= Date.now() + 5000 &&
            l.accuracy_m != null &&
            l.accuracy_m >= 0 &&
            l.accuracy_m <= 100 &&
            coords([l.longitude, l.latitude])
          ) {
            v.position = [l.longitude, l.latitude];
            v.positionAt = l.updated_at;
          }
        } else if (
          x.op !== "trackPath" &&
          v.queued &&
          v.status === "accepted"
        ) {
          const current = await data(
            db
              .from("rides")
              .select("started_at,eta_at,estimated_minutes")
              .eq("driver_id", driver_id)
              .eq("status", "in_progress")
              .maybeSingle(),
          );
          if (current)
            v.wait =
              Math.max(
                1,
                Math.ceil(
                  ((Date.parse(current.eta_at) ||
                    Date.parse(current.started_at) +
                      60000 * current.estimated_minutes) -
                    Date.now()) /
                    60000,
                ),
              ) + v.pickup_minutes;
        }
        if (x.op === "trackPath") {
          await limit(ip + "passengerRoute", 10, 60);
          const a = [v.origin_lng, v.origin_lat],
            b = [v.destination_lng, v.destination_lat];
          const pair =
            v.status === "on_the_way"
              ? [v.position, a]
              : v.status === "in_progress"
                ? [v.position, b]
                : ["pending", "accepted"].includes(v.status)
                  ? [a, b]
                  : null;
          if (!pair?.every(coords))
            return reply({ status: v.status, path: null });
          return reply({ status: v.status, ...(await route(pair)) });
        }
        delete v.estimated_price;
        if (v.status === "pending") delete v.final_price;
        return reply({ ...v, server: Date.now() });
      }
      check(x.op === "order", "Link não encontrado.");
    }
    if (x.op === "reverse") {
      await limit(ip + "reverse", 15, 60);
      return reply(await reverse(x.point));
    }
    if (x.op === "search") {
      await limit(ip + "geo", 18, 60);
      check(
        typeof x.query === "string" &&
          x.query.trim().length >= 3 &&
          x.query.length <= 250,
      );
      return reply(await suggest(x));
    }
    if (x.op === "pushKey") return reply({ key });
    const d = await data(
      db
        .from("drivers")
        .select(
          "id,user_id,display_name,bio,avatar_url,status,accept_next,max_pickup_km,vehicle_model,vehicle_year,vehicle_color",
        )
        .single(),
    );
    if (x.op === "available")
      return reply({ ...(await availability(db, d)), server: Date.now() });
    if (x.op === "testPush") {
      await auth(db, req, d);
      await limit(ip + "testPush", 3, 60);
      check(
        key && typeof x.endpoint === "string" && x.endpoint.length > 10,
        "Ative os alertas primeiro.",
      );
      await new Promise((resolve) => setTimeout(resolve, 10000));
      const sent = await notify(
        db,
        "driver_id",
        d.id,
        "Teste de alerta · Castrioto",
        60,
        x.endpoint,
        { test: true },
      );
      check(
        sent > 0,
        "Falha no envio. Reative os alertas e confira as chaves VAPID.",
      );
      return reply({ ok: true });
    }
    if (x.op === "pushStatus") {
      await auth(db, req, d);
      check(typeof x.endpoint === "string" && x.endpoint.length > 10);
      const match = await data(
        db
          .from("push_links")
          .select("driver_id")
          .eq("driver_id", d.id)
          .eq("endpoint", x.endpoint)
          .maybeSingle(),
      );
      return reply({ registered: !!match });
    }
    if (x.op === "disablePush") {
      await auth(db, req, d);
      check(typeof x.endpoint === "string" && x.endpoint.length > 10);
      await data(
        db
          .from("push_links")
          .delete()
          .eq("driver_id", d.id)
          .eq("endpoint", x.endpoint),
      );
      return reply({ ok: true });
    }
    if (x.op === "subscribe") {
      check(
        key && valid(x.sub),
        "Notificações indisponíveis. Confira VAPID e o navegador.",
      );
      let target = { driver_id: d.id, ride_id: null };
      if (x.token) {
        check(/^[a-f0-9]{64}$/.test(x.token));
        const current = await data(
          db
            .from("push_links")
            .select("driver_id")
            .eq("endpoint", x.sub.endpoint)
            .maybeSingle(),
        );
        check(
          !current?.driver_id,
          "Este aparelho já recebe alertas do motorista. Use outro para o passageiro.",
        );
        const r = await data(
          db
            .from("rides")
            .select("id")
            .eq("ticket_hash", hash(x.token))
            .single(),
        );
        target = { ride_id: r.id, driver_id: null };
      } else await auth(db, req, d);
      await data(
        db
          .from("push_links")
          .upsert({ ...target, endpoint: x.sub.endpoint, payload: x.sub }),
      );
      return reply({ ok: true });
    }
    if (["refresh", "navigate", "notify"].includes(x.op)) {
      await auth(db, req, d);
      if (x.op === "navigate") {
        await limit(ip + "nav", 20, 60);
        return reply(await route([x.a, x.b], true));
      }
      if (x.op === "notify") {
        const r = await data(
          db
            .from("rides")
            .select("status,queued")
            .eq("id", x.id)
            .eq("driver_id", d.id)
            .single(),
        );
        const text = {
          accepted: r.queued
            ? "Corrida aceita. Aguarde a viagem anterior."
            : "Corrida confirmada",
          on_the_way: "Mateus está a caminho",
          arrived: "Mateus chegou",
          rejected: "Pedido recusado",
          cancelled: "Pedido cancelado",
          in_progress: "Viagem iniciada",
          completed: "Viagem concluída",
        };
        await notify(
          db,
          "ride_id",
          x.id,
          text[r.status] || "Pedido atualizado",
        );
        return reply({ ok: true });
      }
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
      // Uma oferta em espera exige validação de distância antes do aceite.
      const origin = await pickupOrigin(db, d);
      check(origin, "Atualize o GPS e tente novamente.");
      check(
        !!ride.queued === (d.status === "busy"),
        "A fila mudou. Solicite novamente.",
      );
      check(coords([ride.origin_lng, ride.origin_lat]), "Embarque sem localização. Confira o pedido.");
      if (ride.offer_until) check(Date.parse(ride.offer_until) > Date.now(), "Pedido expirado.");
      const update = await pickup(db, d, [ride.origin_lng, ride.origin_lat], origin);
      check(update.gps_checked_at, "Aguardando atualização do GPS.");
      const refreshed = await data(
        db.from("rides").update(update).eq("id", ride.id)
          .eq("status", "pending").select("id,status").maybeSingle(),
      );
      check(refreshed?.id === ride.id && refreshed.status === "pending",
        "Pedido já atualizado. Confira a lista de corridas.");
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
        apiVersion,
        settings: { company: settings.company, payment_methods: settings.payment_methods, daily_rates: { half_day_hours: settings.daily_rates?.half_day_hours, full_day_hours: settings.daily_rates?.full_day_hours } },
        driver: {
          display_name,
          bio:
            typeof bio === "string"
              ? bio.replace("seguranca", "segurança")
              : "",
          avatar_url,
          vehicle_model,
          vehicle_year,
          vehicle_color,
        },
        server: Date.now(),
        ...(await availability(db, d)),
      });
    }
    check(["order", "quote"].includes(x.op));
    await limit(ip + "routes", 12, 60);
    if (x.now) await limit(ip + "pickup", 16, 300);
    if (x.op === "order") {
      Object.assign(x, infer(x, fares));
      x.cpf = typeof x.cpf === "string" ? x.cpf.replace(/\D/g, "") : "";
      validate(x);
      check(
        Array.isArray(settings.payment_methods) &&
          settings.payment_methods.includes(x.pay),
        "Pagamento indisponível. Confira a forma de pagamento.",
      );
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
        if (x.now || x.op === "quote") {
          if (e.message.startsWith("Trajeto não encontrado"))
            throw Error("Não encontramos uma rota entre embarque e destino. Confira os dois pontos no mapa.");
          throw e;
        }
      }
    }
    if (x.now) {
      check(r, "Confirme os endereços nas sugestões ou use GPS.");
      extra = await pickup(db, d, x.a);
    }
    Object.assign(x, infer(x, fares));
    const value = price(x, settings, fares, r?.km);
    if (x.op === "quote")
      return reply({
        route: r,
        pickup: extra.pickup_minutes,
        queue: d.status === "busy",
      });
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
      customer_cpf: x.cpf,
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
    const saved = await data(
      db.from("rides").insert(row).select("id,status").single(),
    );
    await Promise.all([
      x.now && key ? enqueue(saved.id, ctx.site?.url) : false,
      notify(
        db,
        "driver_id",
        d.id,
        x.now
          ? "Nova corrida • responda em 60 segundos"
          : "Novo agendamento para avaliar",
        x.now ? 55 : 3600,
        "",
        x.now ? { offer: saved.id } : {},
      )
        .then((n) => {
          if (!n)
            console.warn(
              "Nenhum celular recebeu o envio do pedido. Confira VAPID e assinaturas.",
            );
        })
        .catch(() => console.warn("Erro de envio de alerta")),
    ]);
    return reply({ id: saved.id, status: saved.status });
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
