import { useState, useEffect, useRef } from "react";
import { unlock } from "./alerts";
import { Bell } from "lucide-react";
import { api, db } from "./common";
function bytes(key) {
  const s = key.trim().replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "=".repeat((4 - (s.length % 4)) % 4)), (c) =>
    c.charCodeAt(0),
  );
}
export default function Push({ token = "" }) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false),
    [endpoint, save] = useState("");
  const lock = useRef(false);
  const [received, receipt] = useState("");
  const driverKey = "castrioto.driver.push";
  function preference() {
    try {
      return localStorage.getItem(driverKey);
    } catch {
      return null;
    }
  }
  function remember(value) {
    try {
      localStorage.setItem(driverKey, value);
    } catch {}
  }
  async function checkReceipt() {
    if (token) return;
    try {
      const r = await caches.match("/push-test-receipt");
      if (r) {
        const { time } = await r.json();
        receipt(new Date(time).toLocaleString("pt-BR"));
      }
    } catch {}
  }
  useEffect(() => {
    save("");
    set("");
    if (token) return;
    const restore = () => {
      if (document.hidden) return;
      void checkReceipt();
      if (!lock.current && preference() !== "off" && "Notification" in window) {
        if (Notification.permission === "granted") void opt(true);
        else if (Notification.permission === "denied") {
          save("");
          set(
            "Notificações bloqueadas. Permita os alertas nas configurações do site.",
          );
        } else save("");
      }
    };
    const message = (e) => {
      if (e.data?.type === "push-test") void checkReceipt();
    };
    const online = () => {
      if (preference() === "off" || !("Notification" in window)) return;
      if (Notification.permission === "granted") void opt(false);
      else if (Notification.permission === "denied")
        set(
          "O celular bloqueou os avisos. Permita notificações para receber corridas com a tela bloqueada.",
        );
      else set("Permita os avisos para receber chamadas com a tela bloqueada.");
    };
    window.addEventListener("castrioto-online", online);
    restore();
    navigator.serviceWorker?.addEventListener("message", message);
    document.addEventListener("visibilitychange", restore);
    window.addEventListener("online", restore);
    const timer = setInterval(restore, 30 * 60000);
    return () => {
      window.removeEventListener("castrioto-online", online);
      clearInterval(timer);
      navigator.serviceWorker?.removeEventListener("message", message);
      document.removeEventListener("visibilitychange", restore);
      window.removeEventListener("online", restore);
    };
  }, [token]);
  async function opt(auto = false) {
    if (lock.current) return;
    lock.current = true;
    if (!auto) {
      if (!token) unlock();
    }
    wait(true);
    try {
      if (
        !("PushManager" in window) ||
        !("Notification" in window) ||
        !navigator.serviceWorker
      )
        throw Error("Use o Chrome atualizado no Android e instale o app.");
      const permission =
        !auto && Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;
      if (permission !== "granted")
        throw Error(
          "No Chrome, abra as permissões deste site e permita Notificações. No Android, confira também as notificações do app e do Chrome.",
        );
      if (!auto) set("Registrando aparelho…");
      const { key } = await api({ op: "pushKey" });
      if (!key) throw Error("Confira as três variáveis VAPID no Netlify.");
      const applicationServerKey = bytes(key);
      await navigator.serviceWorker.register("/sw.js", {
        updateViaCache: "none",
      });
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(Error("Reabra o app e tente de novo.")),
            10000,
          ),
        ),
      ]);
      let sub = await reg.pushManager.getSubscription();
      if (auto && preference() !== "on") {
        if (!sub) return;
        const existing = await api(
          { op: "pushStatus", endpoint: sub.endpoint },
          (await db.auth.getSession()).data.session.access_token,
        );
        if (!existing.registered) return;
      }
      if (
        sub?.options.applicationServerKey &&
        String(new Uint8Array(sub.options.applicationServerKey)) !==
          String(applicationServerKey)
      ) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      await api(
        { op: "subscribe", token, sub: sub.toJSON() },
        token ? "" : (await db.auth.getSession()).data.session.access_token,
      );
      save(sub.endpoint);
      if (!token) remember("on");
      set(token ? "Alertas ativados." : "O toque já está pronto.");
    } catch (e: any) {
      save("");
      set(e.message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function disable() {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      await api(
        { op: "disablePush", endpoint },
        (await db.auth.getSession()).data.session.access_token,
      );
      remember("off");
      save("");
      set("Alertas de fundo desativados neste aparelho.");
    } catch (e: any) {
      set(e.message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function test() {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    set("Bloqueie a tela agora. O servidor enviará um teste em 10 segundos.");
    try {
      await api(
        { op: "testPush", endpoint },
        (await db.auth.getSession()).data.session.access_token,
      );
      await checkReceipt();
      set("Envio aceito. Confira o horário do último teste recebido abaixo.");
    } catch (e: any) {
      set(e.message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <div className="pushBox">
      {!endpoint ? (
        <button
          type="button"
          className="outline"
          disabled={busy}
          onClick={() => opt()}
        >
          <Bell />
          {busy ? "Conferindo…" : "Ativar alertas"}
        </button>
      ) : (
        <span className="pushOn">
          <Bell size={17} /> Alertas ativos
        </span>
      )}
      {!token && endpoint && (
        <>
          <details>
            <summary>Som e notificações</summary>
            <small>
              Com o painel aberto, o toque é automático. Com a tela bloqueada,
              vale o som de notificação do celular.
            </small>
            <button type="button" disabled={busy} onClick={test}>
              Testar em 10 s
            </button>
            <button
              type="button"
              className="outline"
              disabled={busy}
              onClick={disable}
            >
              Desativar alertas deste aparelho
            </button>
            <small>
              Último teste recebido pelo app · {received || "nenhum"}
            </small>
          </details>
        </>
      )}
      {msg && <small role="status">{msg}</small>}
    </div>
  );
}
