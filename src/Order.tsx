import { validCpf } from "../netlify/lib/rules.mjs";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  CalendarDays,
  LocateFixed,
  MapPin,
  Clock3,
  MessageCircle,
  Plane,
  ChevronLeft,
  Navigation,
  CarFront,
} from "lucide-react";
import MapView from "./Map";
import { localInput, suggestTime, toInstant } from "./schedule.mjs";
import { api, cash, gps, pay, when, serverTime } from "./common";
import { services } from "../netlify/lib/rules.mjs";
function Address({ k, x, change, locate, choose }) {
  const first = k === "a",
    field = first ? "from" : "to",
    value = x[field];
  const numberKey = first ? "fromNumber" : "toNumber";
  const number = x[numberKey] || "";
  const [focus, on] = useState(false),
    [matches, set] = useState<any[]>([]),
    [hint, msg] = useState("");
  const [index, highlight] = useState(-1);
  const [retry, again] = useState(0);
  const [failed, fail] = useState(false);
  const query = [value.trim(), number.trim()].filter(Boolean).join(", ");
  const near = x.a;
  const open = focus && (!x[k] || (!!number && x[k+"Approx"])) && query.length >= 3;
  const listId = "places-" + k;
  function select(m) {
    change({
      [field]: m.label,
      [k]: m.point,
      [k + "Approx"]: !!(m.street || m.reference),
      ...(m.number && m.number === number.trim().toLowerCase() ? {[numberKey]: ""} : {}),
    });
    on(false);
  }
  useEffect(() => {
    let live = true;
    set([]);
    highlight(-1);
    fail(false);
    msg("");
    if (!open) return;
    msg("Buscando endereços…");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const v = await api(
          { op: "search", query, near },
          "",
          controller.signal,
        );
        if (!live) return;
        if (!Array.isArray(v))
          throw Error("Busca indisponível. Marque no mapa.");
        set(v);
        msg(
          v.length
            ? ""
            : "Nenhum resultado no Brasil. Inclua a cidade e o estado ou marque no mapa.",
        );
      } catch (e: any) {
        if (live) {
          fail(true);
          msg(
            e.name === "Error" && !/rota/i.test(e.message)
              ? e.message
              : "Não foi possível buscar endereços. Confira a conexão ou marque no mapa.",
          );
        }
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, near, retry]);
  function navigate(e) {
    if (e.key === "Escape") {
      on(false);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (open && matches.length) select(matches[Math.max(0, index)]);
      else if (!x[k]) on(true);
      return;
    }
    if (!["ArrowUp", "ArrowDown"].includes(e.key) || !matches.length || !open)
      return;
    e.preventDefault();
    const i =
      e.key === "ArrowDown"
        ? (index + 1) % matches.length
        : index <= 0
          ? matches.length - 1
          : index - 1;
    highlight(i);
    document.getElementById(listId + i)?.scrollIntoView({ block: "nearest" });
  }
  const label = first ? "Embarque" : "Destino";
  return (
    <div
      className={"address " + (first ? "pickup" : "dropoff")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          const container = e.currentTarget;
          setTimeout(() => {
            if (!container.contains(document.activeElement)) on(false);
          }, 180);
        }
      }}
    >
      <div className="addressLine">
        <span className="pointDot" />
        <label>
          {first ? "Onde buscar você?" : "Destino"}
          {x[k] ? " ✓" : ""}
          <input
            autoComplete="off"
            aria-label={label}
            value={value}
            maxLength={210}
            placeholder={first ? "Digite ou use o GPS" : "Rua, número ou lugar"}
            onFocus={() => on(true)}
            onClick={() => on(true)}
            onKeyDown={navigate}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={
              open && index >= 0 ? listId + index : undefined
            }
            onChange={(e) => {
              on(true);
              if (e.target.value.trim() !== query) set([]);
              highlight(-1);
              change({
                [field]: e.target.value,
                [k]: null,
                [k + "Approx"]: false,
              });
            }}
          />
        </label>
        {first && (
          <button
            type="button"
            title="Usar minha localização"
            aria-label="Usar minha localização"
            onClick={locate}
          >
            <LocateFixed /> GPS
          </button>
        )}
      </div>
      <label className="addressNumber">
        Número do {first ? "embarque" : "destino"} (se houver)
        <input aria-label={first ? "Número do embarque" : "Número do destino"}
          onFocus={() => on(false)}
          value={number} maxLength={24} placeholder="Ex.: 123 ou S/N"
          onChange={(e) => {
            const n = e.target.value;
            change({ [numberKey]: n, ...(x[k] ? { [k+"Approx"]: true } : {}) });
          }} />
      </label>
      {open && (
        <div className="suggest">
          <div role="listbox" id={listId} aria-label={"Sugestões de " + label}>
            {matches.map((m, i) => (
              <button
                type="button"
                key={i}
                role="option"
                id={listId + i}
                aria-selected={index === i}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => select(m)}
              >
                <MapPin />
                <span>
                  {m.label}
                  {m.reference && <small>Praça · referência aproximada</small>}
                  {m.street && (
                    <small>
                      {m.enteredNumber
                        ? "Número informado por você · ponto aproximado"
                        : "Rua sem número · ponto aproximado"}
                    </small>
                  )}
                </span>
              </button>
            ))}
          </div>
          {hint && <small role="status">{hint}</small>}
          {failed && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => again(retry + 1)}
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}
      {x[k] && x[k + "Approx"] && (
        <small>
          Ponto aproximado. Confira o local e ajuste no mapa se necessário.
        </small>
      )}
      {(focus || x[k + "Approx"] || value) && (
        <button
          type="button"
          className="textBtn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={choose}
        >
          {x[k + "Approx"] ? "Ajustar" : "Marcar"} {label.toLowerCase()} no mapa
          (opcional)
        </button>
      )}
    </div>
  );
}
export default function Order({
  info,
  visible = true,
  addr,
  online,
  connected,
  wa,
  connectionError = "",
  reconnect = () => {},
}) {
  const [x, set] = useState<any>({
    from: "",
    to: "",
    people: 1,
    service: "Corrida",
    now: false,
    name: "",
    cpf: "",
    fromNumber: "",
    toNumber: "",
    phone: "",
    pay: "",
    date: suggestTime(serverTime()),
    note: "",
    ...addr,
  });
  const [mode, step] = useState(0),
    [pick, choose] = useState(""),
    [q, quote] = useState<any>(null),
    [err, msg] = useState(""),
    [busy, wait] = useState(false),
    [loading, calc] = useState(false),
    [hint, routeMsg] = useState("");
  const touched = useRef(false);
  useEffect(() => {
    if (connected && !touched.current) {
      touched.current = true;
      if (online && !addr.service && !addr.fare)
        set((prev) => ({ ...prev, now: true }));
    }
  }, [online, connected]);
  const root = useRef<HTMLDivElement>(null);
  const fullFrom = [x.from.trim(), x.fromNumber.trim() && "Nº " + x.fromNumber.trim()].filter(Boolean).join(", ");
  const fullTo = [x.to.trim(), x.toNumber.trim() && "Nº " + x.toNumber.trim()].filter(Boolean).join(", ");
  const [routeAttempt, recalculate] = useState(0);
  const [token] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join(""),
  );
  const revision = useRef({ a: 0, b: 0 });
  function change(v) {
    if ("a" in v || "b" in v) choose("");
    if ("b" in v && !v.b) v.fare = null;

    if ("now" in v || "date" in v || "service" in v) touched.current = true;
    for (const k of ["a", "b"]) if (k in v) revision.current[k]++;
    set((old) => ({ ...old, ...v }));
    msg("");
  }
  useEffect(() => {
    if (!online && x.now) {
      change({ now: false });
      step(0);
      msg(
        "Não foi possível confirmar uma corrida agora. Confira o horário para agendar.",
      );
    }
  }, [online]);
  useEffect(() => {
    let live = true;
    quote(null);
    routeMsg("");
    calc(false);
    if (!x.a || !x.b) return;
    calc(true);
    const timer = setTimeout(
      () =>
        api({
          op: "quote",
          from: fullFrom,
          to: fullTo,
          a: x.a,
          b: x.b,
          service: x.service,
          now: x.now,
        })
          .then((v) => {
            if (live) quote(v);
          })
          .catch((e) => live && routeMsg(e.message))
          .finally(() => live && calc(false)),
      300,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [x.a, x.b, x.service, x.now, fullFrom, fullTo, routeAttempt]);
  function pin(k, p, title) {
    const field = k === "a" ? "from" : "to";
    change({ [k]: p, [field]: title, [k + "Approx"]: false });
    const ticket = revision.current[k];
    api({ op: "reverse", point: p })
      .then((v) => {
        if (ticket === revision.current[k] && v.label)
          change({
            [field]:
              v.label +
              (v.area && !v.label.includes(v.area) ? ", " + v.area : ""),
          });
      })
      .catch(() => {});
  }
  async function locate() {
    revision.current.a++;
    wait(true);
    try {
      const g = await gps();
      pin("a", [g.longitude, g.latitude], "Meu local • GPS");
      choose("");
      if (g.accuracy > 100)
        msg("Confira o ponto no mapa. GPS com baixa precisão.");
    } catch (e: any) {
      msg(e.message + " Você também pode digitar.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!visible || x.from || x.a || !navigator.permissions || busy) return;
    let live = true;
    const rev = revision.current.a;
    navigator.permissions
      .query({ name: "geolocation" })
      .then(async (perm) => {
        if (!live || perm.state !== "granted") return;
        const g = await gps();
        if (live && rev === revision.current.a && g.accuracy <= 100)
          pin("a", [g.longitude, g.latitude], "Meu local • GPS");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visible]);
  function mark(p) {
    if (pick) {
      if (x[pick + "Approx"]) {
        change({ [pick]: p, [pick + "Approx"]: false });
      } else
        pin(
          pick,
          p,
          "Ponto no mapa · " + p[1].toFixed(5) + ", " + p[0].toFixed(5),
        );
      choose("");
    }
  }
  const date = toInstant(x.date);
  const method = info.settings.payment_methods.includes(x.pay)
    ? x.pay
    : info.settings.payment_methods[0];
  function next(n) {
    choose("");
    step(n);
    msg("");
    root.current?.scrollIntoView({ block: "start" });
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!connected)
      return msg("Reconecte para confirmar a solicitação antes de continuar.");
    if (!mode && (!x.to.trim() || !x.from.trim())) {
      root.current
        ?.querySelector<HTMLInputElement>(
          'input[aria-label="' + (!x.to.trim() ? "Destino" : "Embarque") + '"]',
        )
        ?.focus();
      return msg("Informe o embarque e o destino.");
    }
    touched.current = true;
    if (x.to.trim().length < 4)
      return msg("Digite o destino ou escolha um ponto no mapa.");
    if (x.from.trim().length < 4)
      return msg("Toque em GPS ou digite o endereço de embarque.");
    if (x.now && (!x.a || !x.b)) {
      const k = x.b ? "a" : "b";
      const el = root.current?.querySelector<HTMLInputElement>(
        'input[aria-label="' + (k === "a" ? "Embarque" : "Destino") + '"]',
      );
      el?.focus();
      el?.click();
      el?.scrollIntoView({ block: "center" });
      return msg(
        "Toque em uma sugestão de " +
          (k === "a" ? "embarque" : "destino") +
          " para confirmar o local.",
      );
    }
    if (!mode && !x.now) return next(1);
    if (!x.now && (!date || !(date.getTime() > serverTime()))) {
      step(1);
      return msg("Escolha um horário futuro de Brasília.");
    }
    if (x.now && !q) {
      return msg(
        loading
          ? "Aguarde o cálculo do trajeto."
          : hint || "Não foi possível validar o trajeto. Escolha Agendar.",
      );
    }
    if (loading) return msg("Aguarde o cálculo do trajeto.");
    if (mode !== 2) return next(2);
    if (x.pay && method !== x.pay) {
      change({ pay: method });
      return msg("As opções de pagamento mudaram. Confira antes de enviar.");
    }
    let phone = x.phone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    if (x.name.trim().length < 2 || !/^\d{10,11}$/.test(phone))
      return msg("Confira nome e WhatsApp com DDD.");
    if (!validCpf(x.cpf)) return msg("Informe um CPF válido.");
    wait(true);
    try {
      const saved = await api({
        ...x,
        from: fullFrom,
        to: fullTo,
        cpf: x.cpf.replace(/\D/g, ""),
        phone,
        pay: method,
        op: "order",
        token,
        date: x.now ? null : date?.toISOString(),
      });
      if (!saved?.id)
        throw Error("O servidor não confirmou o pedido. Tente novamente.");
      try {
        localStorage.lastTicket = token;
      } catch {}
      location.hash = "acompanhar/" + token;
    } catch (e: any) {
      if (e.message?.includes("estimativa mudou")) {
        step(0);
        reconnect();
        recalculate((n) => n + 1);
      }
      msg(
        (e.name === "Error"
          ? e.message
          : "Não foi possível confirmar o envio. Tente novamente nesta tela.") +
          " Seus dados foram mantidos.",
      );
    } finally {
      wait(false);
    }
  }
  const a = info.settings;
  return (
    <div
      className={"booking wrap stage" + mode + (pick ? " choosing" : "")}
      ref={root}
    >
      <div className="mapSide">
        <MapView x={x} mark={mark} path={q?.route?.path} />
        {pick && (
          <button className="mapAction" onClick={() => choose("")}>
            Toque no {pick === "a" ? "embarque" : "destino"} · Cancelar ×
          </button>
        )}
        <small>
          Rotas © openrouteservice.org by HeiGIT · © OpenStreetMap contributors
        </small>
      </div>
      <form className="panel" noValidate onSubmit={submit}>
        <fieldset disabled={busy}>
          {!mode && (
            <div className="live">
              <i className={online ? "on" : ""} />
              {online
                ? info.standby
                  ? "Online · distância de busca a confirmar"
                  : "Aceitando pedidos agora"
                : connected
                  ? "Somente agendamento"
                  : connectionError || "Conectando ao serviço de corridas…"}
            </div>
          )}
          {!connected && connectionError && (
            <button type="button" className="textBtn" onClick={reconnect}>
              Reconectar
            </button>
          )}
          {mode > 0 && (
            <button
              className="textBtn"
              type="button"
              onClick={() => next(mode === 2 && !x.now ? 1 : 0)}
            >
              <ChevronLeft /> Voltar
            </button>
          )}
          <h1>{["Para onde?", "Quando vamos?", "Confirme a viagem"][mode]}</h1>
          {!mode ? (
            <>
              {["a", "b"].map((k) => (
                <Address
                  key={k}
                  {...{ k, x, change, locate }}
                  choose={() => {
                    choose(k);
                    root.current?.scrollIntoView();
                  }}
                />
              ))}
              {online && x.service === "Corrida" && (
                <div className="switch">
                  {online && (
                    <button
                      type="button"
                      className={x.now ? "selected" : ""}
                      onClick={() => change({ now: true, service: "Corrida" })}
                    >
                      <CarFront /> Agora
                    </button>
                  )}
                  <button
                    type="button"
                    className={!x.now ? "selected" : ""}
                    onClick={() => change({ now: false })}
                  >
                    <CalendarDays /> Agendar
                  </button>
                </div>
              )}
            </>
          ) : mode === 1 ? (
            <>
              <label>
                Data e hora de Brasília
                <input
                  type="datetime-local"
                  min={localInput(serverTime() + 60000)}
                  value={x.date}
                  onChange={(e) => change({ date: e.target.value })}
                />
              </label>
              <details className="prefs" open={x.service !== "Corrida"}>
                <summary>Mais opções · {x.service}</summary>
                <button
                  type="button"
                  className="textBtn"
                  onClick={() => change({ date: suggestTime(serverTime()) })}
                >
                  Sugerir horário em 30 min
                </button>
                <label>
                  Tipo de viagem
                  <select
                    value={x.service}
                    onChange={(e) => change({ service: e.target.value })}
                  >
                    {services.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </details>
            </>
          ) : (
            <>
              <details className="routeDetails">
                <summary>
                  {x.now ? "Agora" : date && when(date)} · {x.service} · Ver
                  trajeto
                </summary>
                <p>
                  {fullFrom} → {fullTo}
                </p>
                <button
                  type="button"
                  className="textBtn"
                  onClick={() => next(0)}
                >
                  Alterar trajeto
                </button>
              </details>
              <label>
                Nome
                <input
                  value={x.name}
                  autoComplete="name"
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label>
                WhatsApp com DDD
                <input
                  value={x.phone}
                  autoComplete="tel"
                  type="tel"
                  onChange={(e) => change({ phone: e.target.value })}
                />
              </label>
              <label>
                CPF (obrigatório)
                <input required inputMode="numeric" autoComplete="off" maxLength={14}
                  value={x.cpf} onChange={(e) => change({cpf: e.target.value.replace(/[^\d.-]/g,"")})}
                  placeholder="000.000.000-00" />
                <small>Usado para identificar a solicitação. Somente o administrador autorizado terá acesso ao CPF registrado.</small>
              </label>
              <div className="duo">
                <label>
                  Passageiros
                  <select
                    value={x.people}
                    onChange={(e) => change({ people: +e.target.value })}
                  >
                    {[1, 2, 3, 4].map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Pagamento
                  <select
                    value={method}
                    onChange={(e) => change({ pay: e.target.value })}
                  >
                    {a.payment_methods.map((p) => (
                      <option key={p} value={p}>
                        {pay[p]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {method === "pix" && (
                <p className="pixHint">
                  Pix antecipado. Aguarde o aceite e o valor de Mateus antes de
                  pagar.
                </p>
              )}
              <details open={!!(x.aApprox || x.bApprox)}>
                <summary>Adicionar número ou referência</summary>
                <label>
                  Número, complemento ou referência
                  <input
                    maxLength={400}
                    value={x.note}
                    onChange={(e) => change({ note: e.target.value })}
                  />
                </label>
              </details>
              {!x.now && (
                <small>O horário fica pendente até Mateus aceitar.</small>
              )}
              <details>
                <summary>Como usamos seus dados</summary>
                <small>
                  Mateus recebe seus dados, incluindo CPF, para identificar e organizar a corrida. A busca e o
                  cálculo usam a localização e os endereços no HeiGIT. O preço
                  depende da confirmação dele.
                </small>
              </details>
            </>
          )}
          {loading ? (
            <p>Calculando rota…</p>
          ) : (
            <div className="summary" aria-live="polite">
              {connected && <b>Valor informado após confirmação</b>}
              {q?.route && (
                <>
                  {" "}
                  · {q.route.km.toFixed(1).replace(".", ",")} km · {q.route.min}{" "}
                  min
                </>
              )}
              {q?.queue && (
                <small>Você aguardará a viagem anterior terminar.</small>
              )}
              {hint && <small>{hint}</small>}
              {x.now && !q && !hint && (!x.a || !x.b) && (
                <small>
                  Escolha uma sugestão em cada campo ou use o GPS no embarque.
                </small>
              )}
            </div>
          )}
          {x.service === "Viagem por km" && (
            <small>Ida e volta mais pedágios.</small>
          )}
          {err && <p role="alert">{err}</p>}
          {hint && x.a && x.b && !loading && (
            <button
              type="button"
              className="outline"
              onClick={() => recalculate(routeAttempt + 1)}
            >
              Tentar calcular de novo
            </button>
          )}
          {hint && x.now && (
            <button
              type="button"
              className="outline"
              onClick={() => {
                change({ now: false });
                next(0);
              }}
            >
              Agendar por texto
            </button>
          )}
          <button className="primary" type="submit" onPointerDown={(e) => e.preventDefault()}>
            {busy
              ? "Aguarde…"
              : mode === 2
                ? x.now
                  ? "Solicitar corrida"
                  : "Solicitar agendamento"
                : mode === 0 && !x.now
                  ? "Escolher horário"
                  : "Continuar"}
            <ArrowRight />
          </button>
          {mode === 2 && (
            <div className="spread row">
              <a href={wa}>
                <MessageCircle /> WhatsApp
              </a>
            </div>
          )}
        </fieldset>
      </form>
    </div>
  );
}
