self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate")
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            "Castrioto • Sem conexão. Reconecte e atualize para consultar a agenda.",
            { headers: { "Content-Type": "text/plain;charset=utf-8" } },
          ),
      ),
    );
});
self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let v = {};
  try {
    v = e.data.json();
  } catch {}
  const target = v.url === "#motorista" ? "#motorista" : "#acompanhar";
  const urgent = v.urgent && Date.now() < v.expires;
  e.waitUntil(
    self.registration.showNotification("Castrioto Transportes", {
      body:
        v.expires < Date.now()
          ? "Confira os pedidos atualizados."
          : v.text || "Há uma atualização na sua corrida.",
      icon: "/192.png?v=31",
      tag: urgent ? "nova-corrida" : target + "-" + Date.now(),
      renotify: true,
      silent: false,
      requireInteraction: !!urgent,
      vibrate: urgent ? [500, 180, 500, 200, 500, 180, 500] : [300, 150, 300],
      data: target,
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const hash =
    e.notification.data === "#motorista" ? "#motorista" : "#acompanhar";
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find(
        (c) => new URL(c.url).hash.split("/")[0] === hash,
      );
      if (existing) return existing.focus();
      return self.clients.openWindow("/" + hash);
    })(),
  );
});
