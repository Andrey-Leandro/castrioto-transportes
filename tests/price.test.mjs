import test from "node:test";
import assert from "node:assert/strict";
import { price, validate, coords } from "../netlify/lib/rules.mjs";
const settings = {
  daily_rates: {
    half_day_price: 250,
    full_day_price: 400,
    displacement_fee: 30,
  },
  pricing: { price_per_km: 2 },
};
const x = {
  service: "Corrida",
  alpha: true,
  fare: "lapa",
  name: "Teste",
  cpf: "52998224725",
  phone: "11900000000",
  from: "Rua A",
  to: "Rua B",
  pay: "cash",
  now: true,
  people: 1,
};
const calc = (v) =>
  price(
    { ...x, ...v },
    settings,
    [
      {
        destination: "Lapa",
        id: "lapa",
        origin: "Alphaville",
        price: 90,
        active: true,
      },
    ],
    44,
  );
test("Lapa ignora valor enviado", () => assert.equal(calc({ price: 1 }), 90));
test("outra origem usa a distância e não a tarifa de Alphaville", () =>
  assert.equal(calc({ alpha: false }), 88));
test("Alphaville sem tarifa fixa usa preço por km", () => assert.equal(calc({fare:null}),88));
test("viagem por km fora de Alphaville usa distância total", () => assert.equal(calc({alpha:false,service:"Viagem por km"}),88));
test("sem rota ou preço cadastrado não inventa preço", () => {
  assert.equal(price({...x,alpha:false},settings,[],undefined),null);
  assert.equal(price({...x,alpha:false},{...settings,pricing:{price_per_km:0}},[],10),null);
});
test("44 km no total", () =>
  assert.equal(calc({ service: "Viagem por km" }), 88));
test("meia diária com deslocamento", () =>
  assert.equal(calc({ service: "Meia diária", alpha: false }), 280));
test("diária", () => assert.equal(calc({ service: "Diária" }), 400));
test("endereço válido", () => validate(x));
test("bloqueia passado", () =>
  assert.throws(() => validate({ ...x, now: false, date: "2000-01-01" })));
test("limite de passageiros", () =>
  assert.throws(() => validate({ ...x, people: 5 })));
test("GPS inválido", () => assert.equal(coords([100, -91]), false));
