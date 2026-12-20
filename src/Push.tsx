import { useState } from "react";
import { Bell } from "lucide-react";
import { api, db } from "./common";
export default function Push({ token = "" }) {
  const [msg, set] = useState("");
  async function opt() {
    try {
      if (
        !("PushManager" in window) ||
        !("Notification" in window) ||
        !navigator.serviceWorker
      )
        throw Error(
          "Use um navegador compatível e instale o app na tela inicial.",
        );
      if ((await Notification.requestPermission()) !== "granted")
        throw Error("Autorize notificações nas permissões do site.");
      set("Ativando…");
      const { key } = await api({ op: "pushKey" });
      if (!key) throw Error("Falta configurar VAPID no Netlify.");
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      await api(
        { op: "subscribe", token, sub },
        token ? "" : (await db.auth.getSession()).data.session.access_token,
      );
      set("Alertas ativados neste aparelho.");
    } catch (e: any) {
      set(e.message);
    }
  }
  return (
    <>
      <button type="button" className="outline" onClick={opt}>
        <Bell /> Ativar alertas
      </button>
      <small role="status">{msg}</small>
    </>
  );
}
