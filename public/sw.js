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
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith("castrioto") && name !== "castrioto-diagnostico") await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener("push", (e) => {
  let v = {};
  try {
    v = e.data.json();
  } catch {}
  const target = v.url === "#motorista" ? "#motorista" : "#acompanhar";
  const urgent = v.urgent && Date.now() < v.expires;
  if (v.offer && !urgent) return;
  const shown = self.registration.showNotification(
    v.test
      ? "Teste de alerta"
      : urgent
        ? "Nova corrida · Castrioto"
        : "Castrioto Transportes",
    {
      body:
        v.expires < Date.now()
          ? "Confira os pedidos atualizados."
          : v.text || "Há uma atualização na sua corrida.",
      icon: "/castrioto-v34-192.png",
      tag: v.test
        ? "castrioto-teste"
        : v.offer
          ? "corrida-" + v.offer
          : urgent
            ? "nova-corrida"
            : target + "-" + Date.now(),
      renotify: true,
      silent: false,
      requireInteraction: !!urgent,
      vibrate: urgent
        ? [650, 180, 650, 180, 650, 240, 650, 180, 650]
        : [300, 150, 300],
      data: target,
    },
  );
  if (!v.test) {
    e.waitUntil(shown);
    return;
  }
  e.waitUntil(
    Promise.resolve(shown).then(async () => {
      const cache = await caches.open("castrioto-diagnostico");
      await cache.put(
        "/push-test-receipt",
        new Response(JSON.stringify({ time: Date.now() })),
      );
      const pages = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const page of pages) page.postMessage({ type: "push-test" });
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
