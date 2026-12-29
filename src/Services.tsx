import { CalendarDays, Route, Plane, ArrowUpRight } from "lucide-react";
export default function Services({ book, info, connected, retry }) {
  const entries = [
    [Route, "Corridas urbanas", "Corrida", ""],
    [Plane, "Transfer para aeroportos", "Corrida", ""],
    [Route, "Viagem por km", "Viagem por km", ""],
    [CalendarDays, "Meia diária", "Meia diária", ""],
    [CalendarDays, "Diária", "Diária", ""],
  ] as const;
  return <section className="wrap block catalog">
    <h2>Como você quer viajar?</h2>
    <p>Escolha o serviço e solicite sua viagem.</p>
    <div className="fares">{entries.map(([Icon, title, service, to]) =>
      <a key={title} href="#pedir" onClick={() => book({from:"",to,service})}>
        <span><Icon size={18}/> {title}</span><ArrowUpRight size={18}/>
      </a>)}</div>
  </section>;
}
