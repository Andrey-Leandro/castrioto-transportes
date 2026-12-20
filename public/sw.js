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
self.addEventListener("push", (e) => {
  const { text, url } = e.data.json();
  e.waitUntil(
    self.registration.showNotification("Castrioto Transportes", {
      body: text,
      icon: "/192.png",
      vibrate: [300, 150, 300],
      data: url,
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/" + e.notification.data));
});
