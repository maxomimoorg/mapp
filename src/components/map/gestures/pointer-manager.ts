// Gestore dei puntatori (mouse, dito, penna) della mappa.
//
//   pointerdown su mappa vuota ──(1 s fermo)──▶ crea segnalibro
//   pointerdown su marker ──▶ nessun pan; il rilascio è un TAP (click di Leaflet)
//   clic destro su mappa vuota ──▶ crea subito un segnalibro
//
// I marker non si trascinano più da qui: la posizione si cambia solo con il
// pulsante «Sposta» della scheda (vedi components/map/MoveMode.tsx).
import type * as LType from "leaflet";
import { classifyPointerTarget, createLongPress } from "./long-press";

type Owner = "map" | "marker" | "ui";

export interface PointerManagerOptions {
  L: typeof LType;
  map: LType.Map;
  onCreate: (lat: number, lng: number) => void;
}

export interface PointerManager {
  dispose: () => void;
}

const MARKER_SELECTOR =
  ".leaflet-marker-icon, .bm-marker-wrap, .bm-marker, .bm-marker-cluster, .bm-cluster-badge";

export function createPointerManager({ L, map, onCreate }: PointerManagerOptions): PointerManager {
  const element = map.getContainer();
  const active = new Map<number, { type: string }>();

  const toLatLng = (clientX: number, clientY: number) => {
    const rect = element.getBoundingClientRect();
    return map.containerPointToLatLng(L.point(clientX - rect.left, clientY - rect.top));
  };

  const ownerOf = (target: EventTarget | null): Owner => {
    if (!(target instanceof Element) || !element.contains(target)) return "ui";
    if (target.closest(MARKER_SELECTOR)) return "marker";
    if (target.closest(".leaflet-control, .leaflet-popup, .leaflet-control-container")) return "ui";
    return classifyPointerTarget(target) === "map" ? "map" : "ui";
  };

  // Pressione prolungata sulla mappa vuota = nuovo segnalibro.
  const press = createLongPress((x, y) => {
    const ll = toLatLng(x, y);
    onCreate(ll.lat, ll.lng);
  });

  const onPointerDown = (ev: PointerEvent) => {
    const owner = ownerOf(ev.target);
    active.set(ev.pointerId, { type: ev.pointerType || "mouse" });

    // Due dita = pinch-zoom: annulla tutto.
    if (active.size > 1) {
      press.cancel();
      return;
    }
    if (owner === "marker") {
      press.cancel();
      ev.stopPropagation(); // Leaflet non deve iniziare il pan: il tocco è un tap sul marker
      return;
    }
    if (owner !== "map" || (ev.pointerType === "mouse" && ev.button !== 0)) {
      press.cancel();
      return;
    }
    press.start(ev.pointerId, ev.clientX, ev.clientY);
  };

  const onPointerMove = (ev: PointerEvent) => {
    press.move(ev.pointerId, ev.clientX, ev.clientY);
  };

  const onPointerUp = (ev: PointerEvent) => {
    active.delete(ev.pointerId);
    press.end(ev.pointerId);
  };

  // Tasto destro del mouse sulla mappa = crea subito un segnalibro.
  const onContextMenu = (ev: MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (ownerOf(ev.target) !== "map") return;
    const last = [...active.values()].at(-1)?.type;
    const type = (ev as PointerEvent).pointerType || last || "mouse";
    if (type !== "mouse") return; // su touch ci pensa la pressione prolungata
    press.cancel();
    const ll = toLatLng(ev.clientX, ev.clientY);
    onCreate(ll.lat, ll.lng);
  };

  // Impedisce a Leaflet/browser di gestire da soli i tocchi sui marker.
  const onLegacyDown = (ev: Event) => {
    if (ownerOf(ev.target) !== "marker") return;
    ev.stopPropagation();
    if (ev.type === "mousedown") ev.preventDefault();
  };
  const onDragStart = (ev: DragEvent) => {
    if (ownerOf(ev.target) === "marker") ev.preventDefault();
  };

  const cancelAll = () => {
    active.clear();
    press.cancel();
  };

  // Se la mappa inizia a muoversi, una pressione in attesa non è più valida.
  const onMapMove = () => press.cancel();

  element.addEventListener("pointerdown", onPointerDown, true);
  element.addEventListener("mousedown", onLegacyDown, true);
  element.addEventListener("touchstart", onLegacyDown, { capture: true, passive: true });
  element.addEventListener("dragstart", onDragStart, true);
  element.addEventListener("contextmenu", onContextMenu, true);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("blur", cancelAll);
  map.on("movestart zoomstart dragstart", onMapMove);

  return {
    dispose() {
      cancelAll();
      map.off("movestart zoomstart dragstart", onMapMove);
      element.removeEventListener("pointerdown", onPointerDown, true);
      element.removeEventListener("mousedown", onLegacyDown, true);
      element.removeEventListener("touchstart", onLegacyDown, true);
      element.removeEventListener("dragstart", onDragStart, true);
      element.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("blur", cancelAll);
    },
  };
}
