import Navigate from "./Navigate";
import Offer from "./Offer";
import { price } from "../netlify/lib/rules.mjs";
import { infer } from "../netlify/lib/catalog.mjs";
import { VerifyPix } from "./Pix";
import { needsPix, point } from "./trip.mjs";
import { chime, unlock, stopChime } from "./alerts";
import { useState, useRef, useEffect } from "react";
import { Navigation } from "lucide-react";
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
  error,
}) {
  const [clock, tick] = useState(Date.now()),
    [pos, locate] = useState<any>(),
    [route, set] = useState<any>(),
    [note, msg] = useState(""),
    [sound, enable] = useState(false),
    [follow, center] = useState(false),
    [resume, wake] = useState(0),
    [ringing, ringMode] = useState(true),
    [retry, again] = useState(0),
    [fix, report] = useState("");
  useEffect(() => {
    const activate = () => unlock();
    document.addEventListener("pointerup", activate);
    document.addEventListener("keydown", activate);
    return () => {
      document.removeEventListener("pointerup", activate);
      document.removeEventListener("keydown", activate);
      stopChime();
    };
  }, []);
  const attempts = useRef(0),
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
  const end = point(active, k);
  const id = active?.id + k + JSON.stringify(end);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (s.d.status === "offline" && !active) {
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
  }, [s.d.status, active?.id, resume]);
  useEffect(() => {
    if (!offer) return;
    const ring = () => {
      if (!expired(offer) && ringing) chime();
    };
    const resumeRing = () => {
      if (document.hidden) stopChime();
      else ring();
    };
    document.addEventListener("visibilitychange", resumeRing);
    ring();
    const t = setInterval(ring, 2500);
    return () => {
      document.removeEventListener("visibilitychange", resumeRing);
      clearInterval(t);
      stopChime();
      if (navigator.serviceWorker)
        navigator.serviceWorker
          .getRegistration()
          .then(async (reg) => {
            const items = await reg?.getNotifications({
              tag: "corrida-" + offer.id,
            });
            items?.forEach((item) => item.close());
          })
          .catch(() => {});
    };
  }, [offer?.id, ringing]);
  useEffect(() => {
    const restore = () => {
      if (!document.hidden) {
        attempts.current = 0;
        wake((x) => x + 1);
        again((v) => v + 1);
      }
    };
    window.addEventListener("online", restore);
    document.addEventListener("visibilitychange", restore);
    return () => {
      window.removeEventListener("online", restore);
      document.removeEventListener("visibilitychange", restore);
    };
  }, []);
  const fresh = pos && clock - pos.time < 30000;
  useEffect(() => {
    set(null);
    center(false);
    attempts.current = 0;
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
    let retryTimer: number | undefined;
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
          attempts.current = 0;
          msg("");
          bad.current = 0;
          lastVoice.current = "";
        }
      })
      .catch((e) => {
        if (!live) return;
        if (++attempts.current <= 2) {
          msg("Atualizando o trajeto…");
          retryTimer = window.setTimeout(
            () => again((v) => v + 1),
            attempts.current * 5000,
          );
        } else
          msg(
            "Sem rota atualizada. Confira o ponto ou use o navegador externo.",
          );
      });
    return () => {
      live = false;
      window.clearTimeout(retryTimer);
    };
  }, [id, retry, !!fresh, active?.status === "arrived"]);
  const path = route?.id === id ? route?.path : null;
  const step =
    path && fresh && active?.status !== "arrived"
      ? progress(pos.p, route)
      : null;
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
        <Offer key={offer.id} r={offer} {...{ act, run, busy, error }}
          suggestedPrice={offer.estimated_price ?? price({
            service: offer.service || "Corrida",
            ...infer({from:offer.origin_address,to:offer.destination_address},s.fares),
          },s.config,s.fares,Number(offer.distance_km))} />
      )}
      <div hidden={!visible}>
        {!active && (
          <div className="dashline">
            <Push />
            <button
              className="outline"
              onClick={() => {
                unlock();
                ringMode(true);
                chime();
              }}
            >
              Testar som e vibração
            </button>
          </div>
        )}
        {active && (
          <div className="activeRide">
            <small>
              {status(active)} · {active.customer_name}
            </small>
            <h3>{active[k + "_address"]}</h3>
            {active.status !== "arrived" && <Navigate r={active} leg={k} />}
            <VerifyPix r={active} {...{ act, run, busy }} />
          </div>
        )}
        {active && (
          <div className="maneuver">
            <Navigation />
            <span>
              {!fresh
                ? "Aguardando GPS"
                : !end
                  ? "Confirme o endereço no navegador externo"
                  : active.status === "arrived"
                    ? "Aguardando passageiro"
                    : note ||
                      (step?.next
                        ? metres(step.along) + " · " + step.next.instruction
                        : path
                          ? "Siga o traçado no mapa"
                          : "Aguardando rota")}
            </span>
          </div>
        )}
        <MapView
          x={{
            a: k === "origin" ? end : null,
            b: k === "destination" ? end : null,
          }}
          path={path}
          driver={fresh ? pos.p : null}
          follow={follow && !!fresh}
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
            {step && (
              <p>
                {metres(step.remaining)} · {Math.ceil(step.seconds / 60)} min
                estimados
              </p>
            )}
            <button
              disabled={
                busy || (active.status === "arrived" && needsPix(active))
              }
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
                  arrived: needsPix(active)
                    ? "Aguardando Pix"
                    : "Iniciar viagem",
                  in_progress: "Finalizar",
                }[active.status]
              }
            </button>
            {active.status !== "in_progress" && (
              <button
                className="outline"
                disabled={busy}
                onClick={() => run(() => act(active, "cancel"))}
              >
                Cancelar
              </button>
            )}
            {end && active.status !== "arrived" && (
              <>
                <button className="outline" onClick={() => center(!follow)}>
                  {follow ? "Ver rota" : "Centralizar"}
                </button>
                <button
                  className="outline"
                  onClick={() => {
                    attempts.current = 0;
                    again((v) => v + 1);
                  }}
                >
                  Recalcular
                </button>
              </>
            )}
          </article>
        )}
        {next && <p>Próxima corrida · {next.origin_address}</p>}
        {future && (
          <button className="outline" onClick={() => select(1)}>
            Reserva • {when(future.scheduled_at)}
          </button>
        )}
        <details className="prefs">
          <summary>Som, voz e fila</summary>
          {active && <Push />}
          <button
            className="outline"
            onClick={() => {
              unlock();
              if (!sound) voice("Voz ativada");
              else window.speechSynthesis?.cancel();
              enable(!sound);
            }}
          >
            {sound ? "Desativar voz" : "Ativar voz do mapa"}
          </button>
          <label className="row">
            <input
              type="checkbox"
              checked={ringing}
              onChange={(e) => {
                unlock();
                ringMode(e.target.checked);
                if (e.target.checked) chime();
              }}
            />
            Som e vibração de novas corridas
          </label>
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
        </details>
      </div>
    </>
  );
}
