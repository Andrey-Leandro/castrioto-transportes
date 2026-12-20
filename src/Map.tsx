import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
export default function MapView({ x, path, mark }) {
  const el = useRef<HTMLDivElement>(null),
    fn = useRef(mark),
    ref = useRef<any>(null);
  fn.current = mark;
  useEffect(() => {
    const m = L.map(el.current!, { scrollWheelZoom: false }).setView(
      [-23.5, -46.85],
      12,
    );
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    m.on("click", (e) => fn.current([e.latlng.lng, e.latlng.lat]));
    ref.current = [m, L.layerGroup().addTo(m)];
    return () => {
      m.remove();
    };
  }, []);
  useEffect(() => {
    let [m, l] = ref.current;
    l.clearLayers();
    const swap = ([a, b]): L.LatLngTuple => [b, a];
    const pts = [x.a, x.b].filter(Boolean).map(swap);
    if (path) L.polyline(path.map(swap), { color: "#006696" }).addTo(l);
    [x.a, x.b].forEach((p, i) => {
      if (p)
        L.circleMarker(swap(p), {
          radius: 10,
          fillOpacity: 1,
          color: i ? "#002331" : "#008594",
        })
          .bindTooltip(i ? "B" : "A", { permanent: true })
          .addTo(l);
    });
    if (pts.length)
      m.fitBounds(path ? path.map(swap) : pts, {
        padding: [30, 30],
        maxZoom: 16,
      });
  }, [x.a, x.b, path]);
  return (
    <div
      ref={el}
      style={{ height: 280, isolation: "isolate", marginTop: 12 }}
    />
  );
}
