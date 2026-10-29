// Pulsante React "GPS": mostra la posizione dell'utente con un puntino verde.
//
// Regola di centratura stabile (una sola volta per ogni accensione):
// servono 2 rilevamenti CONSECUTIVI con precisione <= 50 m e distanti fra loro <= 30 m.
// Un rilevamento impreciso azzera il conteggio; un salto > 30 m lo fa ripartire da 1.
import { useEffect, useRef, useState } from "react";
import type * as LType from "leaflet";
import { LocateFixed } from "lucide-react";

const MAX_ACCURACY_M = 50;
const MAX_JUMP_M = 30;
const MIN_ZOOM = 16;

export function GpsButton({ L, map }: { L: typeof LType; map: LType.Map }) {
  const [active, setActive] = useState(false);
  const watchRef = useRef<number | null>(null);
  const markerRef = useRef<LType.Marker | null>(null);

  const stop = () => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    markerRef.current?.remove();
    markerRef.current = null;
    setActive(false);
  };

  // Allo smontaggio del componente spegniamo sempre il GPS (batteria!).
  useEffect(() => stop, []);

  const start = () => {
    if (!("geolocation" in navigator)) return;
    setActive(true);
    // Stato locale di questa accensione: si azzera spegnendo e riaccendendo.
    let lastGood: [number, number] | null = null;
    let goodCount = 0;
    let centered = false;

    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        const here: [number, number] = [lat, lng];

        // Il puntino segue sempre la posizione, anche se imprecisa.
        if (!markerRef.current) {
          markerRef.current = L.marker(here, {
            icon: L.divIcon({
              className: "gps-marker",
              html: '<span class="gps-pulse"></span><span class="gps-pointer"></span>',
              iconSize: [22, 22],
              iconAnchor: [11, 11],
            }),
            interactive: false,
            keyboard: false,
            zIndexOffset: 1000,
          }).addTo(map);
        } else {
          markerRef.current.setLatLng(here);
        }

        if (!(Number.isFinite(accuracy) && accuracy <= MAX_ACCURACY_M)) {
          goodCount = 0; // rilevamento impreciso: si ricomincia
          lastGood = null;
          return;
        }
        goodCount = lastGood && map.distance(lastGood, here) <= MAX_JUMP_M ? goodCount + 1 : 1;
        lastGood = here;

        if (!centered && goodCount >= 2) {
          centered = true;
          map.setView(here, Math.max(map.getZoom(), MIN_ZOOM));
        }
      },
      () => stop(),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  };

  return (
    <button
      type="button"
      className={`gps-btn${active ? " is-active" : ""}`}
      aria-label="Mostra la mia posizione"
      aria-pressed={active}
      title="Mostra la mia posizione"
      onClick={() => (watchRef.current !== null ? stop() : start())}
    >
      <LocateFixed size={18} aria-hidden="true" />
    </button>
  );
}
