import { useEffect, useRef, useState } from "react";
import { pay, serverTime, api, db } from "./common";
import { point } from "./trip.mjs";
import MapView from "./Map";
export default function Offer({ r, busy, run, act, error, suggestedPrice }) {
  const left = Math.max(
    0,
    Math.min(
      60,
      Math.ceil(
        ((Date.parse(r.offer_until) || Date.parse(r.created_at) + 60000) -
          serverTime()) /
          1000,
      ),
    ),
  );
  const a = point(r, "origin"),
    b = point(r, "destination");
  const [path, set] = useState<any>(null);
  const [amount, edit] = useState(
    String(r.estimated_price ?? suggestedPrice ?? "").replace(".", ","),
  );
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    let live = true;
    if (a && b)
      db.auth
        .getSession()
        .then(({ data }) =>
          api({ op: "navigate", a, b }, data.session.access_token),
        )
        .then((v) => {
          if (live) set(v.path);
        })
        .catch(() => {});
    return () => {
      live = false;
      dialog?.close();
    };
  }, [r.id]);
  return (
    <dialog
      ref={box}
      onCancel={(e) => e.preventDefault()}
      aria-label="Nova corrida"
      className="rideDialog"
      autoFocus
    >
      <MapView x={{ a, b }} mark={null} path={path} />
      <div className="sheet">
        <div className="spread row">
          <span className="caps">
            {r.queued ? "PRÓXIMA CORRIDA" : "NOVA CORRIDA"} ·{" "}
            {pay[r.payment_method]}
          </span>
          <strong className="seconds">{left} s</strong>
        </div>
        <div className="countdown">
          <div style={{ width: (left / 60) * 100 + "%" }} />
        </div>
        <div className="offerPrice">
          <label>
            {suggestedPrice == null ? "Defina o valor" : "Valor da corrida"}
            <span>
              R${" "}
              <input
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                placeholder="0,00"
                onChange={(e) => edit(e.target.value)}
                aria-label="Valor da corrida em reais"
              />
            </span>
          </label>
          <div>
            {r.distance_km != null && (
              <b>{Number(r.distance_km).toFixed(1).replace(".", ",")} km</b>
            )}
            <small>{r.estimated_minutes} min de viagem</small>
          </div>
        </div>
        <div className="stops">
          <div>
            <small>
              Embarque ·{" "}
              {r.gps_checked_at || r.pickup_minutes
                ? r.pickup_minutes + " min"
                : "distância a confirmar"}
              {r.queued ? " após a atual" : ""}
            </small>
            {r.origin_address}
          </div>
          <div>
            <small>Destino</small>
            {r.destination_address}
          </div>
        </div>
        {!amount.trim() && <small>Preencha o valor em reais para aceitar este pedido antigo ou sem rota calculada.</small>}
        {error && error !== "Atualizado." && <p role="alert">{error}</p>}
        <div className="actions">
          <button
            disabled={busy}
            className="outline"
            onClick={() => run(() => act(r, "reject"))}
          >
            Recusar
          </button>
          <button
            disabled={busy || !left}
            onClick={() => run(() => act(r, "accept", amount))}
          >
            {busy ? "Aguarde…" : r.queued ? "Aceitar na fila" : "Aceitar"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
