import { CalendarDays, Route, Plane, ArrowUpRight } from "lucide-react";
import { cash } from "./common";
import { airport } from "../netlify/lib/catalog.mjs";
export default function Services({ info, book, connected, retry }) {
  const { daily_rates: d, pricing: p } = info.settings;
  const fares = info.fares.filter((f) => f.active && f.origin === "Alphaville");
  const row = (key, title, value, addr) => (
    <a
      key={key}
      href="#pedir"
      onClick={() => book({ from: "", to: "", ...addr })}
    >
      <span>{title}</span>
      <b>
        {value} <ArrowUpRight size={15} />
      </b>
    </a>
  );
  return (
    <section className="wrap block catalog">
      <h2>Como você quer viajar?</h2>
      {!connected ? (
        <>
          <p>Não foi possível confirmar as tarifas ainda.</p>
          <button onClick={retry}>Atualizar tarifas</button>
        </>
      ) : (
        <>
          <p>
            Valores com saída de Alphaville. Selecione uma opção para pedir ou
            agendar.
          </p>
          {[
            [Route, "Corridas urbanas"],
            [Plane, "Aeroportos"],
            [CalendarDays, "Por período"],
          ].map(([Icon, title]: any, i) => {
            const items = fares.filter(
              (f) => Number(airport(f.destination)) === i,
            );
            return (
              <section className="tile" key={title}>
                <h3>
                  <Icon /> {title}
                </h3>
                <div className="fares">
                  {items.map((f) =>
                    row(f.id, f.destination, cash(f.price), {
                      to: f.destination,
                      fare: f.id,
                      service: "Corrida",
                    }),
                  )}
                  {i === 0 &&
                    row(
                      "km",
                      "Por km · ida e volta",
                      cash(p.price_per_km) + "/km",
                      { service: "Viagem por km" },
                    )}
                  {i === 0 &&
                    row("custom", "Outro destino", "Consultar", {
                      service: "Corrida",
                    })}
                  {i === 1 &&
                    !items.length &&
                    row("other", "Solicitar aeroporto", "Consultar", {
                      service: "Corrida",
                    })}
                  {i === 2 &&
                    row(
                      "half",
                      "Meia diária · " + d.half_day_hours + " h",
                      cash(d.half_day_price),
                      { service: "Meia diária" },
                    )}
                  {i === 2 &&
                    row(
                      "full",
                      "Diária · " + d.full_day_hours + " h",
                      cash(d.full_day_price),
                      { service: "Diária" },
                    )}
                </div>
                {i === 0 && <small>Pedágios à parte nas viagens por km.</small>}
                {i === 2 && (
                  <small>
                    Fora de Alphaville, acrescente {cash(d.displacement_fee)} de
                    deslocamento.
                  </small>
                )}
              </section>
            );
          })}
        </>
      )}
    </section>
  );
}
