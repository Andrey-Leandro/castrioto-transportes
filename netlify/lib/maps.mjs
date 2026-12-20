import { coords, check } from "./rules.mjs";

export async function ors(path, body) {
  const key = process.env.ORS_API_KEY?.trim();
  const kind = body ? "Cálculo da rota" : "Serviço de endereços";
  if (!key) throw Error(kind + " sem configuração. Avise o motorista.");
  let status = 0;
  try {
    const r = await fetch("https://api.heigit.org/" + path, {
      headers: {
        Authorization: key,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(body ? 6000 : 3500),
    });
    status = r.status;
    if (r.ok) {
      const data = await r.json();
      if (Array.isArray(data?.features)) return data;
    }
  } catch {}
  console.warn("HeiGIT", path.split("?")[0], status);
  if (status === 429)
    throw Error(kind + " atingiu o limite. Aguarde um minuto.");
  if ([401, 403].includes(status))
    throw Error(kind + " sem autorização. Avise o motorista.");
  throw Error(
    body
      ? "Não foi possível calcular a rota. Confira os pontos ou agende por texto."
      : "Busca indisponível. Marque no mapa ou agende por texto.",
  );
}
export async function route(points, guide = false) {
  check(points.every(coords), "Confirme os dois pontos.");
  let r = (
    await ors("openrouteservice/v2/directions/driving-car/geojson", {
      coordinates: points,
      preference: "fastest",
      instructions: guide,
      ...(guide ? { language: "pt-br" } : {}),
      radiuses: points.map(() => 350),
    })
  ).features[0];
  check(
    Number.isFinite(r?.properties?.summary?.distance) &&
      Number.isFinite(r?.properties?.summary?.duration) &&
      r?.geometry?.coordinates?.length >= 2 &&
      r.geometry.coordinates.every(coords),
    "Trajeto não encontrado. Confira os pontos no mapa.",
  );
  return {
    km: r.properties.summary.distance / 1000,
    min: Math.ceil(r.properties.summary.duration / 60),
    path: r.geometry.coordinates,
    steps: r.properties.segments?.flatMap((s) => s.steps || []) || [],
  };
}
const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function infer(x, fares) {
  const alpha = /\balphaville\b/.test(norm(x.from));
  const to = " " + norm(x.to) + " ";
  const match = fares
    .filter((f) => f.active && f.origin === "Alphaville")
    .sort((a, b) => b.destination.length - a.destination.length)
    .find((f) => {
      const name = norm(f.destination);
      const code = name.match(/\b(gru|cgh|vcp)\b/)?.[1];
      if (code)
        return (
          to.includes(" " + code + " ") ||
          (to.includes("aeroporto") && to.includes(name.split(" ").at(-2)))
        );
      if (name === "alphaville e tambore")
        return /\b(alphaville|tambore)\b/.test(to);
      if (name.endsWith(" centro"))
        return (
          to.includes(" centro ") && to.includes(" " + name.slice(0, -7) + " ")
        );
      return to.includes(" " + name + " ");
    });
  return { alpha, fare: alpha ? match?.id : null };
}

function place(f) {
  const point = f?.geometry?.coordinates,
    p = f?.properties;
  if (
    !p ||
    !coords(point) ||
    (p.countrycode && p.countrycode.toUpperCase() !== "BR")
  )
    return null;
  const street =
    p.street || (p.osm_key === "highway" || p.type === "street" ? p.name : "");
  const line = [street, p.housenumber].filter(Boolean).join(", ");
  const parts = [
    p.name,
    line,
    p.district,
    p.locality,
    p.city || p.county,
    p.state,
  ].filter(Boolean);
  if (!p.name && !street) return null;
  if (street && norm(p.name) === norm(street)) parts.shift();
  const label = parts
    .filter((v, i) => parts.findIndex((w) => norm(w) === norm(v)) === i)
    .join(", ")
    .slice(0, 245);
  if (label.length < 4) return null;
  return {
    label,
    point,
    street:
      !!street && !p.housenumber && (!p.name || norm(p.name) === norm(street)),
  };
}
export async function suggest(x) {
  const [lon, lat] = coords(x.near) ? x.near : [-46.85, -23.5];
  const q = x.query.trim().replace(/\s+/g, " ");
  const params = new URLSearchParams({
    q,
    countrycode: "BR",
    limit: "12",
    lon,
    lat,
    zoom: "12",
  });
  const found = await ors("photon/v1/api?" + params);
  const seen = new Set();
  const dist = (m) => Math.hypot((m.point[0] - lon) * 0.92, m.point[1] - lat);
  return found.features
    .map(place)
    .filter(Boolean)
    .sort((a, b) => {
      const relevance = (m) => (norm(m.label).startsWith(norm(q)) ? 0 : 1);
      return relevance(a) - relevance(b) || dist(a) - dist(b);
    })
    .filter((m) => {
      const id = norm(m.label);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, 6);
}
export async function reverse(point) {
  check(coords(point));
  const [lon, lat] = point;
  const v = await ors(
    "photon/v1/reverse?" + new URLSearchParams({ limit: "1", lon, lat }),
  );
  return { label: place(v.features[0])?.label || "", area: "" };
}
