import { googleMaps, waze } from "./trip.mjs";
import { useState } from "react";
import { Navigation } from "lucide-react";
export default function Navigate({ r, leg }) {
  const [fav, set] = useState(() => {
    try {
      return localStorage.getItem("castrioto.nav");
    } catch {
      return null;
    }
  });
  const apps = [
    ["Waze", waze(r, leg)],
    ["Google Maps", googleMaps(r, leg)],
  ];
  if (fav === "Google Maps") apps.reverse();
  return (
    <div className="navChoice">
      <small>Navegar até o {leg === "origin" ? "embarque" : "destino"}</small>
      <div>
        {apps.map(([name, url]) => (
          <a
            className={"btn " + (fav === name ? "" : "outline")}
            key={name}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              set(name);
              try {
                localStorage.setItem("castrioto.nav", name);
              } catch {}
            }}
          >
            <Navigation size={16} />
            {name}
          </a>
        ))}
      </div>
      <small>
        {fav ? "Preferido neste aparelho · " + fav + ". " : ""}Volte ao painel
        para atualizar a corrida. O GPS pode pausar em segundo plano.
      </small>
    </div>
  );
}
