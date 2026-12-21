import { useState, useEffect } from "react";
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
  useEffect(() => {
    save("");
    set("");
  }, [token]);
  async function opt() {
    if (!token) unlock();
    wait(true);
    try {
      if (
        !("PushManager" in window) ||
        !("Notification" in window) ||
        !navigator.serviceWorker
      )
        throw Error("Use o Chrome atualizado no Android e instale o app.");
      const permission =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;
      if (permission !== "granted")
        throw Error(
          "No Chrome, abra as permissões deste site e permita Notificações. No Android, confira também as notificações do app e do Chrome.",
        );
      set("Registrando aparelho…");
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
      set(
        token
          ? "Alertas ativados."
          : "Aparelho registrado. Teste com a tela bloqueada.",
      );
    } catch (e: any) {
      save("");
      set(e.message);
    } finally {
      wait(false);
    }
  }
  async function test() {
    wait(true);
    set("Bloqueie a tela agora. O servidor enviará um teste em 10 segundos.");
    try {
      await api(
        { op: "testPush", endpoint },
        (await db.auth.getSession()).data.session.access_token,
      );
      set("O serviço aceitou o envio. Confira se o alerta chegou ao aparelho.");
    } catch (e: any) {
      set(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="pushBox">
      <button type="button" className="outline" disabled={busy} onClick={opt}>
        <Bell />
        {endpoint ? "Reativar alertas" : "Ativar alertas"}
      </button>
      {!token && endpoint && (
        <button type="button" disabled={busy} onClick={test}>
          Testar em 10 s
        </button>
      )}
      {msg && <small role="status">{msg}</small>}
    </div>
  );
}
