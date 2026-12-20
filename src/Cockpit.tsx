import { useState, useRef, useEffect } from "react";
import { Navigation, Volume2, VolumeX, LocateFixed, Bell } from "lucide-react";
import MapView from "./Map";
import {
  api,
  db,
  query,
  cash,
  when,
  expired,
  status,
  serverTime,
} from "./common";
import { progress, offRoute } from "./nav.mjs";
import Push from "./Push";
function voice(s) {
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(s);
    u.lang = "pt-BR";
    speechSynthesis.speak(u);
  }
}
const metres = (n) =>
  n > 999 ? (n / 1000).toFixed(1) + " km" : Math.round(n) + " m";
export default function Cockpit({
  s,
  act,
  run,
  busy,
  select,
  visible,
  sendGPS,
}) {
  const [clock, tick] = useState(Date.now()),
    [pos, locate] = useState<any>(),
    [route, set] = useState<any>(),
    [note, msg] = useState(""),
    [sound, enable] = useState(false),
    [retry, again] = useState(0),
    [fix, report] = useState("");
  const audio = useRef<any>(null),
    last = useRef(0),
    bad = useRef(0),
    lastVoice = useRef(""),
    eta = useRef(0);
  const active = s.rides.find(
    (r) =>
      !r.queued &&
      (["on_the_way", "arrived", "in_progress"].includes(r.status) ||
        (r.ride_type === "immediate" && r.status === "accepted")),
  );
  const next = s.rides.find((r) => r.queued && r.status === "accepted");
  const offer = s.rides
    .filter(
      (r) =>
        r.status === "pending" && !expired(r) && r.ride_type === "immediate",
    )
    .at(-1);
  const future = s.rides
    .filter((r) => r.status === "accepted" && r.ride_type === "scheduled")
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))[0];
  const k = active?.status === "in_progress" ? "destination" : "origin";
  const end =
    active && active[k + "_lat"] != null
      ? [active[k + "_lng"], active[k + "_lat"]]
      : null;
  const id = active?.id + k;
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (s.d.status === "offline") {
      locate(null);
      return;
    }
    if (!navigator.geolocation) {
      report("GPS não suportado");
      return;
    }
    let lastSent = 0,
      live = true;
    const watch = navigator.geolocation.watchPosition(
      ({ coords: c, timestamp }) => {
        if (!live || Date.now() - timestamp > 20000) return;
        if (c.accuracy > 100) {
          report("Sinal impreciso. Aguardando GPS…");
          return;
        }
        report("");
        locate({
          p: [c.longitude, c.latitude],
          accuracy: c.accuracy,
          time: Date.now(),
        });
        if (Date.now() - lastSent > 5000) {
          lastSent = Date.now();
          sendGPS(c).catch(() => report("Falha ao compartilhar GPS."));
        }
      },
      () => report("Verifique o GPS e a permissão do navegador."),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => {
      live = false;
      navigator.geolocation.clearWatch(watch);
    };
  }, [s.d.status]);
  useEffect(() => {
    if (!offer) return;
    const ring = () => {
      try {
        navigator.vibrate?.([350, 150, 350]);
        const c = audio.current;
        if (c && sound) {
          const o = c.createOscillator(),
            g = c.createGain();
          g.gain.value = 0.09;
          o.frequency.value = 740;
          o.connect(g);
          g.connect(c.destination);
          o.start();
          o.stop(c.currentTime + 0.35);
        }
      } catch {}
    };
    ring();
    const t = setInterval(ring, 6000);
    return () => {
      clearInterval(t);
      navigator.vibrate?.(0);
    };
  }, [offer?.id, sound]);
  useEffect(() => {
    const retryOnline = () => again((v) => v + 1);
    window.addEventListener("online", retryOnline);
    return () => window.removeEventListener("online", retryOnline);
  }, []);
  const fresh = pos && clock - pos.time < 30000;
  useEffect(() => {
    set(null);
    msg("");
    bad.current = 0;
    last.current = 0;
    eta.current = 0;
    lastVoice.current = "";
    window.speechSynthesis?.cancel();
  }, [id]);
  useEffect(() => {
    if (!fresh || !end || active?.status === "arrived") return;
    let live = true;
    last.current = Date.now();
    msg("Calculando percurso…");
    db.auth
      .getSession()
      .then(({ data }) =>
        api({ op: "navigate", a: pos.p, b: end }, data.session.access_token),
      )
      .then((v) => {
        if (live) {
          set({ ...v, id });
          msg("");
          bad.current = 0;
          lastVoice.current = "";
        }
      })
      .catch((e) => {
        if (live) msg("Rota não atualizada. " + e.message);
      });
    return () => {
      live = false;
    };
  }, [id, retry, !!fresh, active?.status === "arrived"]);
  const path = route?.id === id ? route?.path : null;
  const step = path && pos ? progress(pos.p, route) : null;
  useEffect(() => {
    if (!step || !fresh || active?.status === "arrived") return;
    if (offRoute(step.delta, pos.accuracy)) {
      bad.current++;
      if (bad.current >= 3 && Date.now() - last.current > 15000) {
        bad.current = 0;
        if (sound) voice("Recalculando rota");
        again((v) => v + 1);
      }
      return;
    }
    bad.current = 0;
    if (Date.now() - eta.current > 25000) {
      eta.current = Date.now();
      query(
        db.rpc("set_eta", { p_id: active.id, p_seconds: step.seconds }),
      ).catch(() => msg("Previsão de chegada não sincronizada."));
    }
    const cue = step.next?.instruction;
    if (sound && cue && step.along < 350 && step.delta < 50) {
      const key = cue + (step.along < 65 ? "agora" : "logo");
      if (key !== lastVoice.current) {
        voice((step.along < 65 ? "" : "Em " + metres(step.along) + ", ") + cue);
        lastVoice.current = key;
      }
    }
  }, [pos, route, sound]);
  return (
    <>
      {offer && (
        <div className="offer" role="alert">
          <b>
            Nova corrida ·{" "}
            {Math.max(
              0,
              Math.ceil(
                ((Date.parse(offer.offer_until) ||
                  Date.parse(offer.created_at) + 60000) -
                  serverTime()) /
                  1000,
              ),
            )}{" "}
            s
          </b>
          <h3>
            {offer.origin_address} → {offer.destination_address}
          </h3>
          <p>
            {cash(offer.estimated_price)} · {offer.pickup_minutes} min até o
            embarque {offer.queued ? "após a viagem atual" : ""}
          </p>
          <button
            disabled={busy}
            onClick={() => run(() => act(offer, "accept"))}
          >
            Aceitar
          </button>{" "}
          <button
            disabled={busy}
            className="outline"
            onClick={() => run(() => act(offer, "reject"))}
          >
            Recusar
          </button>
        </div>
      )}
      <div hidden={!visible}>
        <div className="dashline">
          <button
            className="outline"
            onClick={() => {
              if (!sound) {
                try {
                  audio.current ??= new AudioContext();
                  audio.current.resume();
                } catch {}
                voice("Voz ativada");
              } else window.speechSynthesis?.cancel();
              enable(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}{" "}
            {sound ? "Silenciar" : "Ativar voz e som"}
          </button>
          <Push />
        </div>
        {active && (
          <div className="maneuver">
            <Navigation />
            <span>
              {!fresh
                ? "Aguardando GPS"
                : !end
                  ? "Embarque sem coordenadas • confirme o endereço"
                  : active.status === "arrived"
                    ? "Aguardando passageiro"
                    : note ||
                      (step?.next
                        ? metres(step.along) + " · " + step.next.instruction
                        : "Aguardando rota")}
            </span>
          </div>
        )}
        <MapView
          x={{ a: null, b: end }}
          path={path}
          driver={pos?.p}
          follow={!!pos}
          mark={null}
        />
        <small>
          © openrouteservice.org by HeiGIT · © OpenStreetMap contributors
        </small>
        <p>
          {fix ||
            (!fresh && s.d.status !== "offline"
              ? "Sem posição recente. Mantenha o painel aberto."
              : "")}
        </p>
        {active && (
          <article>
            <em>
              {status(active)} · {active.customer_name}
            </em>
            <h3>{active[k + "_address"]}</h3>
            {step && (
              <p>
                {metres(step.remaining)} · {Math.ceil(step.seconds / 60)} min
                estimados
              </p>
            )}
            <button
              disabled={busy}
              onClick={() =>
                run(() =>
                  act(
                    active,
                    {
                      accepted: "on_the_way",
                      on_the_way: "arrived",
                      arrived: "start",
                      in_progress: "complete",
                    }[active.status],
                  ),
                )
              }
            >
              {
                {
                  accepted: "Ir ao embarque",
                  on_the_way: "Cheguei",
                  arrived: "Iniciar viagem",
                  in_progress: "Finalizar",
                }[active.status]
              }
            </button>
            {end && (
              <button className="outline" onClick={() => again((v) => v + 1)}>
                Recalcular
              </button>
            )}
          </article>
        )}
        {next && <p>Próxima corrida · {next.origin_address}</p>}
        {future && (
          <button className="outline" onClick={() => select(1)}>
            Reserva • {when(future.scheduled_at)}
          </button>
        )}
        <label className="row">
          <input
            type="checkbox"
            checked={s.d.accept_next}
            disabled={busy}
            onChange={(e) =>
              run(() =>
                query(
                  db
                    .from("drivers")
                    .update({ accept_next: e.target.checked })
                    .eq("id", s.d.id),
                ),
              )
            }
          />{" "}
          Aceitar próxima corrida durante a viagem
        </label>
      </div>
    </>
  );
}
