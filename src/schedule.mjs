// Valor do datetime-local no horário de Brasília, independente do aparelho.
export function localInput(ms) {
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(
    fmt.formatToParts(new Date(ms)).map(({ type, value }) => [type, value]),
  );
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
}
export function suggestTime(now) {
  return localInput(Math.ceil((now + 30 * 60000) / 300000) * 300000);
}
export function toInstant(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(value + ":00-03:00");
  return Number.isFinite(+d) && localInput(+d) === value ? d : null;
}
