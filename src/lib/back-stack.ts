// Tasto Indietro del dispositivo come "pila" di popup.
// Ogni popup aperto aggiunge una voce alla cronologia del browser; Indietro chiude
// solo il popup in cima. Con zero popup non resta nessuna voce extra: il browser
// (o la PWA) gestisce Indietro in modo nativo, per esempio uscendo dall'app.
//
// Limiti noti (dipendono dal browser):
// - dopo un ricaricamento con popup aperti restano voci "vuote" in cronologia:
//   Indietro le attraversa senza effetti visibili;
// - alcuni browser ignorano history.go() senza un gesto utente recente: in quel
//   caso la voce resta e il successivo Indietro non chiude nulla.

import { useEffect, useRef } from "react";

/** Chiave che aggiungiamo allo stato della cronologia: è la "profondità" del popup. */
const KEY = "__pmDepth";

interface Layer {
  id: number;
  close: () => void;
}

// Stato del modulo: unico per tutta l'app (un solo punto gestisce popstate).
let stack: Layer[] = [];
let nextId = 1;
let installed = false;
let base = 0; // profondità della voce "mappa senza popup"
let historyDepth = 0; // profondità della voce su cui si trova ora il browser
let syncing = false; // true mentre aspettiamo il popstate causato da noi
let syncScheduled = false;

function depthOf(state: unknown): number {
  const d = (state as Record<string, unknown> | null)?.[KEY];
  return typeof d === "number" ? d : 0;
}

/** Allinea la cronologia alla pila: aggiunge le voci mancanti o toglie quelle in più. */
function sync() {
  syncScheduled = false;
  if (syncing) return; // ci pensa il prossimo popstate
  const target = base + stack.length;
  if (target > historyDepth) {
    for (let d = historyDepth + 1; d <= target; d++) {
      // Copiamo lo stato esistente ({...}) per non rompere i dati del router.
      window.history.pushState({ ...(window.history.state ?? {}), [KEY]: d }, "");
    }
    historyDepth = target;
  } else if (target < historyDepth) {
    // Un solo salto indietro, anche se si chiudono più popup insieme.
    syncing = true;
    window.history.go(target - historyDepth);
  }
}

/** Rimanda sync a fine "giro": più aperture/chiusure nello stesso istante diventano una. */
function scheduleSync() {
  if (syncScheduled) return;
  syncScheduled = true;
  queueMicrotask(sync);
}

function onPopState(e: PopStateEvent) {
  const d = depthOf(e.state);
  const previous = historyDepth;
  historyDepth = d;

  if (syncing) {
    // Questo popstate l'abbiamo causato noi: non va mostrato al router.
    syncing = false;
    e.stopImmediatePropagation();
    scheduleSync(); // applica eventuali aperture arrivate nel frattempo
    return;
  }

  if (previous === 0 && d === 0) return; // non è una nostra voce: lascia fare al router

  e.stopImmediatePropagation();
  if (d < previous) {
    // Indietro dell'utente: chiudi i popup sopra la nuova profondità, dall'alto.
    const keep = Math.max(0, d - base);
    const closing = stack.splice(keep).reverse();
    if (d < base) base = d;
    for (const layer of closing) layer.close();
  } else {
    // Avanti verso una voce vecchia: la consideriamo la nuova base, senza riaprire nulla.
    base = Math.max(0, d - stack.length);
  }
}

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  // Dopo un ricaricamento potremmo trovarci su una nostra voce: partiamo da lì.
  historyDepth = base = depthOf(window.history.state);
  // capture: true → il nostro listener viene chiamato prima di quello del router.
  window.addEventListener("popstate", onPopState, true);
}

/** Registra un popup aperto. Restituisce la funzione per toglierlo (chiusura da UI). */
export function pushLayer(close: () => void): () => void {
  install();
  const layer = { id: nextId++, close };
  stack.push(layer);
  scheduleSync();
  return () => {
    const i = stack.findIndex((l) => l.id === layer.id);
    if (i === -1) return; // già chiuso dal tasto Indietro: nulla da fare
    stack.splice(i, 1);
    scheduleSync();
  };
}

/** Numero di popup registrati (utile per i test). */
export function layerCount() {
  return stack.length;
}

/** Solo per i test: riporta il modulo allo stato iniziale. */
export function __resetBackStack() {
  if (installed) window.removeEventListener("popstate", onPopState, true);
  stack = [];
  installed = false;
  syncing = false;
  syncScheduled = false;
  base = historyDepth = 0;
}

/**
 * Hook React: finché `open` è true, il popup occupa un livello della pila.
 * Indietro chiama onClose; se il popup si chiude in altro modo, la cronologia si riallinea.
 */
export function useBackLayer(open: boolean, onClose: () => void) {
  // useRef conserva sempre l'ultima onClose senza ri-registrare il livello a ogni render.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    // La funzione restituita da useEffect è la "pulizia": parte alla chiusura.
    return pushLayer(() => closeRef.current());
  }, [open]);
}
