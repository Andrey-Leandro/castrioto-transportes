import {
  Component,
  useState as state,
  useEffect as effect,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  MapPin,
  Clock3,
  Plane,
  Route,
  MessageCircle,
  LocateFixed,
  Search,
  UserRound,
  CarFront,
  ChevronLeft,
  Navigation,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/sora/index.css";
import "./style.css";
import {
  db,
  recovery,
  api,
  cash,
  when,
  defaultInfo,
  status,
  pay,
  gps,
} from "./common";
import { services, price } from "../netlify/lib/rules.mjs";
const Admin = lazy(() => import("./Admin")),
  MapView = lazy(() => import("./Map"));
function Logo() {
  return (
    <a className="brand" href="#inicio">
      <img src="/logo.png" alt="" />
      <div>
        CASTRIOTO<small>TRANSPORTES</small>
      </div>
    </a>
  );
}
function App() {
  const [page, set] = state(recovery ? "#motorista" : location.hash),
    [info, update] = state<any>(defaultInfo),
    [connected, connect] = state(false);
  effect(() => {
    window.onhashchange = () => {
      set(location.hash);
      window.scrollTo(0, 0);
    };
    if (recovery && db)
      db.auth.getSession().then(() => {
        location.hash = "motorista";
        set("#motorista");
      });
  }, []);
  effect(() => {
    let live = true;
    async function refresh() {
      try {
        let v = await api({ op: "info" });
        if (
          !v.settings?.daily_rates ||
          !v.settings?.pricing ||
          !v.driver ||
          !v.settings?.company ||
          !v.settings?.payment_methods
        )
          throw Error();
        if (live) {
          update(v);
          connect(true);
        }
      } catch {
        if (live) connect(false);
      }
    }
    refresh();
    let t = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    const v = setInterval(() => {
      if (document.hidden || page === "#motorista") return;
      api({ op: "available" })
        .then((z) => {
          if (live) update((prev) => ({ ...prev, online: z.online }));
        })
        .catch(() => {
          if (live) update((prev) => ({ ...prev, online: false }));
        });
    }, 20000);
    return () => {
      live = false;
      clearInterval(t);
      clearInterval(v);
    };
  }, [page]);
  const c = info.settings.company,
    wa = "https://wa.me/" + c.whatsapp,
    d = info.driver,
    online = connected && info.online;
  const [term, search] = state(""),
    [all, expand] = state(false);
  const list = info.fares.filter((f) =>
    f.destination.toLowerCase().includes(term.toLowerCase()),
  );
  const go = (e) => {
    e.preventDefault();
    location.hash = "pedir";
  };
  const [addr, setAddr] = state({ from: "", to: "" });
  effect(() => {
    if (["#tarifas", "#sobre"].includes(page))
      document.getElementById(page.slice(1))?.scrollIntoView();
  }, [page]);
  return (
    <>
      <header>
        <nav className="wrap">
          <Logo />
          <div className="links">
            <a href="#inicio">Início</a>
            <a href="#tarifas">Tarifas</a>
            <a href="#sobre">Motorista</a>
          </div>
          <a className="btn outline" href="#acompanhar">
            <Route /> Acompanhar
          </a>
        </nav>
      </header>
      <Suspense fallback={<main>Carregando…</main>}>
        {page === "#motorista" ? (
          <Admin />
        ) : page.startsWith("#acompanhar") ? (
          <Track key={page} page={page} wa={wa} />
        ) : page === "#pedir" ? (
          <Order {...{ addr, info, online, connected, wa }} />
        ) : (
          <>
            <section className="hero">
              <div className="wrap">
                <div className="eyebrow">
                  <span /> Alphaville • São Paulo
                </div>
                <h1>
                  Seu caminho.
                  <br />
                  <em>Seu horário.</em>
                </h1>
                <p>
                  Motorista particular para o dia a dia, viagens
                  <br className="desk" /> e traslados de aeroporto.
                </p>
                <form className="starter" onSubmit={go}>
                  <label>
                    <LocateFixed />{" "}
                    <input
                      aria-label="Origem"
                      placeholder="De onde você sai?"
                      value={addr.from}
                      onChange={(e) =>
                        setAddr({ from: e.target.value, to: addr.to })
                      }
                    />
                  </label>
                  <label>
                    <MapPin />
                    <input
                      aria-label="Destino"
                      placeholder="Para onde vai?"
                      value={addr.to}
                      onChange={(e) =>
                        setAddr({ from: addr.from, to: e.target.value })
                      }
                    />
                  </label>
                  <button>
                    {online ? "Pedir ou agendar" : "Agendar corrida"}{" "}
                    <ArrowRight />
                  </button>
                </form>
                <small className="row">
                  <Clock3 />
                  {online
                    ? "Disponível agora, conforme a distância de busca"
                    : connected
                      ? "Somente agendamentos • Confirmação pelo motorista"
                      : "Consulte a disponibilidade pelo WhatsApp"}
                </small>
              </div>
            </section>
            <section className="wrap block">
              <h2>Como você quer viajar?</h2>
              <div className="cards">
                {[Route, Plane, CalendarDays].map((Icon, i) => (
                  <a
                    key={i}
                    className="tile"
                    href="#pedir"
                    onClick={() =>
                      setAddr({
                        from: "",
                        to: "",
                        service: ["Corrida", "Corrida", "Meia diária"][i],
                      } as any)
                    }
                  >
                    <Icon />
                    <ArrowUpRight className="corner" />
                    <h3>
                      {["Corridas urbanas", "Aeroportos", "Por período"][i]}
                    </h3>
                    <span>
                      {
                        [
                          "Alphaville e região",
                          "Guarulhos, Congonhas e Viracopos",
                          "Meia diária ou diária completa",
                        ][i]
                      }
                    </span>
                  </a>
                ))}
              </div>
            </section>
            <section className="wrap block" id="tarifas">
              <h2>Tarifas de Alphaville</h2>
              <p>
                Para outras origens, consulte Matheus. Viagens por km consideram
                ida e volta a {cash(info.settings.pricing.price_per_km)}/km,
                mais pedágios.
              </p>
              {connected ? (
                <>
                  <input
                    placeholder="Pesquisar destino"
                    aria-label="Pesquisar destino"
                    onChange={(e) => search(e.target.value)}
                  />
                  <div className="fares">
                    {list.slice(0, all ? Infinity : 6).map((f) => (
                      <a
                        key={f.id}
                        href="#pedir"
                        onClick={() =>
                          setAddr({
                            from: "Alphaville, ",
                            to: f.destination,
                            fare: f.id,
                            alpha: true,
                          } as any)
                        }
                      >
                        {f.destination}
                        <b>{cash(f.price)} ↗</b>
                      </a>
                    ))}
                  </div>
                  {!list.length && (
                    <p>Solicite um orçamento para esse destino.</p>
                  )}
                  {list.length > 6 && (
                    <button className="outline" onClick={() => expand(!all)}>
                      {all ? "Ver menos" : "Ver todos (" + list.length + ")"}
                    </button>
                  )}
                </>
              ) : (
                <a className="btn" href={wa}>
                  Consultar tarifas
                </a>
              )}
            </section>
            <section className="wrap block row profile" id="sobre">
              <img src={d.avatar_url || "/512.png"} alt="" />
              <div>
                <h2>{d.display_name}</h2>
                <p>
                  {d.bio || "Atendimento direto com seu motorista particular."}
                </p>
                <p>
                  {d.vehicle_model} · {d.vehicle_year} · {d.vehicle_color}
                </p>
                <a className="btn outline" href={wa}>
                  <MessageCircle /> Conversar no WhatsApp
                </a>
              </div>
            </section>
          </>
        )}
      </Suspense>
      <footer className="wrap">
        <Logo />
        <a href={"mailto:" + c.email}>{c.email}</a>
        <a href={wa}>+{c.whatsapp}</a>
        <span>CNPJ {c.cnpj || "62.038.770/0001-80"}</span>
        <a href="#motorista">
          <UserRound /> Área do motorista
        </a>
      </footer>
    </>
  );
}
function Track({ page, wa }) {
  const token =
    page.split("/")[1] ||
    (() => {
      try {
        return localStorage.lastTicket;
      } catch {
        return "";
      }
    })();
  const [r, set] = state<any>(),
    [err, msg] = state("");
  effect(() => {
    if (!token) return;
    let live = true;
    const load = () =>
      api({ op: "track", token })
        .then((v) => {
          if (live) {
            set(v);
            msg("");
          }
        })
        .catch((e) => msg(e.message));
    load();
    const t = setInterval(load, 20000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [token]);
  return (
    <main>
      <h2>Acompanhar corrida</h2>
      {err && <p role="alert">{err}</p>}
      {r ? (
        <article>
          <em>{status(r)}</em>
          <h3>
            {r.service} · {r.scheduled_at ? when(r.scheduled_at) : "Imediata"}
          </h3>
          <p>
            {r.final_price != null ? "Valor definido" : "Estimativa"} ·{" "}
            {cash(r.final_price ?? r.estimated_price)}{" "}
            {r.payment_status === "paid" ? " · Pago" : ""}
          </p>
          {r.rejection_reason}
          <p>Guarde o link privado para consultar este pedido.</p>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(location.origin + "/#acompanhar/" + token)
                .then(() => msg("Link copiado."))
                .catch(() => msg("Copie o endereço desta página."))
            }
          >
            Copiar link
          </button>{" "}
          <a
            className="btn outline"
            href={
              wa +
              "?text=" +
              encodeURIComponent(
                "Olá, Matheus! Sobre o pedido " + r.id.slice(0, 8),
              )
            }
          >
            WhatsApp
          </a>
        </article>
      ) : (
        <p>
          {token
            ? "Consultando pedido…"
            : "Abra o link privado do seu pedido ou solicite uma corrida."}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          location.hash =
            "acompanhar/" +
            String(new FormData(e.currentTarget).get("ticket"))
              .split("/")
              .pop();
        }}
      >
        <label>
          Outro link de acompanhamento
          <input name="ticket" required />
        </label>
        <button>Consultar</button>
      </form>
    </main>
  );
}
function Order({ info, addr, online, connected, wa }) {
  const [x, set] = state<any>({
    now: false,
    service: "Corrida",
    alpha: false,
    people: 1,
    fare: "",
    ...addr,
  });
  const [focus, pick] = state("a"),
    [matches, results] = state<any[]>([]),
    [q, quote] = state<any>(),
    [err, msg] = state(""),
    [busy, wait] = state(false);
  const [token] = state(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join(""),
  );
  function change(z) {
    set((old) => ({ ...old, ...z }));
    quote(null);
    results([]);
    msg("");
  }
  async function task(fn) {
    wait(true);
    msg("");
    try {
      await fn();
    } catch (e: any) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  effect(() => {
    if (!online && x.now) change({ now: false });
  }, [online]);
  const d = info.settings.daily_rates;
  const preview = price(x, info.settings, info.fares, q?.route?.km);
  const point = (k, p, label?) =>
    change({
      [k]: p,
      ...(label ? { [k === "a" ? "from" : "to"]: label } : {}),
    });
  function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    task(async () => {
      const v = await api({
        ...x,
        ...f,
        phone: String(f.phone).replace(/\D/g, ""),
        date: x.now ? null : new Date(f.date + ":00-03:00").toISOString(),
        token,
        op: "order",
      });
      location.hash = "acompanhar/" + token;
      try {
        localStorage.lastTicket = token;
      } catch {}
    });
  }
  return (
    <main>
      <a href="#inicio">
        <ChevronLeft /> Início
      </a>
      <h2>Solicitar corrida</h2>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="row">
            <button
              type="button"
              className={!x.now ? "" : "outline"}
              onClick={() => change({ now: false })}
            >
              <CalendarDays /> Agendar
            </button>
            {online && (
              <button
                type="button"
                className={x.now ? "" : "outline"}
                onClick={() => change({ now: true, service: "Corrida" })}
              >
                Agora
              </button>
            )}
          </div>
          {!online && (
            <p>
              Corridas imediatas indisponíveis. O agendamento fica pendente até
              a confirmação de Matheus.
            </p>
          )}
          {!x.now && (
            <div className="two">
              <label>
                Serviço
                <select
                  value={x.service}
                  onChange={(e) =>
                    change({ service: e.target.value, fare: "" })
                  }
                >
                  {services.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Horário de Brasília
                <input type="datetime-local" name="date" required />
              </label>
            </div>
          )}
          <label className="row">
            <input
              type="checkbox"
              checked={x.alpha}
              onChange={(e) => change({ alpha: e.target.checked, fare: "" })}
            />{" "}
            Saída de Alphaville
          </label>
          {x.alpha && x.service === "Corrida" && (
            <label>
              Tarifa de referência
              <select
                value={x.fare}
                onChange={(e) => change({ fare: e.target.value })}
              >
                <option value="">Outro destino • Sob consulta</option>
                {info.fares.map((f) => (
                  <option value={f.id} key={f.id}>
                    {f.destination} · {cash(f.price)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {["a", "b"].map((k, i) => {
            const key = i ? "to" : "from";
            return (
              <div key={k}>
                <label>
                  {i ? "Destino" : "Embarque"} {x[k] && "• ponto marcado"}
                  <div className="row">
                    <input
                      required
                      placeholder="Rua, número e cidade"
                      minLength={4}
                      maxLength={250}
                      value={x[key]}
                      onChange={(e) =>
                        change({
                          [key]: e.target.value,
                          [k]: null,
                          ...(i ? { fare: "" } : {}),
                        })
                      }
                    />
                    <button
                      type="button"
                      aria-label={"Localizar " + key}
                      onClick={() =>
                        task(async () => {
                          pick(k);
                          results([]);
                          let a = await api({ op: "search", query: x[key] });
                          if (!a.length) throw Error("Marque o ponto no mapa.");
                          results(a);
                        })
                      }
                    >
                      <Search />
                    </button>
                  </div>
                </label>
                {focus === k &&
                  matches.map((m, j) => (
                    <button
                      className="outline"
                      type="button"
                      key={j}
                      onClick={() => point(k, m.point, m.label)}
                    >
                      {m.label}
                    </button>
                  ))}
              </div>
            );
          })}
          <button
            type="button"
            className="outline"
            onClick={() =>
              task(async () => {
                const g = await gps();
                point(
                  "a",
                  [g.longitude, g.latitude],
                  x.from || "Minha localização GPS",
                );
              })
            }
          >
            <LocateFixed /> Usar GPS no embarque
          </button>
          <p>
            Use a lupa e escolha um endereço ou toque no mapa para marcar cada
            ponto. Confira os números antes de enviar.
          </p>
          <div className="row">
            {["a", "b"].map((k, i) => (
              <button
                type="button"
                key={k}
                className={focus === k ? "" : "outline"}
                onClick={() => {
                  pick(k);
                  results([]);
                }}
              >
                {i ? "B · Destino" : "A · Embarque"}
              </button>
            ))}
          </div>
          <MapView
            x={x}
            path={q?.route?.path}
            mark={(p) => {
              if (!busy) {
                point(focus, p);
                if (focus === "a") pick("b");
              }
            }}
          />
          <small>
            Rotas © openrouteservice.org by HeiGIT | Dados © OpenStreetMap
            contributors
          </small>
          <button
            type="button"
            className="outline"
            disabled={!x.a || !x.b}
            onClick={() =>
              task(async () => quote(await api({ ...x, op: "quote" })))
            }
          >
            <Navigation /> Ver rota e distância
          </button>
          {q?.route && (
            <p>
              {q.route.km.toFixed(1)} km · {q.route.min} min estimados
            </p>
          )}
          <article>
            <small>Estimativa sujeita à conferência do motorista</small>
            <h2>{cash(preview)}</h2>
            {x.service === "Viagem por km"
              ? "Ida e volta, mais pedágios."
              : x.service.includes("diária") || x.service === "Diária"
                ? "Período de " +
                  (x.service === "Diária"
                    ? d.full_day_hours
                    : d.half_day_hours) +
                  " h. Fora de Alphaville, taxa de " +
                  cash(d.displacement_fee) +
                  " incluída."
                : "Tarifas fixas apenas com saída de Alphaville."}
          </article>
          <div className="two">
            <label>
              Seu nome
              <input required name="name" minLength={2} maxLength={90} />
            </label>
            <label>
              WhatsApp com DDD
              <input required name="phone" type="tel" maxLength={16} />
            </label>
            <label>
              Passageiros
              <select
                value={x.people}
                onChange={(e) => change({ people: +e.target.value })}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Pagamento no veículo
              <select name="pay" required>
                {info.settings.payment_methods.map((p) => (
                  <option key={p} value={p}>
                    {pay[p]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Observações opcionais
            <textarea
              name="note"
              maxLength={400}
              placeholder="Referência, bagagem, retorno…"
            />
          </label>
          <small>
            Matheus usará seu contato e endereços para organizar a corrida. A
            busca e o cálculo de rotas enviam endereços ou coordenadas ao
            openrouteservice. Para solicitar exclusão, use o WhatsApp.
          </small>
          <button disabled={!connected || (x.now && !online)}>
            {busy ? "Aguarde…" : "Enviar solicitação"} <ArrowRight />
          </button>
        </fieldset>
      </form>
      {!connected && <p>Pedidos online indisponíveis no momento.</p>}
      <a className="btn outline" href={wa}>
        Falar com Matheus
      </a>
      {err && (
        <aside role="alert" onClick={() => msg("")}>
          {err} ×
        </aside>
      )}
    </main>
  );
}
class Boundary extends Component<any> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main>
        <Logo />
        <h2>O carregamento foi interrompido.</h2>
        <button onClick={() => location.reload()}>Tentar novamente</button>{" "}
        <a href="https://wa.me/5511977115674">WhatsApp</a>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
