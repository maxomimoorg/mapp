// La protezione dal "click fantasma": un pannello aperto mentre un dito/tasto
// è ancora premuto non deve subire il rilascio di quel gesto.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isGestureInProgress,
  swallowOpeningGesture,
  __resetGestureGuard,
} from "@/lib/gesture-guard";

/** Evento pointer con coordinate, perché jsdom lo tratti come gesto reale. */
function pointer(type: string) {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, "pointerId", { value: 1 });
  return e;
}

function fire(target: EventTarget, type: string) {
  target.dispatchEvent(pointer(type));
}

beforeEach(() => {
  __resetGestureGuard();
  // nessun dito premuto all'inizio di ogni test
  fire(window, "pointerup");
});

afterEach(() => {
  __resetGestureGuard();
  fire(window, "pointerup");
});

describe("conteggio dei gesti in corso", () => {
  it("un pointerdown apre un gesto, il rilascio lo chiude", () => {
    expect(isGestureInProgress()).toBe(false);
    fire(window, "pointerdown");
    expect(isGestureInProgress()).toBe(true);
    fire(window, "pointerup");
    expect(isGestureInProgress()).toBe(false);
  });

  it("pointercancel chiude il gesto come un rilascio", () => {
    fire(window, "pointerdown");
    fire(window, "pointercancel");
    expect(isGestureInProgress()).toBe(false);
  });
});

describe("protezione del pannello appena aperto", () => {
  it("senza gesto in corso non protegge nulla", () => {
    const cleanup = swallowOpeningGesture();
    expect(cleanup()).toBeUndefined();
    const before = document.createElement("div");
    document.body.append(before);
    let received = false;
    before.addEventListener("click", () => (received = true));
    before.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    expect(received).toBe(true);
    before.remove();
  });

  it("il click del gesto che ha aperto il pannello viene fermato", () => {
    fire(window, "pointerdown"); // il dito/tasto è ancora premuto
    const cleanup = swallowOpeningGesture();
    const panel = document.createElement("div");
    document.body.append(panel);
    let received = false;
    panel.addEventListener("click", () => (received = true));
    const click = new Event("click", { bubbles: true, cancelable: true });
    panel.dispatchEvent(click);
    expect(received).toBe(false);
    expect(click.defaultPrevented).toBe(true);
    panel.remove();
    cleanup();
  });

  it("il primo pointerdown nuovo rimuove la protezione", () => {
    fire(window, "pointerdown");
    swallowOpeningGesture();
    fire(window, "pointerup");
    // nuovo gesto: la protezione non deve più esistere
    fire(window, "pointerdown");
    fire(window, "pointerup");
    const panel = document.createElement("div");
    document.body.append(panel);
    let received = false;
    panel.addEventListener("click", () => (received = true));
    panel.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    expect(received).toBe(true);
    panel.remove();
  });
});
