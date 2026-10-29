/**
 * Protezione dal "click fantasma" SENZA disattivare i pannelli.
 *
 * I pannelli sono toccabili dal primo istante. L'unico caso da gestire è il
 * pannello che si apre MENTRE un dito/tasto è ancora premuto (pressione
 * prolungata o clic destro sulla mappa): il rilascio di quel gesto non deve
 * premere il controllo che nel frattempo è comparso sotto il dito.
 * Si scarta quindi solo il click di QUEL gesto; il primo gesto nuovo
 * (pointerdown successivo) rimuove la protezione.
 */
let pressed = 0;
let tracking = false;

function track() {
  if (tracking || typeof window === "undefined") return;
  tracking = true;
  window.addEventListener("pointerdown", () => (pressed += 1), true);
  const release = () => (pressed = Math.max(0, pressed - 1));
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
}
track();

/** Vero se un gesto è in corso (dito o tasto ancora premuto). */
export function isGestureInProgress() {
  return pressed > 0;
}

/** Per i test. */
export function __resetGestureGuard() {
  pressed = 0;
}

/**
 * Da chiamare quando un pannello compare. Se un gesto è in corso, il click
 * che lo conclude viene fermato; restituisce la funzione di pulizia.
 */
export function swallowOpeningGesture(): () => void {
  if (typeof window === "undefined" || !isGestureInProgress()) return () => undefined;
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    cleanup();
  };
  const cleanup = () => {
    window.removeEventListener("click", stop, true);
    window.removeEventListener("pointerdown", cleanup, true);
  };
  window.addEventListener("click", stop, true);
  window.addEventListener("pointerdown", cleanup, true);
  return cleanup;
}
