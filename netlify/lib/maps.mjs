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
  const endpoint = "openrouteservice/v2/directions/driving-car/geojson";
  const body = {
    coordinates: points,
    preference: "fastest",
    radiuses: points.map(() => 350),
  };
  async function fetchRoute(guided) {
    const { features } = await ors(endpoint, {
      ...body,
      instructions: guided,
      ...(guided ? { language: "pt-br" } : {}),
    });
    const r = features[0];
    const path = r?.geometry?.coordinates?.map?.((p) => p?.slice?.(0, 2));
    let summary = r?.properties?.summary;
    const segments = r?.properties?.segments;
    const valid = (s) => Number.isFinite(s?.distance) && s.distance >= 0 &&
      Number.isFinite(s?.duration) && s.duration >= 0;
    if (!valid(summary) && Array.isArray(segments) &&
        segments.length === points.length - 1 && segments.every(valid)) {
      summary = segments.reduce((sum, part) => ({
        distance: sum.distance + part.distance,
        duration: sum.duration + part.duration,
      }), { distance: 0, duration: 0 });
    }
    check(
      valid(summary) && summary.distance > 0 &&
        path?.length >= 2 &&
        path.every(coords),
      "Trajeto não encontrado. Confira os pontos no mapa.",
    );
    return {
      km: summary.distance / 1000,
      min: Math.ceil(summary.duration / 60),
      path,
      steps: r.properties.segments?.flatMap((s) => s.steps || []) || [],
    };
  }
  if (guide) {
    try {
      return await fetchRoute(true);
    } catch (e) {
      if (/limite|autorização|configuração/.test(e.message)) throw e;
    }
  }
  try {
    return await fetchRoute(false);
  } catch (error) {
    if (guide || !error.message.startsWith("Trajeto não encontrado")) throw error;
    // Uma única segunda consulta, com instruções e dados por trecho.
    return fetchRoute(true);
  }
}
import { norm } from "./catalog.mjs";
export { infer } from "./catalog.mjs";
// Limites amplos, inclusive ilhas. A confirmação do país continua obrigatória.
const bounds = [-74, -34, -28, 6];
function inBounds(p) {
  return (
    coords(p) &&
    p[0] >= bounds[0] &&
    p[0] <= bounds[2] &&
    p[1] >= bounds[1] &&
    p[1] <= bounds[3]
  );
}
function brazil(p) {
  const code = String(p.countrycode || p.country_code || "")
    .trim()
    .toUpperCase();
  const name = norm(p.country || "");
  if (code && code !== "BR") return false;
  if (
    name &&
    !["brasil", "brazil", "bresil", "brasilien", "brasile", "br"].includes(name)
  )
    return false;
  return code === "BR" || !!name;
}
function place(f) {
  const point = f?.geometry?.coordinates,
    p = f?.properties;
  if (!p || !inBounds(point) || !brazil(p)) return null;
  const street =
    p.street || (p.osm_key === "highway" || p.type === "street" ? p.name : "");
  const line = [street, p.housenumber].filter(Boolean).join(", ");
  const parts = [
    p.name,
    line,
    p.district,
    p.neighbourhood,
    p.suburb,
    p.locality,
    p.city || p.county,
    p.state,
  ].filter(Boolean);
  if (!p.name && !street) return null;
  if (street && p.name && norm(p.name) === norm(street)) parts.shift();
  const label = parts
    .filter((v, i) => parts.findIndex((w) => norm(w) === norm(v)) === i)
    .join(", ")
    .slice(0, 245);
  if (label.length < 4) return null;
  return {
    label,
    point,
    number: norm(p.housenumber || ""),
    street:
      !!street && !p.housenumber && (!p.name || norm(p.name) === norm(street)),
  };
}
// Referência postal de logradouro, nunca de uma residência.
// https://www.cepsdobrasil.com.br/cep/06606-230
function localStreet(q) {
  const t = norm(q)
    .replace(/^r /, "rua ")
    .replace(/06606 230/, "06606230");
  const match = t.match(
    /^(?:rua catarina|catarina|06606230)(?: (?:n |no |numero )?(\d{1,6}[a-z]?))?(?: vila ercilia)?(?: jandira)?(?: sp| sao paulo)?(?: brasil)?$/,
  );
  if (!match) return null;
  const number = match[1];
  return {
    label: [
      "Rua Catarina",
      number,
      "Vila Ercília",
      "Jandira",
      "SP",
      "06606-230",
    ]
      .filter(Boolean)
      .join(", "),
    point: [-46.90742, -23.53521],
    street: true,
    enteredNumber: number || null,
  };
}
export async function suggest(x) {
  const [lon, lat] = inBounds(x.near) ? x.near : [-46.85, -23.5];
  const q = x.query.trim().replace(/\s+/g, " ");
  // Referência aproximada da praça, CEP 06428-085. https://www.cepbusca.com.br/cep/06428-085
  const local =
    /^(?:praca (?:da )?)?aldeia da ser(?:r|ra)?(?: barueri)?(?: sp)?$/.test(
      norm(q),
    )
      ? {
          label: "Praça da Aldeia da Serra, Morada dos Pássaros, Barueri, SP",
          point: [-46.96263, -23.49638],
          reference: true,
        }
      : localStreet(q);
  const query = norm(q);
  const jandira =
    /\bjandira\b/.test(query) || query === "06606 230" || query === "06606230";
  const area = query.match(/\b(jandira|itapevi|barueri)\b/)?.[1];
  const number =
    local?.enteredNumber || query.match(/\b(\d{1,6}[a-z]?)\b/)?.[1];
  const params = new URLSearchParams({
    q: q.replace(/,\s*/g, ", ").replace(/\s*-\s*sp$/i, ", SP"),
    countrycode: "BR",
    bbox: bounds.join(","),
    limit: "20",
    lon: jandira ? -46.90742 : lon,
    lat: jandira ? -23.53521 : lat,
    zoom: "12",
  });
  const dist = (m) => Math.hypot((m.point[0] - lon) * 0.92, m.point[1] - lat);
  let features;
  try {
    features = (await ors("photon/v1/api?" + params)).features;
  } catch (error) {
    if (local) return [local];
    throw error;
  }
  const candidates = features
    .map(place)
    .filter(Boolean)
    .filter((m) => !jandira || /\bjandira\b/.test(norm(m.label)));
  const isLocal = (m) =>
    /^rua catarina(?: |$)/.test(norm(m.label)) &&
    /\bjandira\b/.test(norm(m.label));
  if (local?.reference) candidates.push(local);
  if (
    local &&
    !local.reference &&
    !candidates.some(
      (m) =>
        isLocal(m) &&
        (!local.enteredNumber ? m.street : m.number === local.enteredNumber),
    )
  ) {
    candidates.push(local);
  }
  const score = (m) => {
    const label = norm(m.label);
    const near = dist(m) < 0.65;
    return (
      (m.reference ? 16 : 0) +
      (local && isLocal(m) ? 100 : 0) +
      (m.enteredNumber ? 20 : 0) +
      (number && m.number === number ? 30 : 0) +
      (label.startsWith(query) ? 8 : 0) +
      (near ? 10 : 0) +
      (area && label.split(" ").includes(area) ? 25 : 0) +
      (near && /\b(jandira|itapevi|barueri)\b/.test(label) ? 5 : 0)
    );
  };
  const seen = new Set();
  return candidates
    .sort((a, b) => score(b) - score(a) || dist(a) - dist(b))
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
