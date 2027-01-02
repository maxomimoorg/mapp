// MapView: componente React SNELLO.
// Si occupa solo del ciclo di vita (creare/distruggere la mappa) e del layout.
// Il lavoro vero è delegato ai sottomoduli:
//   layers/BasemapLayer   -> sfondo online (MapLibre) o offline (Natural Earth)
//   layers/MarkerLayer    -> marker dei segnalibri e raggruppamento
//   gestures/pointer-manager -> tap e pressione prolungata (nuovo segnalibro)
//   controls/*            -> pulsanti React sopra la mappa
import { useEffect, useRef, useState } from "react";
import type * as LType from "leaflet";
import type { Bookmark, Category } from "@/lib/bookmarks/types";
import { createOnlineController, type MapTheme } from "./layers/BasemapLayer";
import { createMarkerLayer, type MarkerLayer } from "./layers/MarkerLayer";
import { createPointerManager } from "./gestures/pointer-manager";
import { FitAllButton } from "./controls/FitAllButton";
import { GpsButton } from "./controls/GpsButton";

export interface MapApi {
  flyTo: (lat: number, lng: number) => void;
  showPin: (lat: number, lng: number) => void;
  clearPin: () => void;
  fitAll: () => void;
  /** Centro attuale della mappa (per creare un segnalibro dalla Rubrica). */
  getCenter: () => { lat: number; lng: number };
  /** Porta il punto al centro solo se è fuori dall'area visibile (senza animazione). */
  ensureVisible: (lat: number, lng: number) => void;
  /** Coordinate geografiche → punto sullo schermo (clientX/clientY). */
  project: (lat: number, lng: number) => { x: number; y: number };
  /** Punto sullo schermo (clientX/clientY) → coordinate geografiche. */
  unproject: (x: number, y: number) => { lat: number; lng: number };
  /** Avvisa a ogni spostamento o zoom della mappa; restituisce la funzione per smettere. */
  onViewChange: (listener: () => void) => () => void;
}

interface Props {
  bookmarks: Bookmark[];
  photoUrls?: Record<string, string>;
  categoriesById?: Record<string, Category | undefined>;
  colorOf?: (b: Bookmark) => string;
  onCreate: (lat: number, lng: number) => void;
  onOpen?: (id: string) => void;
  onSelect?: (bookmark: Bookmark) => void;
  onReady?: (api: MapApi) => void;
  categoryOrder?: string[];
  categories?: Category[];
  mapTheme?: MapTheme;
}

/** Ciò che serve ai pulsanti React una volta che Leaflet è pronto. */
interface MapCtx {
  L: typeof LType;
  map: LType.Map;
  fitAll: () => void;
}

const PIN_HTML =
  '<div style="width:16px;height:16px;border-radius:50%;background:#ff0080;border:2.5px solid #ffffff;box-shadow:0 0 0 4px rgba(255,0,128,0.35),0 2px 6px rgba(0,0,0,0.6);"></div>';

export default function MapView(props: Props) {
  const {
    bookmarks,
    photoUrls = {},
    categoriesById,
    categoryOrder = [],
    categories = [],
    mapTheme = "dark",
  } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const markersRef = useRef<MarkerLayer | null>(null);
  const setThemeRef = useRef<((t: MapTheme) => void) | null>(null);
  const didFitRef = useRef(false);
  const [ctx, setCtx] = useState<MapCtx | null>(null);

  // Le callback cambiano a ogni render: le teniamo in un ref, così i listener
  // creati una sola volta leggono sempre la versione più recente.
  const propsRef = useRef(props);
  propsRef.current = props;

  const byId = categoriesById ?? Object.fromEntries(categories.map((c) => [c.id, c]));
  const colorOf =
    props.colorOf ??
    ((b: Bookmark) => (b.categoryId ? (byId[b.categoryId]?.color ?? "#ffffff") : "#ffffff"));

  // Passa i dati aggiornati al livello marker e, la prima volta, inquadra tutto.
  const pushData = () => {
    const layer = markersRef.current;
    if (!layer) return;
    layer.update({ bookmarks, categoryOrder, colorOf, photoUrls, categoriesById: byId });
    if (!didFitRef.current && bookmarks.length > 0) {
      didFitRef.current = true;
      ctxRef.current?.fitAll();
    }
  };
  const pushRef = useRef(pushData);
  pushRef.current = pushData;
  const ctxRef = useRef<MapCtx | null>(null);

  // --- Creazione e distruzione della mappa (una sola volta) ---
  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};

    void (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (disposed || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        zoomControl: false,
        doubleClickZoom: false,
        worldCopyJump: true,
        minZoom: 2,
      }).setView([42.6, 12.5], 3);

      const basemap = createOnlineController(L, map, () => {}, mapTheme);
      setThemeRef.current = basemap.setTheme;

      const markers = createMarkerLayer(L, map, {
        onTap: (id) => {
          const p = propsRef.current;
          if (p.onOpen) return p.onOpen(id);
          const found = p.bookmarks.find((b) => b.id === id);
          if (found) p.onSelect?.(found);
        },
      });
      const pointers = createPointerManager({
        L,
        map,
        onCreate: (lat, lng) => propsRef.current.onCreate(lat, lng),
      });
      markersRef.current = markers;

      const fitAll = () => {
        const pts = markers.allPoints();
        if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.1), { maxZoom: 20 });
      };

      // Dopo pan/zoom ricalcoliamo i gruppi. Azzeriamo anche il flag interno
      // `_moved` di Leaflet, altrimenti il primo tap su un marker andrebbe perso.
      const onSettled = () => {
        markers.scheduleLayout();
        const d = (map.dragging as unknown as { _draggable?: { _moved?: boolean } })._draggable;
        if (d) d._moved = false;
      };
      map.on("moveend zoomend", onSettled);

      // Puntino rosa per i risultati della ricerca coordinate.
      let pin: LType.Marker | null = null;
      const clearPin = () => {
        pin?.remove();
        pin = null;
      };
      const showPin = (lat: number, lng: number) => {
        clearPin();
        pin = L.marker([lat, lng], {
          icon: L.divIcon({
            className: "search-coord-pin",
            html: PIN_HTML,
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          }),
          interactive: false,
          zIndexOffset: 1000,
        }).addTo(map);
      };

      cleanup = () => {
        map.off("moveend zoomend", onSettled);
        pointers.dispose();
        markers.dispose();
        basemap.dispose();
        clearPin();
        map.remove();
        markersRef.current = null;
        setThemeRef.current = null;
        ctxRef.current = null;
      };

      ctxRef.current = { L, map, fitAll };
      setCtx(ctxRef.current);
      propsRef.current.onReady?.({
        flyTo: (lat, lng) => map.flyTo([lat, lng], Math.max(map.getZoom(), 13), { duration: 0.8 }),
        showPin,
        clearPin,
        fitAll,
        getCenter: () => {
          const c = map.getCenter();
          return { lat: c.lat, lng: c.lng };
        },
        ensureVisible: (lat, lng) => {
          if (!map.getBounds().pad(-0.15).contains([lat, lng]))
            map.setView([lat, lng], Math.max(map.getZoom(), 13), { animate: false });
        },
        project: (lat, lng) => {
          const rect = map.getContainer().getBoundingClientRect();
          const p = map.latLngToContainerPoint([lat, lng]);
          return { x: p.x + rect.left, y: p.y + rect.top };
        },
        unproject: (x, y) => {
          const rect = map.getContainer().getBoundingClientRect();
          const ll = map.containerPointToLatLng(L.point(x - rect.left, y - rect.top));
          return { lat: ll.lat, lng: ll.lng };
        },
        onViewChange: (listener) => {
          map.on("move zoom viewreset resize", listener);
          return () => {
            map.off("move zoom viewreset resize", listener);
          };
        },
      });
      pushRef.current();
    })();

    return () => {
      disposed = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Sincronizzazione dei dati ---
  useEffect(() => {
    pushData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarks, photoUrls, categoriesById, categoryOrder, categories]);

  useEffect(() => {
    setThemeRef.current?.(mapTheme);
  }, [mapTheme]);

  return (
    <>
      <div ref={containerRef} className="absolute inset-0" />
      {ctx && (
        <div className="pointer-events-none absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-[1200]">
          <div className="custom-dark-bar flex-col pointer-events-auto">
            <FitAllButton onFit={ctx.fitAll} />
            <GpsButton L={ctx.L} map={ctx.map} />
          </div>
        </div>
      )}
    </>
  );
}
