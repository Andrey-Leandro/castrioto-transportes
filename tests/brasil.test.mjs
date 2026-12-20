import test from "node:test";
import assert from "node:assert/strict";
import { suggest, reverse } from "../netlify/lib/maps.mjs";
process.env.ORS_API_KEY = "test";
function mock(t, features) {
  t.mock.method(globalThis, "fetch", async () => Response.json({ features }));
}
const feature = (properties, coordinates = [-46.91, -23.53]) => ({
  properties,
  geometry: { coordinates },
});
test("filtra países estrangeiros, coordenadas incompatíveis e país desconhecido", async (t) => {
  mock(t, [
    feature({ name: "Lisboa", countrycode: "PT" }, [-9.1, 38.7]),
    feature({ name: "Assunção", countrycode: "PY" }, [-57.6, -25.3]),
    feature({ name: "Lima", country: "Peru" }, [-77, -12]),
    feature({ name: "Sem país" }),
    feature({ name: "Erro", countrycode: "BR" }, [10, 40]),
    feature({ name: "Barueri", countrycode: "br" }),
    feature({ name: "Manaus", country: "Brasil" }, [-60, -3]),
    feature({ name: "Ambíguo", country: "Argentina", countrycode: "BR" }),
  ]);
  assert.deepEqual(
    (await suggest({ query: "Centro" })).map((x) => x.label),
    ["Barueri", "Manaus"],
  );
  assert.equal((await reverse([-9.1, 38.7])).label, "");
});
test("Jandira sem cobertura de número mantém o texto e avisa que é aproximado", async (t) => {
  mock(t, []);
  for (const query of [
    "Rua Catarina 54,Jandira-sp",
    "R. Catarina, nº 54, Vila Ercília, Jandira - SP",
    "Rua Catarina 54",
  ]) {
    const [m] = await suggest({ query });
    assert.equal(
      m.label,
      "Rua Catarina, 54, Vila Ercília, Jandira, SP, 06606-230",
    );
    assert.equal(m.street, true);
    assert.equal(m.enteredNumber, "54");
  }
  assert.equal((await suggest({ query: "06606-230" }))[0].enteredNumber, null);
  assert.deepEqual(await suggest({ query: "Rua Catarina, Curitiba" }), []);
});
test("resultado com número confirmado em Jandira tem preferência", async (t) => {
  const base = { countrycode: "BR", city: "Jandira", street: "Rua Catarina" };
  mock(t, [
    feature({ ...base, city: "Campinas", housenumber: "54" }),
    feature({ ...base, housenumber: "56" }),
    feature({ ...base, housenumber: "54" }),
  ]);
  const hits = await suggest({ query: "Rua Catarina 54, Jandira-SP" });
  assert.equal(hits.length, 2);
  assert.equal(hits[0].number, "54");
  assert.equal(hits[0].street, false);
});
test("região oeste tem prioridade sem excluir destinos nacionais", async (t) => {
  mock(
    t,
    ["São Paulo", "Itapevi", "Barueri", "Jandira"]
      .map((city) =>
        feature({ countrycode: "BR", city, street: "Rua das Flores" }),
      )
      .concat(
        feature(
          { countrycode: "BR", city: "Recife", street: "Rua das Flores" },
          [-34.9, -8],
        ),
      ),
  );
  const hits = await suggest({ query: "Rua das Flores" });
  assert.match(hits[0].label, /Itapevi/);
  assert.match(hits.at(-1).label, /Recife/);
});
