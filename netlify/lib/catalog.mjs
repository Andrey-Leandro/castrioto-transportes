export const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const airport = (s) =>
  /\b(aeroporto|gru|cgh|vcp|viracopos|congonhas|guarulhos)\b/.test(norm(s));
const hub = (s) =>
  norm(s)
    .match(/\b(gru|guarulhos|cgh|congonhas|vcp|viracopos)\b/)?.[0]
    ?.slice(0, 3);
function code(s) {
  const h = hub(s);
  return { gua: "gru", con: "cgh", vir: "vcp" }[h] || h;
}
export function infer(x, fares) {
  const alpha = /\balphaville\b/.test(norm(x.from));
  const dest = norm(x.to);
  const to = " " + dest + " ";
  const list = fares
    .filter((f) => f.active && f.origin === "Alphaville")
    .sort((a, b) => b.destination.length - a.destination.length);
  const match =
    list.find((f) => norm(f.destination) === dest) ||
    list.find((f) => {
      const name = norm(f.destination);
      if (airport(name) && code(name))
        return (
          /\b(aeroporto|gru|vcp|cgh|viracopos)\b/.test(dest) &&
          code(name) === code(dest)
        );
      if (name === "alphaville e tambore")
        return /\b(alphaville|tambore)\b/.test(dest);
      if (name.endsWith(" centro"))
        return (
          to.includes(" centro ") && to.includes(" " + name.slice(0, -7) + " ")
        );
      return name && to.includes(" " + name + " ");
    });
  return { alpha, fare: alpha ? match?.id : null };
}
