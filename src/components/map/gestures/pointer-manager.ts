// Gestore dei puntatori (mouse, dito, penna) della mappa.
//
// Funziona come una piccola MACCHINA A STATI: in ogni momento il gesto è in
// uno solo di questi stati, e ogni evento sposta da uno stato all'altro.
//
//   idle ──pointerdown su mappa──▶ pressing-map ──(1 s fermo)──▶ crea segnalibro
//   idle ──pointerdown su marker─▶ pressing-marker
//        pressing-marker ──mouse si muove──────────▶ dragging
//        pressing-marker ──touch fermo 1 s─────────▶ dragging
//        pressing-marker ──rilascio senza drag─────▶ TAP (click di Leaflet)
//        dragging ──rilascio──▶ salva posizione, torna idle
//
// Niente timer "fantasma": dopo un drag, il click che il browser genera
// viene scartato UNA volta tramite il flag `swallowNextClick`, che si azzera
// comunque al prossimo pointerdown.
import type * as LType from "leaflet";
import type { MarkerLayer } from "../layers/MarkerLayer";
import {
  LONG_PRESS_MS,
  MOVE_TOLERANCE_PX,
  canDragBookmark,
  classifyPointerTarget,
  createLongPress,
} from "./long-press";

/** Soglia minima (px) per far partire il drag col mouse. */
const MOUSE_DRAG_PX = 4;

type Owner = "map" | "marker" | "ui";

type State =
  | { kind: "idle" }
  | { kind: "pressing-map" }
  | {
      kind: "pressing-marker" | "dragging";
      id: string;
      pointerId: number;
      startX: number;
      startY: number;
      isMouse: boolean;
      timer: ReturnType<typeof setTimeout> | null;
      capturedEl: Element | null;
    };

export interface PointerManagerOptions {
  L: typeof LType;
  map: LType.Map;
  markers: MarkerLayer;
  onCreate: (lat: number, lng: number) => void;
  onMove: (id: string, lat: number, lng: number) => void;
}

export interface PointerManager {
  /** true (una sola volta) se il click arriva subito dopo un drag. */
  consumeClick: () => boolean;
  dispose: () => void;
}

const MARKER_SELECTOR =
  ".leaflet-marker-icon, .bm-marker-wrap, .bm-marker, .bm-marker-cluster, .bm-cluster-badge";

export function createPointerManager({
  L,
  map,
  markers,
  onCreate,
  onMove,
}: PointerManagerOptions): PointerManager {
  const element = map.getContainer();
  let state: State = { kind: "idle" };
  let swallowNextClick = false;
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
    state = { kind: "idle" };
    onCreate(ll.lat, ll.lng);
  });

  const startDrag = () => {
    if (state.kind !== "pressing-marker") return;
    state = { ...state, kind: "dragging", timer: null };
    map.dragging.disable(); // durante il drag la mappa non deve scorrere
    markers.setDragging(state.id, true);
  };

  /** Chiude il gesto sul marker: commit=true salva la nuova posizione. */
  const endMarker = (commit: boolean) => {
    if (state.kind !== "pressing-marker" && state.kind !== "dragging") return;
    const s = state;
    state = { kind: "idle" };
    if (s.timer !== null) clearTimeout(s.timer);
    try {
      if (s.capturedEl?.hasPointerCapture(s.pointerId))
        s.capturedEl.releasePointerCapture(s.pointerId);
    } catch {
      /* il browser può aver già rilasciato la cattura */
    }
    if (s.kind !== "dragging") return; // era solo un tap: lo gestisce il click di Leaflet
    map.dragging.enable();
    markers.setDragging(s.id, false);
    swallowNextClick = true; // il click generato dal rilascio non deve aprire l'editor
    const ll = markers.getLatLng(s.id);
    if (commit && ll) onMove(s.id, ll.lat, ll.lng);
    else markers.restore(s.id);
  };

  const onPointerDown = (ev: PointerEvent) => {
    swallowNextClick = false; // un nuovo gesto azzera sempre il flag
    const owner = ownerOf(ev.target);
    active.set(ev.pointerId, { type: ev.pointerType || "mouse" });

    // Due dita = pinch-zoom: annulla tutto.
    if (active.size > 1) {
      press.cancel();
      endMarker(false);
      return;
    }
    if (owner === "marker") {
      press.cancel();
      ev.stopPropagation(); // Leaflet non deve iniziare il pan
      const id = markers.idFromTarget(ev.target);
      if (!id || !canDragBookmark(markers.getBookmark(id))) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      const capturedEl = ev.target instanceof Element ? ev.target : null;
      try {
        capturedEl?.setPointerCapture?.(ev.pointerId);
      } catch {
        /* non tutti gli elementi supportano la cattura */
      }
      const isMouse = ev.pointerType === "mouse";
      state = {
        kind: "pressing-marker",
        id,
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        isMouse,
        capturedEl,
        // Col touch serve una pressione prolungata, così il dito può ancora scorrere la mappa.
        timer: isMouse
          ? null
          : setTimeout(() => {
              startDrag();
              navigator.vibrate?.(40);
            }, LONG_PRESS_MS),
      };
      return;
    }
    if (owner !== "map" || (ev.pointerType === "mouse" && ev.button !== 0)) {
      press.cancel();
      return;
    }
    state = { kind: "pressing-map" };
    press.start(ev.pointerId, ev.clientX, ev.clientY);
  };

  const onPointerMove = (ev: PointerEvent) => {
    press.move(ev.pointerId, ev.clientX, ev.clientY);
    if (state.kind === "pressing-marker" && ev.pointerId === state.pointerId) {
      const dist = Math.hypot(ev.clientX - state.startX, ev.clientY - state.startY);
      if (state.isMouse && dist > MOUSE_DRAG_PX) startDrag();
      else if (!state.isMouse && dist > MOVE_TOLERANCE_PX) {
        // Il dito si è mosso prima del tempo: è uno scorrimento mappa, non un drag.
        if (state.timer !== null) clearTimeout(state.timer);
        state = { kind: "idle" };
      }
      return;
    }
    if (state.kind === "dragging" && ev.pointerId === state.pointerId) {
      ev.preventDefault();
      const ll = toLatLng(ev.clientX, ev.clientY);
      markers.moveTo(state.id, ll.lat, ll.lng);
    }
  };

  const onPointerUp = (ev: PointerEvent) => {
    active.delete(ev.pointerId);
    press.end(ev.pointerId);
    if (state.kind === "pressing-map") state = { kind: "idle" };
    if (
      (state.kind === "pressing-marker" || state.kind === "dragging") &&
      ev.pointerId === state.pointerId
    ) {
      endMarker(ev.type === "pointerup");
    }
  };

  // Tasto destro del mouse sulla mappa = crea subito un segnalibro.
  const onContextMenu = (ev: MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (ownerOf(ev.target) !== "map" || state.kind === "dragging") return;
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
    endMarker(false);
    state = { kind: "idle" };
  };

  // Se la mappa inizia a muoversi, una pressione in attesa non è più valida.
  const onMapMove = () => {
    press.cancel();
    if (state.kind === "pressing-marker") endMarker(false);
  };

  element.addEventListener("pointerdown", onPointerDown, true);
  element.addEventListener("mousedown", onLegacyDown, true);
  element.addEventListener("touchstart", onLegacyDown, { capture: true, passive: true });
  element.addEventListener("dragstart", onDragStart, true);
  element.addEventListener("contextmenu", onContextMenu, true);
  window.addEventListener("pointermove", onPointerMove, { passive: false });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("blur", cancelAll);
  map.on("movestart zoomstart dragstart", onMapMove);

  return {
    consumeClick() {
      if (state.kind === "dragging") return true;
      if (!swallowNextClick) return false;
      swallowNextClick = false;
      return true;
    },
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
