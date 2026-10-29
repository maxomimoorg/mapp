// Test dei gesti della mappa: vi.useFakeTimers() permette di "far scorrere" il tempo a comando.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LONG_PRESS_MS,
  canDragBookmark,
  classifyPointerTarget,
  createLongPress,
} from "@/components/map/gestures/long-press";

/** Crea un piccolo DOM simile a quello dei marker Leaflet. */
function markerDom() {
  document.body.innerHTML = `
    <div id="map">
      <div class="leaflet-marker-icon bm-marker-wrap" id="wrap">
        <div class="bm-marker-cluster"><div class="bm-marker"><img id="img"/></div>
        <span class="bm-cluster-badge" id="badge">+3</span></div>
      </div>
      <div class="leaflet-control"><a id="ctrl">x</a></div>
    </div>`;
  return (id: string) => document.getElementById(id);
}

describe("tempi di pressione", () => {
  it("creazione e trascinamento usano esattamente 1 secondo", () => {
    expect(LONG_PRESS_MS).toBe(1000);
  });
});

describe("classificazione del punto iniziale", () => {
  it("riconosce marker, wrapper, cluster e badge come marker", () => {
    const $ = markerDom();
    expect(classifyPointerTarget($("wrap"))).toBe("marker");
    expect(classifyPointerTarget($("img"))).toBe("marker");
    expect(classifyPointerTarget($("badge"))).toBe("marker");
  });

  it("i controlli sono UI e lo sfondo è mappa vuota", () => {
    const $ = markerDom();
    expect(classifyPointerTarget($("ctrl"))).toBe("ui");
    expect(classifyPointerTarget($("map"))).toBe("map");
  });
});

describe("pressione prolungata", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("su mappa vuota crea una sola volta", () => {
    const onFire = vi.fn();
    const press = createLongPress(onFire);
    press.start(1, 100, 100);
    vi.advanceTimersByTime(LONG_PRESS_MS * 3);
    press.end(1); // rilascio dopo lo scatto: nessun effetto
    expect(onFire).toHaveBeenCalledTimes(1);
    expect(press.isPending()).toBe(false);
  });

  it("non scatta prima di 1 secondo", () => {
    const onFire = vi.fn();
    const press = createLongPress(onFire);
    press.start(1, 0, 0);
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onFire).not.toHaveBeenCalled();
  });

  it("movimento oltre la soglia: nessuna creazione e nessun timer residuo", () => {
    const onFire = vi.fn();
    const press = createLongPress(onFire);
    press.start(1, 0, 0);
    press.move(1, 30, 0);
    expect(press.isPending()).toBe(false);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onFire).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("pointercancel: nessuna creazione e nessun timer residuo", () => {
    const onFire = vi.fn();
    const press = createLongPress(onFire);
    press.start(7, 0, 0);
    press.end(7);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onFire).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("eventi di un altro pointerId non toccano il gesto", () => {
    const onFire = vi.fn();
    const press = createLongPress(onFire);
    press.start(1, 0, 0);
    press.move(2, 500, 500);
    press.end(2);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it("pressione e trascinamento iniziati su un marker: nessuna creazione", () => {
    const $ = markerDom();
    const onFire = vi.fn();
    const press = createLongPress(onFire);
    // Stessa regola usata in MapView: si avvia solo se il punto iniziale è mappa vuota.
    if (classifyPointerTarget($("img")) === "map") press.start(1, 0, 0);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onFire).not.toHaveBeenCalled();
    expect(press.isPending()).toBe(false);
  });
});

describe("trascinamento dei marker", () => {
  it("un marker esistente si trascina", () => {
    expect(canDragBookmark({})).toBe(true);
    expect(canDragBookmark(undefined)).toBe(false);
  });
});
