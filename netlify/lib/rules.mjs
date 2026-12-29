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
  const f = x.alpha && i === 0 && fares.find(
    (f) => f.id === x.fare && f.origin === "Alphaville" && f.active,
  );
  if (f && Number.isFinite(Number(f.price)) && Number(f.price) > 0) return Number(f.price);
  const rate = Number(p?.price_per_km);
  if (!Number.isFinite(km) || km <= 0 || !Number.isFinite(rate) || rate <= 0) return null;
  const total = Math.round(km * rate * 100) / 100;
  return total > 0 && total <= 99999999 ? total : null;
}
export function validCpf(value) {
  const cpf = String(value ?? "").replace(/\D/g, "");
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(cpf[i]) * (size + 1 - i);
    if ((sum * 10 % 11) % 10 !== Number(cpf[size])) return false;
  }
  return true;
}
export function validate(x) {
  check(validCpf(x.cpf), "Informe um CPF válido.");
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
