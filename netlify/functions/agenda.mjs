import { createClient } from "@supabase/supabase-js";
import { notify, key } from "../lib/notify.mjs";
import { route } from "../lib/maps.mjs";
const fmt = (t) =>
  new Date(t).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
export default async function () {
  if (!key) return;
  const db = createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
  );
  const now = Date.now();
  const { data: rides } = await db
    .from("rides")
    .select("*")
    .eq("status", "accepted")
    .eq("ride_type", "scheduled")
    .is("reminded_at", null)
    .gte("scheduled_at", new Date(now).toISOString())
    .lte("scheduled_at", new Date(now + 7200000).toISOString())
    .order("scheduled_at")
    .limit(3);
  for (const r of rides || []) {
    const left = (Date.parse(r.scheduled_at) - now) / 60000;
    if (left > 35 && Math.floor(now / 60000) % 5) continue;
    const { data: l } = await db
      .from("driver_locations")
      .select("*")
      .eq("driver_id", r.driver_id)
      .maybeSingle();
    let min = null;
    if (l && Date.parse(l.updated_at) > now - 90000 && l.accuracy_m <= 100) {
      try {
        min = (
          await route([
            [l.longitude, l.latitude],
            [r.origin_lng, r.origin_lat],
          ])
        ).min;
      } catch {}
    }
    if (left > (min == null ? 30 : min + 11)) continue;
    if (
      await notify(
        db,
        "driver_id",
        r.driver_id,
        "Cliente às " +
          fmt(r.scheduled_at) +
          (min == null
            ? " • Confira o deslocamento no GPS."
            : " • Saia agora. Cerca de " + min + " min até o embarque."),
        Math.ceil(left * 60),
      )
    )
      await db
        .from("rides")
        .update({ reminded_at: new Date().toISOString() })
        .eq("id", r.id);
  }
}
