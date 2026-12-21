import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
export default function MapView({
  x,
  path,
  mark,
  follow = false,
  driver = null as any,
}) {
  const el = useRef<HTMLDivElement>(null),
    fn = useRef(mark),
    ref = useRef<any>(null);
  fn.current = mark;
  const [fail, error] = useState(false);
  useEffect(() => {
    const m = L.map(el.current!, {
      scrollWheelZoom: false,
      zoomControl: false,
    }).setView([-23.505, -46.852], 13);
    L.control.zoom({ position: "topright" }).addTo(m);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    })
      .on("tileerror", () => error(true))
      .on("tileload", () => error(false))
      .addTo(m);
    m.on("click", (e) => fn.current?.([e.latlng.lng, e.latlng.lat]));
    ref.current = [m, L.layerGroup().addTo(m)];
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(el.current!);
    return () => {
      obs.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    let [m, l] = ref.current;
    l.clearLayers();
    const swap = ([a, b]): L.LatLngTuple => [b, a];
    const pts = [x.a, x.b, driver].filter(Boolean).map(swap);
    if (path?.length) {
      L.polyline(path.map(swap), { color: "#09405c", weight: 9 }).addTo(l);
      L.polyline(path.map(swap), { color: "#00cee4", weight: 5 }).addTo(l);
    }
    [x.a, x.b, driver].forEach((p, i) => {
      if (p)
        L.marker(swap(p), {
          icon: L.divIcon({
            className: "pin pin" + i,
            iconSize: [30, 30],
            html: [
              "A",
              "B",
              '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 16v-5l2-1 2-5h10l2 5 2 1v5H3ZM5 10h14M6 16v3m12-3v3M6 13h2m8 0h2"/></svg>',
            ][i],
          }),
        }).addTo(l);
    });
    if (follow && driver) m.setView(swap(driver), 17, { animate: false });
    else if (pts.length)
      m.fitBounds(path?.length ? [...path.map(swap), ...pts] : pts, {
        padding: [42, 42],
        maxZoom: 16,
        animate: false,
      });
  }, [JSON.stringify([x.a, x.b, driver]), path, follow]);
  return (
    <div className="mapbox">
      <div ref={el} style={{ height: "100%", isolation: "isolate" }} />
      {fail && (
        <small className="mapfail">Mapa indisponível. Confira a conexão.</small>
      )}
    </div>
  );
}
