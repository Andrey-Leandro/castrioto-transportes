export function check(ok, msg = "Confira os campos preenchidos.") {
  if (!ok) throw new Error(msg);
}
export const services = ["Corrida", "Viagem por km", "Meia diária", "Diária"];
export function price(x, settings, fares, km) {
  const { daily_rates: d, pricing: p } = settings;
  const i = services.indexOf(x.service);
  check(i >= 0);
  if (i > 1)
    return (
      Number(i === 2 ? d.half_day_price : d.full_day_price) +
      (x.alpha ? 0 : Number(d.displacement_fee))
    );
  if (!x.alpha) return null;
  if (i === 1) return km ? Math.round(km * p.price_per_km * 100) / 100 : null;
  const f = fares.find(
    (f) => f.id === x.fare && f.origin === "Alphaville" && f.active,
  );
  return f ? Number(f.price) : null;
}
export function validate(x) {
  check(
    typeof x.name === "string" &&
      x.name.trim().length >= 2 &&
      x.name.length <= 90,
  );
  check(/^\d{10,11}$/.test(x.phone), "Informe DDD e número.");
  check(
    typeof x.alpha === "boolean" &&
      typeof x.now === "boolean" &&
      Number.isInteger(x.people) &&
      x.people >= 1 &&
      x.people <= 4,
  );
  check(
    [x.from, x.to].every(
      (a) => typeof a === "string" && a.trim().length >= 4 && a.length <= 250,
    ),
    "Informe os endereços completos.",
  );
  check(["pix", "credit", "debit", "cash"].includes(x.pay));
  if (!x.now)
    check(Date.parse(x.date) > Date.now(), "Escolha um horário futuro.");
  else check(x.service === "Corrida", "Agende este serviço.");
}
export function coords(a) {
  return (
    Array.isArray(a) &&
    a.length === 2 &&
    a.every(Number.isFinite) &&
    Math.abs(a[0]) <= 180 &&
    Math.abs(a[1]) <= 90
  );
}
