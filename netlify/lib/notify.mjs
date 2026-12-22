import * as push from "web-push";
const {
  VAPID_PUBLIC_KEY: pub,
  VAPID_PRIVATE_KEY: priv,
  VAPID_SUBJECT: subject,
} = Object.fromEntries(
  Object.entries(process.env)
    .filter(([k]) => k.startsWith("VAPID_"))
    .map(([k, v]) => [k, v.trim()]),
);
export const key = pub && priv && subject ? pub : null;
export function valid(sub) {
  try {
    return (
      /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//i.test(
        sub.endpoint,
      ) &&
      typeof sub.keys.auth === "string" &&
      typeof sub.keys.p256dh === "string"
    );
  } catch {
    return false;
  }
}
export async function notify(
  db,
  field,
  id,
  text,
  ttl = 300,
  endpoint = "",
  extra = {},
) {
  if (!key) return 0;
  let request = db.from("push_links").select("*").eq(field, id);
  if (endpoint) request = request.eq("endpoint", endpoint);
  const { data, error } = await request.limit(30);
  if (error) console.warn("Falha ao listar alertas", error.code);
  const sent = await Promise.allSettled(
    (data || []).map(async (l) => {
      if (!valid(l.payload)) throw Error();
      try {
        await push.sendNotification(
          l.payload,
          JSON.stringify({
            ...extra,
            text,
            urgent: field === "driver_id" && ttl <= 60,
            expires: Date.now() + ttl * 1000,
            url: field === "driver_id" ? "#motorista" : "#acompanhar",
          }),
          {
            TTL: ttl,
            urgency: "high",
            timeout: 3000,
            vapidDetails: { subject, publicKey: pub, privateKey: priv },
          },
        );
      } catch (e) {
        console.warn("Web Push", e.statusCode || "falha no envio");
        if ([404, 410].includes(e.statusCode))
          await db.from("push_links").delete().eq("endpoint", l.endpoint);
        throw e;
      }
    }),
  );
  return sent.filter((x) => x.status === "fulfilled").length;
}
