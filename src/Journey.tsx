import { useState, useEffect } from "react";
import { api, cash, when, status, expired, serverTime, pay } from "./common";
import { point } from "./trip.mjs";
import { progress } from "./nav.mjs";
import { CarFront, MessageCircle, Share2 } from "lucide-react";
import MapView from "./Map";
import { Pix } from "./Pix";
import Push from "./Push";
const stages = [
  "pending",
  "accepted",
  "on_the_way",
  "arrived",
  "in_progress",
  "completed",
];
const titles = [
  "Aguardando Mateus",
  "Corrida aceita",
  "Mateus está a caminho",
  "Mateus chegou",
  "A caminho do destino",
  "Viagem concluída",
];
export default function Journey({ r, token, driver, wa, err }) {
  const [, update] = useState(0),
    [route, save] = useState<any>(null),
    [notice, msg] = useState("");
  const now = serverTime();
  const i = stages.indexOf(r.status),
    closed = i < 0 || i === 5 || expired(r);
  const queue = !!r.queued && i === 1;
  const active = !queue && i >= 2 && i <= 4;
  const age = Math.max(0, Math.floor((now - Date.parse(r.positionAt)) / 1000));
  const car = active && r.position && age < 45 ? r.position : null;
  const origin = point(r, "origin"),
    dest = point(r, "destination");
  const target = i === 4 ? dest : origin;
  const canDraw =
    !closed && (active ? !!car && !!target && i !== 3 : !!origin && !!dest);
  const stage = r.id + "-" + r.status;
  useEffect(() => {
    if (closed) return;
    const t = setInterval(() => update((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [closed]);
  useEffect(() => {
    save(null);
    if (!canDraw) return;
    let live = true;
    async function draw() {
      if (document.hidden) return;
      try {
        const res = await api({ op: "trackPath", token });
        if (live && res.status === r.status && res.path?.length)
          save({ ...res, stage });
      } catch {
        if (live) save(null);
      }
    }
    draw();
    const t = active ? setInterval(draw, 45000) : undefined;
    document.addEventListener("visibilitychange", draw);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", draw);
    };
  }, [stage, canDraw, token]);
  const drawn = canDraw && route?.stage === stage ? route : null;
  const leg = car && drawn ? progress(car, drawn) : null;
  const eta =
    car && i !== 3
      ? leg && leg.delta < 80
        ? Math.max(1, Math.ceil(leg.seconds / 60))
        : Date.parse(r.eta_at) > now
          ? Math.ceil((Date.parse(r.eta_at) - now) / 60000)
          : null
      : null;
  const left = Math.max(
    0,
    Math.ceil(
      ((Date.parse(r.offer_until) || Date.parse(r.created_at) + 60000) - now) /
        1000,
    ),
  );
  const title = closed ? status(r) : queue ? "Você está na fila" : titles[i];
  const waiting = i === 0 && !closed;
  const share = async () => {
    try {
      await navigator.clipboard.writeText(
        location.origin + "/#acompanhar/" + token,
      );
      msg("Link privado copiado.");
    } catch {
      msg("Copie o endereço desta página.");
    }
  };
  return (
    <div className="journey">
      {!closed && (car || origin || dest) && (
        <MapView
          key={stage}
          x={{ a: i === 4 ? null : origin, b: active && i !== 4 ? null : dest }}
          path={leg && leg.delta > 100 ? null : drawn?.path}
          driver={car}
          mark={null}
        />
      )}
      <section className="tripSheet">
        <div className="handle" />
        <div className="row spread">
          <div aria-live="polite">
            <span className="caps">
              {r.scheduled_at ? when(r.scheduled_at) : "CORRIDA PARTICULAR"}
            </span>
            <h2>{title}</h2>
          </div>
          {waiting && r.ride_type === "immediate" ? (
            <strong className="seconds">{left} s</strong>
          ) : eta ? (
            <strong className="seconds">~{eta} min</strong>
          ) : null}
        </div>
        {!closed && (
          <div className="rideProgress" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((j) => (
              <span key={j} className={j <= i ? "filled" : ""} />
            ))}
          </div>
        )}
        {waiting && <p>Seu pedido foi enviado. A confirmação aparece aqui.</p>}
        {queue && (
          <p>
            Mateus está finalizando outra viagem.
            {r.wait ? " Espera estimada de " + r.wait + " min." : ""}
          </p>
        )}
        {active && (
          <p className="gpsState">
            {car
              ? "Posição do motorista atualizada há " + age + " s"
              : "Aguardando nova posição do motorista."}
          </p>
        )}
        {err && (
          <p role="alert">Atualização interrompida. Tentando novamente…</p>
        )}
        {!closed && (
          <div className="driverCard">
            {driver.avatar_url ? (
              <img src={driver.avatar_url} alt="" />
            ) : (
              <CarFront />
            )}
            <div>
              <strong>{driver.display_name}</strong>
              <small>
                {driver.vehicle_model} · {driver.vehicle_color}
              </small>
            </div>
            <a
              className="btn outline"
              aria-label="WhatsApp do Mateus"
              href={
                wa +
                "?text=" +
                encodeURIComponent(
                  "Olá, Mateus! Sobre o pedido " + r.id.slice(0, 8),
                )
              }
            >
              <MessageCircle />
            </a>
          </div>
        )}
        <Pix r={r} token={token} />
        <div className="stops">
          <div>
            <small>Embarque</small>
            {r.origin_address}
          </div>
          <div>
            <small>Destino</small>
            {r.destination_address}
          </div>
        </div>
        <div className="row spread">
          <span>
            {pay[r.payment_method]}
            {r.payment_status === "paid" ? " · Pago" : ""}
          </span>
          <strong>
            {r.final_price == null && r.estimated_price != null
              ? "Estimativa · "
              : ""}
            {cash(r.final_price ?? r.estimated_price)}
          </strong>
        </div>
        {r.rejection_reason && <p>{r.rejection_reason}</p>}
        {closed ? (
          <>
            <a className="btn" href="#inicio">
              Nova corrida
            </a>{" "}
            <a className="btn outline" href={wa}>
              Falar com Mateus
            </a>
          </>
        ) : (
          <div className="tripTools">
            <Push token={token} />
            <button className="outline" onClick={share}>
              <Share2 /> Copiar link privado
            </button>
          </div>
        )}
        <small>{notice}</small>
        {!closed && (
          <small>
            Rotas © openrouteservice.org by HeiGIT · © OpenStreetMap
            contributors
          </small>
        )}
      </section>
    </div>
  );
}
