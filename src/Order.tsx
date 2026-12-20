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
import { api, cash, gps, pay, when } from "./common";
import { services } from "../netlify/lib/rules.mjs";
function Address({ k, x, change, locate, choose }) {
  const first = k === "a",
    field = first ? "from" : "to",
    value = x[field];
  const [focus, on] = useState(false),
    [matches, set] = useState<any[]>([]),
    [hint, msg] = useState("");
  const [index, highlight] = useState(-1);
  const [retry, again] = useState(0);
  const [failed, fail] = useState(false);
  const query = value.trim();
  const near = x.a;
  const open = focus && !x[k] && query.length >= 3;
  const listId = "places-" + k;
  function select(m) {
    change({ [field]: m.label, [k]: m.point, [k + "Approx"]: m.street });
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
            : "Nenhum resultado. Acrescente o bairro ou a cidade, ou marque no mapa.",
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
      if (open && matches[index]) select(matches[index]);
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
      className="address"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) on(false);
      }}
    >
      <div className="addressLine">
        <MapPin />
        <label>
          {label}
          {x[k] ? " • marcado" : ""}
          <input
            autoComplete="off"
            aria-label={label}
            value={value}
            maxLength={245}
            placeholder={first ? "Rua e número ou GPS" : "Para onde vamos?"}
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
            <LocateFixed />
          </button>
        )}
      </div>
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(m)}
              >
                <MapPin />
                <span>
                  {m.label}
                  {m.street && <small>Rua sem número · ponto aproximado</small>}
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
          Confira o ponto no mapa e informe o número na próxima etapa.
        </small>
      )}
      <button type="button" className="textBtn" onClick={choose}>
        Marcar {label.toLowerCase()} no mapa
      </button>
    </div>
  );
}
export default function Order({
  info,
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
    phone: "",
    pay: "",
    date: "",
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
  const [routeAttempt, recalculate] = useState(0);
  const [token] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join(""),
  );
  const revision = useRef({ a: 0, b: 0 });
  function change(v) {
    for (const k of ["a", "b"]) if (k in v) revision.current[k]++;
    set((old) => ({ ...old, ...v }));
    msg("");
  }
  useEffect(() => {
    if (!online && x.now) {
      change({ now: false });
      step(0);
      msg("Mateus está indisponível. Escolha uma data.");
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
          from: x.from,
          to: x.to,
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
  }, [x.a, x.b, x.service, x.now, x.from, x.to, routeAttempt]);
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
  function mark(p) {
    if (pick) {
      pin(
        pick,
        p,
        "Ponto no mapa · " + p[1].toFixed(5) + ", " + p[0].toFixed(5),
      );
      choose("");
    }
  }
  const date = x.date ? new Date(x.date + ":00-03:00") : null;
  const method = x.pay || info.settings.payment_methods[0];
  const periods = info.settings.daily_rates;
  function next(n) {
    step(n);
    msg("");
    root.current?.scrollIntoView({ block: "start" });
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!connected) return msg("Sem conexão com o sistema. Tente o WhatsApp.");
    if ([x.from, x.to].some((v) => v.trim().length < 4))
      return msg("Informe o embarque e o destino.");
    if (x.now && (!x.a || !x.b))
      return msg(
        "Para ir agora, escolha as sugestões ou marque os dois pontos no mapa.",
      );
    if (!x.now && (!date || !(date.getTime() > Date.now())))
      return msg("Escolha uma data e hora futuras.");
    if (x.now && !q) {
      return msg(
        loading
          ? "Aguarde o cálculo do trajeto."
          : hint || "Não foi possível validar o trajeto. Escolha Agendar.",
      );
    }
    if (!mode) return next(1);
    let phone = x.phone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    if (x.name.trim().length < 2 || !/^\d{10,11}$/.test(phone))
      return msg("Confira nome e WhatsApp com DDD.");
    wait(true);
    try {
      await api({
        ...x,
        phone,
        pay: method,
        op: "order",
        token,
        date: x.now ? null : date?.toISOString(),
      });
      try {
        localStorage.lastTicket = token;
      } catch {}
      location.hash = "acompanhar/" + token;
    } catch (e: any) {
      msg(e.message + " Seus dados foram mantidos.");
    } finally {
      wait(false);
    }
  }
  const a = info.settings;
  return (
    <div className="booking wrap" ref={root}>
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
      <form className="panel" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="live">
            <i className={online ? "on" : ""} />
            {online
              ? "Aceitando pedidos agora"
              : connected
                ? "Agendamentos disponíveis"
                : connectionError || "Conectando ao serviço de corridas…"}
          </div>
          {!connected && connectionError && (
            <button type="button" className="textBtn" onClick={reconnect}>
              Reconectar
            </button>
          )}
          <h1>{mode ? "Confirme sua viagem" : "Para onde vamos?"}</h1>
          {!mode ? (
            <>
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
              {!x.now && (
                <>
                  <label>
                    Data e hora de Brasília
                    <input
                      type="datetime-local"
                      value={x.date}
                      onChange={(e) => change({ date: e.target.value })}
                    />
                  </label>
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
                </>
              )}
            </>
          ) : (
            <>
              <button className="textBtn" type="button" onClick={() => next(0)}>
                <ChevronLeft /> Alterar trajeto
              </button>
              <p>
                {x.from} → {x.to}
                <br />
                {x.now ? "Agora" : date && when(date)} · {x.service}
              </p>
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
              <label>
                Número, complemento ou referência
                <input
                  maxLength={400}
                  value={x.note}
                  onChange={(e) => change({ note: e.target.value })}
                />
              </label>
              <small>
                Mateus recebe seus dados para organizar a corrida. A busca e o
                cálculo usam a localização e os endereços no HeiGIT. O preço
                depende da confirmação dele.
              </small>
            </>
          )}
          {loading ? (
            <p>Calculando rota…</p>
          ) : q ? (
            <div className="summary">
              <b>{cash(q.price)}</b> · {q.route?.km.toFixed(1)} km ·{" "}
              {q.route?.min} min
              {q.queue && (
                <small>Você aguardará a viagem anterior terminar.</small>
              )}
            </div>
          ) : (
            <small>
              {hint ||
                "Escolha uma sugestão ou marque no mapa. Para agendar, basta digitar."}
            </small>
          )}
          {x.service === "Viagem por km" && (
            <small>Ida e volta mais pedágios.</small>
          )}
          {x.service.includes("iária") && (
            <small>
              5 h por {cash(periods.half_day_price)} ou 10 h por{" "}
              {cash(periods.full_day_price)}. Fora de Alphaville, adicional de{" "}
              {cash(periods.displacement_fee)}.
            </small>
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
          <button className="primary" type="submit">
            {busy ? "Aguarde…" : mode ? "Enviar pedido" : "Continuar"}
            <ArrowRight />
          </button>
          <div className="spread row">
            <a href="#tarifas">Ver tarifas</a>
            <a href={wa}>
              <MessageCircle /> WhatsApp
            </a>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
