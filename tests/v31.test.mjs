import test from "node:test";
import assert from "node:assert/strict";
import { googleMaps, waze } from "../src/trip.mjs";
import { infer, suggest } from "../netlify/lib/maps.mjs";
import { readFileSync } from "node:fs";
for (const [leg, lat, lon] of [
  ["origin", -23.53, -46.91],
  ["destination", -23.44, -46.47],
]) {
  test("Maps e Waze para " + leg, () => {
    const r = {
      origin_lat: -23.53,
      origin_lng: -46.91,
      destination_lat: -23.44,
      destination_lng: -46.47,
    };
    const p = new URL(googleMaps(r, leg)).searchParams;
    assert.equal(p.get("destination"), lat + "," + lon);
    assert.equal(p.get("dir_action"), "navigate");
    assert.equal(new URL(waze(r, leg)).searchParams.get("ll"), lat + "," + lon);
    const addr = "Rua A & B, nº 22 – São Paulo";
    assert.equal(
      new URL(googleMaps({ [leg + "_address"]: addr }, leg)).searchParams.get(
        "destination",
      ),
      addr,
    );
  });
}
test("Aldeia da Serra oferece uma referência aproximada mesmo sem retorno remoto", async (t) => {
  process.env.ORS_API_KEY = "test";
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ features: [] }),
  );
  const [hit] = await suggest({ query: "Aldeia da Serra" });
  assert.ok(hit.reference);
  assert.match(hit.label, /Praça da Aldeia da Serra/);
  assert.equal(
    (await suggest({ query: "Aldeia da Serra, outra cidade" })).length,
    0,
  );
});
test("aeroportos têm códigos distintos e uma tarifa inativa não é usada", () => {
  const fares = ["Guarulhos", "Congonhas", "Viracopos"].map(
    (destination, i) => ({
      destination,
      active: true,
      origin: "Alphaville",
      id: i + 1,
    }),
  );
  for (const [i, code] of ["GRU", "CGH", "VCP"].entries())
    assert.equal(
      infer({ from: "Alphaville", to: "Terminal " + code }, fares).fare,
      i + 1,
    );
  fares[0].active = false;
  assert.equal(
    infer({ from: "Alphaville", to: "Aeroporto de Guarulhos" }, fares).fare,
    undefined,
  );
});
test("PWA tem ícones válidos, inclusive máscara", () => {
  const { icons } = JSON.parse(readFileSync("public/manifest.webmanifest"));
  assert.ok(icons.some((i) => i.purpose === "maskable"));
  for (const i of icons) {
    const b = readFileSync("public" + i.src.split("?")[0]);
    assert.equal(b.readUInt32BE(16) + "x" + b.readUInt32BE(20), i.sizes);
  }
});
