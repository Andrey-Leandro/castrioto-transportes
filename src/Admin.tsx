import Navigate from "./Navigate";
import { VerifyPix } from "./Pix";
import { needsPix } from "./trip.mjs";
import { unlock, enableDriverAlerts } from "./alerts";
import Cockpit from "./Cockpit";
import { useEffect, useState, useRef } from "react";
import {
  db,
  recovery,
  query,
  api,
  gps,
  cash,
  dateSP,
  status,
  expired,
  serverTime,
  when,
  pay,
} from "./common";
const tabs = [
  "Pedidos",
  "Agenda",
  "Histórico",
  "Financeiro",
  "Tarifas",
  "Perfil",
];
const obj = (e) => Object.fromEntries(new FormData(e.currentTarget));
async function pages(table, key) {
  let rows: any[] = [];
  for (let i = 0; ; i += 500) {
    let a = await query(
      db
        .from(table)
        .select("*")
        .order(key, { ascending: false })
        .order("id")
        .range(i, i + 499),
    );
    rows.push(...a);
    if (a.length < 500) return rows;
  }
}
async function upload(file, uid) {
  if (
    file.size > 5242880 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("Use PNG, JPG ou WebP até 5 MB.");
  const im = await createImageBitmap(file),
    s = Math.min(im.width, im.height);
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  c.getContext("2d")!.drawImage(
    im,
    (im.width - s) / 2,
    (im.height - s) / 2,
    s,
    s,
    0,
    0,
    512,
    512,
  );
  im.close();
  const b = await new Promise<Blob>((ok, no) =>
    c.toBlob(
      (v) => (v ? ok(v) : no(Error("Falha na imagem"))),
      "image/webp",
      0.85,
    ),
  );
  const bucket = db.storage.from("driver-avatars"),
    path = uid + "/" + crypto.randomUUID() + ".webp";
  await query(bucket.upload(path, b));
  return bucket.getPublicUrl(path).data.publicUrl;
}
export default function Admin() {
  if (!db)
    return (
      <main>
        Configure as variáveis públicas do Supabase para acessar o painel.
      </main>
    );
  return <Session />;
}
function Session() {
  const [uid, user] = useState(""),
    [notice, msg] = useState(""),
    [mode, setMode] = useState(recovery ? "password" : "login");
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((ev, s) => {
      user(s?.user.id || "");
      if (ev === "PASSWORD_RECOVERY") setMode("password");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (uid && mode !== "password") return <Panel key={uid} uid={uid} />;
  async function login(e) {
    e.preventDefault();
    let { email, password } = obj(e);
    try {
      if (mode === "login")
        await query(db.auth.signInWithPassword({ email, password }));
      else if (mode === "password") {
        await query(db.auth.updateUser({ password }));
        setMode("login");
      } else {
        await query(
          db.auth.resetPasswordForEmail(email, {
            redirectTo: location.origin + "/",
          }),
        );
        msg("Se houver uma conta, verifique o e-mail.");
        setMode("login");
      }
    } catch {
      msg(
        "Não foi possível concluir. Confira os dados ou solicite outro link.",
      );
    }
  }
  return (
    <main>
      <h2>Área do motorista</h2>
      <form onSubmit={login}>
        {mode !== "password" && (
          <label>
            E-mail
            <input type="email" name="email" required />
          </label>
        )}
        {mode !== "reset" && (
          <label>
            {mode === "password" ? "Nova senha" : "Senha"}
            <input
              name="password"
              type="password"
              required
              minLength={mode === "password" ? 10 : 1}
            />
          </label>
        )}
        <button>
          {mode === "login"
            ? "Entrar"
            : mode === "reset"
              ? "Enviar link"
              : "Salvar senha"}
        </button>
      </form>
      {mode !== "password" && (
        <button
          className="outline"
          onClick={() => setMode(mode === "login" ? "reset" : "login")}
        >
          {mode === "login" ? "Esqueci a senha" : "Voltar"}
        </button>
      )}
      <p>{notice}</p>
    </main>
  );
}
function Panel({ uid }) {
  const [s, save] = useState<any>(),
    [tip, msg] = useState(""),
    [busy, wait] = useState(false),
    [tab, select] = useState(6),
    [month, period] = useState(dateSP(Date.now()).slice(0, 7)),
    [alert, setAlert] = useState(""),
    [filter, search] = useState("");
  const gesture = useRef({ x: 0, drag: false });
  const generation = useRef(0);
  const operating = useRef(false);
  async function load() {
    const ticket = ++generation.current;
    const d = await query(
      db.from("drivers").select("*").eq("user_id", uid).maybeSingle(),
    );
    if (!d) throw Error("Conta sem acesso. Confira o SQL 007.");
    const [rides, expenses, fares, settings, zones] = await Promise.all([
      pages("rides", "created_at"),
      pages("expenses", "spent_on"),
      query(db.from("fixed_fares").select("*").order("destination")),
      query(db.from("settings").select("*")),
      query(db.from("fare_zones").select("*")),
    ]);
    if (ticket !== generation.current) return;
    save({
      d,
      rides,
      expenses,
      fares,
      zones,
      config: Object.fromEntries(settings.map((o) => [o.key, o.value])),
    });
  }
  async function run(fn) {
    if (operating.current) return;
    operating.current = true;
    wait(true);
    msg("");
    let note = "";
    try {
      note = await fn();
      await load();
      msg(note || "Atualizado.");
    } catch (e: any) {
      // Uma resposta perdida não prova que a escrita falhou.
      try { await load(); } catch {}
      msg(note ? note + " Ainda não conseguimos atualizar a lista. Confira a conexão." : e.message || "Não foi possível confirmar. Confira a lista antes de tentar novamente.");
    } finally {
      operating.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    const reload = () => load().catch((e) => msg(e.message));
    reload();
    let c = db
      .channel("painel")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rides" },
        reload,
      )
      .subscribe();
    const resume = () => {
      if (!document.hidden) reload();
    };
    document.addEventListener("visibilitychange", resume);
    let t = setInterval(resume, 15000);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", resume);
      db.removeChannel(c);
    };
  }, []);
  useEffect(() => {
    if (!["available", "busy"].includes(s?.d.status)) return;
    let live = true;
    async function send() {
      try {
        let p = await gps();
        if (!live) return;
        await sendGPS(p);
        setAlert("GPS atualizado às " + new Date().toLocaleTimeString("pt-BR"));
      } catch {
        setAlert(
          "Sem GPS preciso. Mantenha a tela ativa e confira a permissão.",
        );
      }
    }
    send();
    const resume = () => {
      if (!document.hidden) send();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    let t = setInterval(send, 30000);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      clearInterval(t);
    };
  }, [s?.d.status]);
  async function sendGPS(p) {
    if (p.accuracy > 100)
      throw Error("Precisão insuficiente. Tente ao ar livre.");
    await query(
      db.rpc("update_driver_location", {
        p_latitude: p.latitude,
        p_longitude: p.longitude,
        p_accuracy_m: p.accuracy,
      }),
    );
  }
  async function toggle() {
    unlock();
    if (s.d.status === "offline") await enableDriverAlerts();
    let available = s.d.status === "available",
      p = available ? null : await gps();
    if (p && p.accuracy > 100) throw Error("GPS impreciso. Tente novamente.");
    await query(
      db.rpc("set_driver_status", {
        p_status: available ? "offline" : "available",
      }),
    );
    if (p)
      try {
        await sendGPS(p);
      } catch (e) {
        await query(db.rpc("set_driver_status", { p_status: "offline" }));
        throw e;
      }
  }
  const logout = (
    <button className="outline" onClick={() => db.auth.signOut()}>
      Sair
    </button>
  );
  if (!s)
    return (
      <main>
        {tip || "Consultando painel…"} {logout}
      </main>
    );
  const { d, rides, expenses, config, fares, zones } = s;
  const hist = (r) =>
    expired(r) || ["completed", "rejected", "cancelled"].includes(r.status);
  const upcoming = (r) =>
    r.status === "accepted" && r.ride_type === "scheduled";
  const items = rides.filter((r) =>
    tab === 2
      ? hist(r) &&
        [r.customer_name, r.customer_phone, r.customer_cpf, r.destination_address]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase())
      : !hist(r) && (tab === 1 ? upcoming(r) : !upcoming(r)),
  );
  if (tab === 1)
    items.sort(
      (a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at),
    );
  async function act(r, a, offered?: string) {
    if (a === "pix") {
      const defined = Number(r.final_price) > 0;
      const amount = defined
        ? Number(r.final_price)
        : Number(prompt("Defina o valor do Pix em reais")?.replace(",", "."));
      if (!(amount > 0)) throw Error("Informe o valor da corrida.");
      if (
        defined &&
        !confirm(
          "Confira o extrato bancário. Recebeu " +
            cash(amount) +
            " deste passageiro? Esta confirmação libera o início da viagem.",
        )
      )
        return;
      await query(
        db.rpc("driver_pix", {
          p_id: r.id,
          p_amount: amount,
          p_confirm: defined,
        }),
      );
      return;
    }
    if (a === "start" && needsPix(r))
      throw Error("Confira o recebimento do Pix antes de iniciar.");
    if (
      a === "cancel" &&
      r.pix_confirmed_at &&
      !confirm("Pix recebido. O estorno é manual. Continuar o cancelamento?")
    )
      return;

    let amount: any = null,
      reason: string | null = null;
    if (a === "complete" && r.pix_confirmed_at) {
      amount = Number(r.final_price);
    } else if (a === "accept" || a === "complete") {
      let input =
        offered ??
        prompt(
          "Valor final em reais, incluindo pedágios. Confirme a tarifa e a rota com o cliente.",
          String(r.final_price ?? r.estimated_price ?? ""),
        );
      if (input === null) return;
      amount = Number(input.replace(",", "."));
      if (
        !input.trim() ||
        !Number.isFinite(amount) ||
        amount < 0 ||
        amount > 99999999 ||
        Number(amount.toFixed(2)) !== amount ||
        (r.pix_required && amount === 0)
      )
        throw Error("Informe um valor válido em reais antes de aceitar.");
      if (a === "accept" && r.ride_type === "immediate") {
        const { data } = await db.auth.getSession();
        if (!data.session) throw Error("Sessão expirada. Entre novamente.");
        const refresh = () => api({ op: "refresh", id: r.id }, data.session.access_token);
        let fresh = false;
        if (!r.gps_checked_at || serverTime() - Date.parse(r.gps_checked_at) >= 60000) {
          await sendGPS(await gps());
          fresh = true;
        }
        try { await refresh(); }
        catch (error: any) {
          if (fresh || !/Atualize o GPS|Aguardando atualização do GPS/.test(error.message)) throw error;
          await sendGPS(await gps());
          await refresh();
        }
      }
    } else if (["cancel", "reject"].includes(a)) {
      reason = prompt("Motivo para o cliente");
      if (reason === null) return;
    } else if (a === "mark_paid" && !confirm("Confirmar recebimento?")) return;
    let recoveredStatus = "";
    try {
      await query(db.rpc("manage_ride", {
        p_ride_id: r.id, p_action: a,
        p_final_price: amount, p_reason: reason,
      }));
    } catch (error) {
      if (a !== "accept") throw error;
      // Read after an uncertain write before offering another attempt.
      let current;
      try {
        current = await query(db.from("rides").select("id,status,final_price")
          .eq("id",r.id).maybeSingle());
      } catch { throw error; }
      if (!current || Number(current.final_price) !== amount ||
          !["accepted","on_the_way","arrived","in_progress","completed"].includes(current.status))
        throw error;
      recoveredStatus = current.status;
    }

    // A RPC de aceite confirmou a gravação, ou a leitura posterior a confirmou. Atualize imediatamente o cartão
    // sem depender da navegação nem de uma nova leitura.
    let note = "";
    const apply = (status) => {
      generation.current++;
      save((prev) => ({
        ...prev,
        d: r.ride_type === "immediate" && a === "accept" ? {...prev.d,status:"busy"} : prev.d,
        rides: prev.rides.map((item) => item.id === r.id
          ? {...item,status,final_price:amount ?? item.final_price}
          : item),
      }));
    };
    if (a === "accept") {
      apply(recoveredStatus || "accepted");
      if (r.ride_type === "immediate") select(6);
      note = recoveredStatus === "accepted" && r.ride_type === "immediate" && !r.queued ? "Corrida aceita. Toque em Ir ao embarque para continuar." : "Corrida aceita.";
    }
    if (a === "accept" && r.ride_type === "immediate" && !r.queued && !recoveredStatus) {
      try {
        await query(db.rpc("manage_ride", {
          p_ride_id: r.id, p_action: "on_the_way",
          p_final_price: null, p_reason: null,
        }));
        apply("on_the_way");
      } catch {
        note = "Corrida aceita. Toque em Ir ao embarque para continuar.";
      }
    }
    if (a === "on_the_way" || a === "start") select(6);
    if (a !== "mark_paid") {
      // O alerta é secundário; falha de envio não desfaz o aceite.
      void db.auth.getSession().then(({data}) => {
        if (data.session) return api({op:"notify",id:r.id},data.session.access_token);
      }).catch(() => {});
    }
    return note;

  }
  const acts = {
    pending: ["accept", "reject"],
    accepted: ["on_the_way", "cancel"],
    on_the_way: ["arrived", "cancel"],
    arrived: ["start", "cancel"],
    in_progress: ["complete"],
    completed: ["mark_paid"],
  };
  const labels = {
    accept: "Aceitar",
    reject: "Recusar",
    on_the_way: "Sair para buscar",
    cancel: "Cancelar",
    arrived: "Cheguei",
    start: "Iniciar",
    complete: "Finalizar",
    mark_paid: "Registrar recebimento",
  };
  const paid = rides.filter(
      (r) =>
        r.payment_status === "paid" &&
        dateSP(r.paid_at || r.completed_at).startsWith(month),
    ),
    cost = expenses.filter((o) => o.spent_on.startsWith(month));
  const income = paid.reduce((a, r) => a + Number(r.final_price), 0),
    spent = cost.reduce((a, o) => a + Number(o.amount), 0);
  async function pdf() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    let y = 22;
    const line = (str, size = 11) => {
      doc.setFontSize(size);
      for (let part of doc.splitTextToSize(str, 170)) {
        if (y > 275) {
          doc.addPage();
          y = 22;
        }
        doc.text(part, 18, y);
        y += 8;
      }
    };
    doc.setTextColor(0, 101, 119);
    line("CASTRIOTO   /   " + month, 20);
    line(
      "Recebido " +
        cash(income) +
        "     Despesas " +
        cash(spent) +
        "     Saldo " +
        cash(income - spent),
      12,
    );
    doc.setTextColor(25, 34, 43);
    line("Recebimentos", 15);
    paid.forEach((r) =>
      line(
        when(r.paid_at || r.completed_at) +
          "   #" +
          r.id.slice(0, 8) +
          "   " +
          pay[r.payment_method] +
          "   " +
          cash(r.final_price),
      ),
    );
    line("Despesas", 15);
    cost.forEach((o) =>
      line(o.spent_on + "   " + o.description + "   " + cash(o.amount)),
    );
    doc.save("Castrioto-" + month + ".pdf");
  }
  const setting = (key, value) =>
    query(
      db
        .from("settings")
        .update({ value, updated_at: new Date().toISOString() })
        .eq("key", key),
    );
  return (
    <main className="admin">
      <div className="row spread">
        <h2>{d.display_name}</h2>
        {logout}
      </div>
      <div className="driverPower">
        <button
          type="button"
          className="power"
          role="switch"
          aria-label="Disponibilidade do motorista"
          aria-checked={d.status !== "offline"}
          disabled={busy || d.status === "busy"}
          onPointerDown={(e) => {
            gesture.current = { x: e.clientX, drag: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const delta = e.clientX - gesture.current.x;
            if (Math.abs(delta) < 18) return;
            gesture.current.drag = true;
            if (
              (delta > 0 && d.status === "offline") ||
              (delta < 0 && d.status === "available")
            )
              run(toggle);
          }}
          onClick={(e) => {
            if (!e.detail || !gesture.current.drag) run(toggle);
            gesture.current.drag = false;
          }}
        >
          <span>{d.status === "offline" ? "OFF" : "ON"}</span>
        </button>
        <div>
          <b>
            {d.status === "busy"
              ? "Em atendimento"
              : d.status === "available"
                ? "Você está online"
                : "Você está offline"}
          </b>
          <small>
            {d.status === "offline"
              ? "Agendamentos habilitados"
              : alert || "Atualizando GPS…"}
          </small>
        </div>
      </div>
      <div className="driverTabs">
        {[6, 0, 1].map((i) => (
          <button
            key={i}
            className={tab === i ? "" : "outline"}
            onClick={() => select(i)}
          >
            {i === 6 ? "Corrida" : tabs[i]}
            {i === 0
              ? " · " + rides.filter((r) => !hist(r) && !upcoming(r)).length
              : ""}
          </button>
        ))}
        <select
          aria-label="Outras áreas"
          value={tab >= 2 && tab <= 5 ? tab : ""}
          onChange={(e) => select(Number(e.target.value))}
        >
          <option disabled value="">
            Mais
          </option>
          {tabs.slice(2).map((v, i) => (
            <option value={i + 2} key={v}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {tip && (
        <aside role="alert" onClick={() => msg("")}>
          {tip} ×
        </aside>
      )}
      <Cockpit
        {...{ s, act, run, busy, select, sendGPS }}
        error={tip}
        visible={tab === 6}
      />
      <fieldset disabled={busy} key={tab}>
        {tab === 2 && (
          <input
            placeholder="Buscar nome, telefone ou destino"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        )}
        {tab < 3 &&
          (!items.length ? (
            <p>Nenhuma corrida nesta lista.</p>
          ) : (
            items.map((r) => (
              <article key={r.id}>
                <em>
                  {r.queued && r.status === "accepted" ? "Na fila" : status(r)}{" "}
                  · #{r.id.slice(0, 8)}
                </em>
                <h3>
                  {r.customer_name} · {r.service}
                </h3>
                <p>CPF: {r.customer_cpf || "Não informado (pedido anterior)"}</p>
                <b>
                  {r.scheduled_at
                    ? when(r.scheduled_at)
                    : "Imediata • " + when(r.created_at)}
                </b>
                <p>
                  {r.origin_address} → {r.destination_address}
                </p>
                {!hist(r) && r.status !== "pending" && !r.queued && (
                  <Navigate
                    r={r}
                    leg={r.status === "in_progress" ? "destination" : "origin"}
                  />
                )}
                <VerifyPix {...{ r, act, run, busy }} />
                <p>
                  {r.passengers} passageiro(s) ·{" "}
                  {r.distance_km && r.distance_km + " km · "}
                  {r.estimated_minutes} min ·{" "}
                  {cash(r.final_price ?? r.estimated_price)} ·{" "}
                  {pay[r.payment_method]}{" "}
                  {r.payment_status === "paid" ? "✓ recebido" : ""}
                </p>
                <small>
                  {r.notes} {r.rejection_reason}
                </small>
                <div className="row tabs">
                  <a
                    className="btn outline"
                    href={"https://wa.me/55" + r.customer_phone}
                  >
                    WhatsApp
                  </a>
                  {!expired(r) &&
                    (r.payment_status !== "paid" || r.status !== "completed") &&
                    (r.queued && r.status === "accepted"
                      ? ["cancel"]
                      : acts[r.status]
                    )
                      ?.filter((a) => a !== "start" || !needsPix(r))
                      .map((a, i) => (
                        <button
                          key={a}
                          className={i ? "outline" : ""}
                          onClick={() => run(() => act(r, a))}
                        >
                          {labels[a]}
                        </button>
                      ))}
                </div>
              </article>
            ))
          ))}
        {tab === 3 && (
          <>
            <input
              type="month"
              aria-label="Mês"
              value={month}
              onChange={(e) => period(e.target.value)}
            />
            <h3>Saldo {cash(income - spent)}</h3>
            <p>
              Recebido {cash(income)} · Despesas {cash(spent)}
            </p>
            <button onClick={() => run(pdf)}>Baixar relatório PDF</button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = obj(e),
                  el = e.currentTarget;
                run(async () => {
                  await query(
                    db.from("expenses").insert({ ...f, driver_id: d.id }),
                  );
                  el.reset();
                });
              }}
            >
              <label>
                Despesa
                <input required name="description" maxLength={100} />
              </label>
              <div className="two">
                <input
                  required
                  name="spent_on"
                  type="date"
                  defaultValue={dateSP(Date.now())}
                />
                <input
                  name="amount"
                  required
                  type="number"
                  step=".01"
                  min=".01"
                  placeholder="R$"
                />
              </div>
              <button>Registrar despesa</button>
            </form>
            {cost.map((o) => (
              <p key={o.id}>
                {o.spent_on} · {o.description} · {cash(o.amount)}{" "}
                <button
                  className="outline"
                  onClick={() =>
                    confirm("Excluir despesa?") &&
                    run(() =>
                      query(db.from("expenses").delete().eq("id", o.id)),
                    )
                  }
                >
                  Excluir
                </button>
              </p>
            ))}
          </>
        )}
        {tab === 4 && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = obj(e);
                run(async () => {
                  await setting("pricing", {
                    ...config.pricing,
                    price_per_km: +f.km,
                  });
                  await setting("daily_rates", {
                    ...config.daily_rates,
                    half_day_price: +f.half,
                    full_day_price: +f.full,
                    displacement_fee: +f.extra,
                  });
                });
              }}
            >
              <div className="two">
                {[
                  ["km", "Valor por km", config.pricing.price_per_km],
                  ["half", "5 horas", config.daily_rates.half_day_price],
                  ["full", "10 horas", config.daily_rates.full_day_price],
                  [
                    "extra",
                    "Taxa de deslocamento",
                    config.daily_rates.displacement_fee,
                  ],
                ].map(([k, t, n]) => (
                  <label key={k}>
                    {t}
                    <input
                      name={k}
                      type="number"
                      step=".01"
                      min="0"
                      required
                      defaultValue={n}
                    />
                  </label>
                ))}
              </div>
              <button>Salvar valores</button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let f = obj(e),
                  el = e.currentTarget;
                run(async () => {
                  await query(
                    db
                      .from("fixed_fares")
                      .insert({ ...f, origin: "Alphaville", active: true }),
                  );
                  el.reset();
                });
              }}
            >
              <h3>Nova tarifa de Alphaville</h3>
              <input name="destination" placeholder="Destino" required />
              <select name="zone_id">
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
              <input
                name="price"
                type="number"
                step=".01"
                min="0"
                placeholder="Preço"
                required
              />
              <button>Cadastrar</button>
            </form>
            {fares.map((f) => (
              <form
                className="fareEdit"
                key={f.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  let v = obj(e);
                  run(() =>
                    query(
                      db
                        .from("fixed_fares")
                        .update({ active: !!v.active, price: +v.price })
                        .eq("id", f.id),
                    ),
                  );
                }}
              >
                <label className="row">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={f.active}
                  />
                  {f.destination}
                </label>
                <input
                  aria-label="Preço"
                  name="price"
                  type="number"
                  required
                  min="0"
                  step=".01"
                  defaultValue={f.price}
                />
                <button>Salvar</button>
              </form>
            ))}
          </>
        )}
        {tab === 5 && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let form = e.currentTarget,
                  f = obj(e),
                  payments = new FormData(e.currentTarget).getAll("payments");
                run(async () => {
                  if (!payments.length)
                    throw Error("Selecione uma forma de pagamento.");
                  const avatar_url = f.remove
                    ? null
                    : f.photo instanceof File && f.photo.size
                      ? await upload(f.photo, uid)
                      : d.avatar_url;
                  await query(
                    db
                      .from("drivers")
                      .update({
                        avatar_url,
                        display_name: f.display_name,
                        bio: f.bio,
                        vehicle_model: f.vehicle_model,
                        vehicle_color: f.vehicle_color,
                        vehicle_year: f.vehicle_year,
                        max_pickup_km: +f.radius,
                      })
                      .eq("id", d.id),
                  );
                  if (d.avatar_url && d.avatar_url !== avatar_url) {
                    let path = d.avatar_url.split("/driver-avatars/")[1];
                    if (path?.startsWith(uid + "/"))
                      await query(
                        db.storage.from("driver-avatars").remove([path]),
                      );
                  }
                  await setting("company", {
                    ...config.company,
                    email: f.email,
                    whatsapp: f.whatsapp,
                  });
                  await setting("payment_methods", payments);
                  (form.elements.namedItem("photo") as HTMLInputElement).value =
                    "";
                  (
                    form.elements.namedItem("remove") as HTMLInputElement
                  ).checked = false;
                });
              }}
            >
              <img width="100" src={d.avatar_url || "/512.png"} alt="Perfil" />
              <label>
                Foto pública • recorte central, até 5 MB
                <input
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                />
              </label>
              <label className="row">
                <input name="remove" type="checkbox" />
                Remover foto
              </label>
              {Object.entries({
                display_name: "Nome público",
                bio: "Apresentação",
                vehicle_model: "Modelo",
                vehicle_year: "Ano",
                vehicle_color: "Cor",
              }).map(([k, t]) => (
                <label key={k}>
                  {t}
                  <input
                    required
                    name={k}
                    defaultValue={d[k]?.replace("seguranca", "segurança")}
                  />
                </label>
              ))}
              <label>
                Distância de busca em km
                <input
                  name="radius"
                  type="number"
                  min=".1"
                  max="500"
                  step=".1"
                  defaultValue={d.max_pickup_km}
                  required
                />
              </label>
              <label>
                WhatsApp com 55 e DDD
                <input
                  required
                  name="whatsapp"
                  pattern="55[0-9]{10,11}"
                  defaultValue={config.company.whatsapp}
                />
              </label>
              <label>
                E-mail público
                <input
                  type="email"
                  name="email"
                  defaultValue={config.company.email}
                  required
                />
              </label>
              <div className="row tabs">
                {Object.keys(pay).map((p) => (
                  <label className="row" key={p}>
                    <input
                      name="payments"
                      type="checkbox"
                      value={p}
                      defaultChecked={config.payment_methods.includes(p)}
                    />
                    {pay[p]}
                  </label>
                ))}
              </div>
              <button>Salvar perfil</button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let f = obj(e);
                run(() => query(db.auth.updateUser(f)));
              }}
            >
              <label>
                Nova senha
                <input
                  name="password"
                  type="password"
                  required
                  minLength={10}
                />
              </label>
              <button>Alterar senha</button>
            </form>
          </>
        )}
      </fieldset>
    </main>
  );
}
