import Journey from "./Journey";
import Order from "./Order";

import "./style.css";
import "./mobility.css";
import "./v3.css";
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
const Admin = lazy(() => import("./Admin"));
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
    [connected, connect] = state(false),
    [connectionError, report] = state(""),
    [attempt, retry] = state(0);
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
    let pending = false,
      lastFull = 0;
    async function refresh(force = false) {
      if (pending || document.hidden) return;
      pending = true;
      const full = force || Date.now() - lastFull >= 60000;
      try {
        const v = await api({ op: full ? "info" : "available" });
        if (!live) return;
        if (full) {
          if (v.apiVersion !== "3.0.0") throw Error("versao");
          if (
            !v.driver ||
            !Array.isArray(v.fares) ||
            !Array.isArray(v.settings?.payment_methods) ||
            !v.settings.payment_methods.length
          )
            throw Error("config");
          const defaults = defaultInfo.settings;
          update({
            ...v,
            settings: {
              ...defaults,
              ...v.settings,
              company: { ...defaults.company, ...v.settings.company },
              pricing: { ...defaults.pricing, ...v.settings.pricing },
              daily_rates: {
                ...defaults.daily_rates,
                ...v.settings.daily_rates,
              },
            },
          });
          lastFull = Date.now();
          connect(true);
          report("");
        } else
          update((prev) => ({
            ...prev,
            online: v.online === true,
            unknown: v.unknown,
          }));
      } catch (e: any) {
        if (!live) return;
        update((prev) => ({ ...prev, online: false, unknown: true }));
        if (full) {
          lastFull = 0;
          connect(false);
          report(
            e.message === "versao"
              ? "Atualize a página para carregar a nova versão."
              : e.message === "config"
                ? "Confira as formas de pagamento com o motorista."
                : "Não foi possível atualizar os dados. Você pode preencher o agendamento.",
          );
        }
      } finally {
        pending = false;
      }
    }
    refresh(true);
    const visible = () => {
      if (!document.hidden) refresh(true);
    };
    const t = setInterval(() => {
      if (page !== "#motorista" && !page.startsWith("#acompanhar")) refresh();
    }, 20000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", visible);
    };
  }, [page, attempt]);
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
  const home = !["#tarifas", "#sobre", "#servicos"].includes(page);
  const [addr, setAddr] = state({ from: "", to: "" });

  return (
    <>
      <header>
        <nav className="wrap">
          <Logo />
          {page === "#motorista" ? (
            <a className="btn outline" href="#inicio">
              Passageiro
            </a>
          ) : (
            <>
              <div className="links">
                <a href="#inicio">Início</a>
                <a href="#tarifas">Tarifas</a>
                <a href="#sobre">Motorista</a>
              </div>
              {page.startsWith("#acompanhar") || !home ? (
                <a className="btn outline" href="#inicio">
                  <ChevronLeft /> Início
                </a>
              ) : (
                <a className="btn outline" href="#acompanhar">
                  <Route /> Acompanhar
                </a>
              )}
            </>
          )}
        </nav>
      </header>
      <Suspense fallback={<main>Carregando…</main>}>
        {page === "#motorista" ? (
          <Admin />
        ) : page.startsWith("#acompanhar") ? (
          <Track key={page} page={page} wa={wa} driver={info.driver} />
        ) : (
          <>
            <div hidden={!home}>
              <Order
                key={JSON.stringify(addr)}
                {...{ addr, info, online, connected, wa, connectionError }}
                reconnect={() => {
                  report("");
                  retry(attempt + 1);
                }}
              />
            </div>
            {page === "#servicos" && (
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
            )}
            {page === "#tarifas" && (
              <section className="wrap block" id="tarifas">
                <h2>Tarifas de Alphaville</h2>
                <p>
                  Para outras origens, consulte Mateus. Viagens por km
                  consideram ida e volta a{" "}
                  {cash(info.settings.pricing.price_per_km)}/km, mais pedágios.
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
            )}
            {page === "#sobre" && (
              <section className="wrap block row profile city" id="sobre">
                <img src={d.avatar_url || "/512.png"} alt="" />
                <div>
                  <h2>{d.display_name}</h2>
                  <p>
                    {d.bio ||
                      "Atendimento direto com seu motorista particular."}
                  </p>
                  <p>
                    {d.vehicle_model} · {d.vehicle_year} · {d.vehicle_color}
                  </p>
                  <a className="btn outline" href={wa}>
                    <MessageCircle /> Conversar no WhatsApp
                  </a>
                </div>
              </section>
            )}
          </>
        )}
      </Suspense>
      {page === "#sobre" ? (
        <footer className="wrap">
          <Logo />
          <a href={"mailto:" + c.email}>{c.email}</a>
          <a href={wa}>+{c.whatsapp}</a>
          <span>CNPJ {c.cnpj || "62.038.770/0001-80"}</span>
          <a href="#motorista">
            <UserRound /> Área do motorista
          </a>
        </footer>
      ) : home && !page.startsWith("#acompanhar") && page !== "#motorista" ? (
        <div className="quick">
          <a href="#tarifas">Tarifas</a>
          <a href="#servicos">Serviços</a>
          <a href="#sobre">Sobre</a>
          <a href="#motorista">Motorista</a>
        </div>
      ) : null}
    </>
  );
}
function Track({ page, wa, driver }) {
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
    let done = false;
    let loading = false;
    const load = () => {
      if (loading) return;
      loading = true;
      return api({ op: "track", token })
        .then((v) => {
          if (live) {
            done =
              ["cancelled", "completed", "rejected"].includes(v.status) ||
              (v.status === "pending" &&
                v.offer_until &&
                Date.parse(v.offer_until) < v.server);
            set(v);
            msg("");
          }
        })
        .catch((e) => {
          if (live) msg(e.message);
        })
        .finally(() => {
          loading = false;
        });
    };
    load();
    const resume = () => {
      if (!document.hidden && !done) load();
    };
    document.addEventListener("visibilitychange", resume);
    const t = setInterval(() => {
      if (!done && !document.hidden) load();
    }, 5000);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", resume);
      clearInterval(t);
    };
  }, [token]);
  if (r)
    return (
      <main className="tracking">
        <Journey {...{ r, token, wa, driver, err }} />
      </main>
    );
  return (
    <main>
      <h2>Acompanhar corrida</h2>
      {err ? (
        <p role="alert">{err}</p>
      ) : (
        <p>
          {token ? "Consultando pedido…" : "Abra o link privado do seu pedido."}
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
