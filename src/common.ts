import { createClient } from "@supabase/supabase-js";
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } =
  import.meta.env;
export const recovery = location.hash.includes("type=recovery");
export const db = (() => {
  try {
    if (url && key && !key.startsWith("sb_secret"))
      return createClient(url, key);
  } catch {}
  return null as any;
})();
export const cash = (n) =>
  n == null
    ? "Sob consulta"
    : Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const when = (n) =>
  new Date(n).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
export const dateSP = (n) =>
  new Date(n).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
export const names = {
  pending: "Aguardando Mateus",
  accepted: "Confirmada",
  rejected: "Recusada",
  cancelled: "Cancelada",
  on_the_way: "Motorista a caminho",
  arrived: "Motorista chegou",
  in_progress: "Em viagem",
  completed: "Concluída",
};
export const pay = {
  pix: "Pix",
  credit: "Crédito",
  debit: "Débito",
  cash: "Dinheiro",
};
let offset = 0;
export const serverTime = () => Date.now() + offset;
export const expired = (r) =>
  r.status === "pending" &&
  (r.ride_type === "immediate"
    ? Date.parse(r.offer_until) || Date.parse(r.created_at) + 60000
    : Date.parse(r.scheduled_at)) < serverTime();
export const status = (r) => (expired(r) ? "Expirada" : names[r.status]);
export async function api(x, token = "", signal?: AbortSignal) {
  const res = await fetch("/.netlify/functions/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(x),
    keepalive: x.op === "notify",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
      : AbortSignal.timeout(18000),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Servidor indisponível. Tente pelo WhatsApp.");
  const v = await res.json();
  if (v.server) offset = v.server - Date.now();
  if (v.error) throw Error(v.error);
  if (!res.ok)
    throw Error("O servidor não confirmou a solicitação. Tente novamente.");
  return v;
}
export async function query(q) {
  const { error, data } = await q;
  if (error) throw Error(error.message);
  return data;
}
export const defaultInfo = {
  online: false,
  fares: [],
  driver: {
    display_name: "Mateus Castrioto",
    vehicle_model: "Fiat Mobi",
    vehicle_year: "2025/2026",
    vehicle_color: "Cinza Stone",
  },
  settings: {
    company: {
      whatsapp: "5511977115674",
      email: "castriototransporte@gmail.com",
    },
    payment_methods: Object.keys(pay),
    daily_rates: {
      half_day_hours: 5,
      half_day_price: 250,
      full_day_hours: 10,
      full_day_price: 400,
      displacement_fee: 30,
    },
    pricing: { price_per_km: 2 },
  },
};
export function gps(): Promise<any> {
  return new Promise((ok, no) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) => ok(p.coords),
          () => no(Error("Permita a localização e tente novamente.")),
          { enableHighAccuracy: true, timeout: 14000, maximumAge: 0 },
        )
      : no(Error("GPS indisponível.")),
  );
}
