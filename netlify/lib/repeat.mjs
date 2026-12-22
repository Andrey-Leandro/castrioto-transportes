import { createHmac, timingSafeEqual } from "node:crypto";
function sign(body) {
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY)
    .update("castrioto:repeat:v1:" + body)
    .digest();
}
export function job(id, now = Date.now()) {
  const body = JSON.stringify({ id, at: now });
  return { body, signature: sign(body).toString("hex") };
}
export function verify(body, signature, now = Date.now()) {
  if (
    !process.env.SUPABASE_SECRET_KEY ||
    body.length > 256 ||
    !signature ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(sign(body), Buffer.from(signature, "hex"))
  )
    return null;
  const { id, at } = JSON.parse(body);
  return now - at >= -5000 && now - at < 55000 ? { id, at } : null;
}
export async function enqueue(id, siteURL) {
  const origin = process.env.DEPLOY_URL || siteURL || process.env.URL;
  if (!origin || !origin.startsWith("https://")) return false;
  const { body, signature } = job(id);
  try {
    const r = await fetch(
      new URL("/.netlify/functions/reminder-background", origin),
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "x-castrioto": signature,
        },
        body,
        signal: AbortSignal.timeout(2300),
      },
    );
    if (r.status === 202) return true;
    console.warn("Lembretes não agendados", r.status);
  } catch {
    console.warn("Sem conexão com a função de lembretes");
  }
  return false;
}
export async function repeat(
  { at, id },
  read,
  send,
  clock = Date.now,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  for (const offset of [15000, 31000, 46000]) {
    const delay = at + offset - clock();
    if (delay < -4000) continue;
    if (delay > 0) await sleep(delay);
    const ride = await read(id);
    if (!ride || ride.status !== "pending" || ride.ride_type !== "immediate")
      return;
    const left = Math.floor((Date.parse(ride.offer_until) - clock()) / 1000);
    if (!(left >= 5 && left <= 60)) return;
    await send(ride, left);
  }
}
