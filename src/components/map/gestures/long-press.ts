// Logica dei gesti della mappa, separata da Leaflet così si può testare da sola.
// Suggerimento: tenere la logica "pura" fuori dai componenti rende il codice più facile da provare.

/** Durata della pressione prolungata (ms), uguale per creazione e trascinamento. */
export const LONG_PRESS_MS = 1000;

/** Oltre questo spostamento (px) la pressione diventa un trascinamento della mappa. */
export const MOVE_TOLERANCE_PX = 10;

/** Chi "possiede" un gesto: la mappa vuota, un segnalibro o un controllo dell'interfaccia. */
export type GestureOwner = "map" | "marker" | "ui";

// Selettori CSS: un tocco su uno qualsiasi di questi elementi appartiene al marker.
// closest() risale anche dai figli interni (foto, badge "+N") fino al contenitore.
const MARKER_SELECTOR =
  ".bm-marker-wrap, .bm-marker, .bm-marker-cluster, .bm-cluster-badge, .leaflet-marker-icon";
const UI_SELECTOR = ".leaflet-control, .map-mode-badge, button, a, input, textarea, select";

/** Classifica il punto iniziale del puntatore UNA sola volta, all'inizio del gesto. */
export function classifyPointerTarget(target: EventTarget | null): GestureOwner {
  // Il target può essere un nodo di testo o null: in quel caso è mappa vuota.
  if (!(target instanceof Element)) return "map";
  if (target.closest(MARKER_SELECTOR)) return "marker";
  if (target.closest(UI_SELECTOR)) return "ui";
  return "map";
}

export function canDragBookmark(b: unknown): boolean {
  return Boolean(b);
}

export interface LongPress {
  /** Avvia l'attesa per un pointerId; un'attesa già in corso viene annullata. */
  start: (pointerId: number, x: number, y: number) => void;
  /** Se il dito si sposta troppo, annulla. Ignora gli altri pointerId. */
  move: (pointerId: number, x: number, y: number) => void;
  /** Rilascio o pointercancel dello stesso pointerId: annulla. */
  end: (pointerId: number) => void;
  /** Annulla sempre (mappa che si muove, smontaggio, ecc.). */
  cancel: () => void;
  /** true se c'è un timer attivo: utile nei test per controllare che non resti nulla. */
  isPending: () => boolean;
}

/**
 * Pressione prolungata con un solo timer legato a un solo pointerId.
 * onFire viene chiamato al massimo una volta per gesto.
 */
export function createLongPress(
  onFire: (x: number, y: number) => void,
  delay = LONG_PRESS_MS,
  tolerance = MOVE_TOLERANCE_PX,
): LongPress {
  // Variabili chiuse nella funzione (closure): lo stato resta privato.
  let timer: ReturnType<typeof setTimeout> | null = null;
  let activeId: number | null = null;
  let origin = { x: 0, y: 0 };

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    activeId = null;
  };

  return {
    start(pointerId, x, y) {
      cancel(); // mai due timer insieme
      activeId = pointerId;
      origin = { x, y };
      timer = setTimeout(() => {
        // Prima azzera lo stato, poi chiama: così un secondo scatto è impossibile.
        timer = null;
        activeId = null;
        onFire(origin.x, origin.y);
      }, delay);
    },
    move(pointerId, x, y) {
      if (pointerId !== activeId) return;
      if (Math.hypot(x - origin.x, y - origin.y) > tolerance) cancel();
    },
    end(pointerId) {
      if (pointerId === activeId) cancel();
    },
    cancel,
    isPending: () => timer !== null,
  };
}
