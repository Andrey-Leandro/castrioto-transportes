import { createClient } from "@supabase/supabase-js";
import { key, notify } from "../lib/notify.mjs";
import { verify, repeat } from "../lib/repeat.mjs";
export default async function handler(req) {
  if (req.method !== "POST" || !key || !req.headers.get("x-castrioto")) return;
  const task = verify(await req.text(), req.headers.get("x-castrioto"));
  if (!task) return;
  const db = createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  await repeat(
    task,
    async (id) => {
      const { data, error } = await db
        .from("rides")
        .select("driver_id,status,ride_type,offer_until")
        .eq("id", id)
        .maybeSingle();
      if (error) console.warn("Falha ao conferir pedido", error.code);
      return data;
    },
    (r, left) =>
      notify(
        db,
        "driver_id",
        r.driver_id,
        "Corrida aguardando resposta · toque para abrir",
        left,
        "",
        { offer: task.id },
      ),
  );
}
