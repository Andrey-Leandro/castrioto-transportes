process.env.ORS_API_KEY = "test";
import test from "node:test";
import assert from "node:assert/strict";
import { infer } from "../netlify/lib/maps.mjs";
import { progress, offRoute } from "../src/nav.mjs";
const route = {
  path: [
    [0, 0],
    [0.001, 0],
    [0.001, 0.001],
  ],
  steps: [{ instruction: "Direita", way_points: [1, 2] }],
  km: 0.222,
  min: 1,
};
test("distância projetada à manobra", () => {
  const v = progress([0.0005, 0], route);
  assert.ok(v.along > 54 && v.along < 57);
  assert.equal(v.next.instruction, "Direita");
  assert.equal(v.delta, 0);
});
test("GPS impreciso não força desvio", () =>
  assert.equal(offRoute(90, 105), false));
test("fora do corredor com boa precisão", () =>
  assert.ok(offRoute(progress([-0.001, 0], route).delta, 8)));
test("perto da rua ignora oscilação", () =>
  assert.equal(offRoute(24, 6), false));
test("tarifa sugerida por endereço sem acentos", () =>
  assert.equal(
    infer({ from: "Alphaville, SP", to: "R. Itu, Higienopolis, São Paulo" }, [
      {
        active: true,
        origin: "Alphaville",
        destination: "Higienópolis",
        id: 12,
      },
    ]).fare,
    12,
  ));
test("sem origem reconhecida exige consulta", () =>
  assert.equal(infer({ from: "Barueri", to: "Lapa" }, []).fare, null));
test("autocomplete consulta Photon e preserva número informado pelo serviço", async () => {
  const { suggest } = await import("../netlify/lib/maps.mjs");
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      assert.ok(url.startsWith("https://api.heigit.org/photon/v1/api?"));
      return Response.json({
        features: [
          {
            properties: {
              countrycode: "BR",
              street: "Rua Teste",
              housenumber: "54",
            },
            geometry: { coordinates: [-46, -23] },
          },
        ],
      });
    };
    assert.equal(
      (await suggest({ query: "Rua Test" }))[0].label,
      "Rua Teste, 54",
    );
  } finally {
    globalThis.fetch = orig;
  }
});
test("rota pede instruções em português e perfil rápido", async () => {
  const { route } = await import("../netlify/lib/maps.mjs");
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      const b = JSON.parse(options.body);
      assert.equal(b.instructions, true);
      assert.equal(b.language, "pt-br");
      assert.equal(b.preference, "fastest");
      return Response.json({
        features: [
          {
            properties: {
              summary: { distance: 500, duration: 125 },
              segments: [{ steps: [{ instruction: "Direita" }] }],
            },
            geometry: {
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            },
          },
        ],
      });
    };
    assert.equal(
      (
        await route(
          [
            [0, 0],
            [1, 1],
          ],
          true,
        )
      ).steps[0].instruction,
      "Direita",
    );
  } finally {
    globalThis.fetch = orig;
  }
});
