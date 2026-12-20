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
