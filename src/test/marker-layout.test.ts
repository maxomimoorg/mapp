import { describe, expect, it, vi } from "vitest";
import type * as Leaflet from "leaflet";
import { createMarkerLayer } from "@/components/map/layers/MarkerLayer";
import { migrateBookmark } from "@/lib/bookmarks/types";

describe("aggiornamenti dei marker durante il pan", () => {
  it("non riscrive posizione e ordine invariati, ma applica i veri cambiamenti", () => {
    let frame: FrameRequestCallback | undefined;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frame = callback;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    let position = { lat: 45, lng: 10 };
    const marker = {
      on: vi.fn(),
      remove: vi.fn(),
      addTo: vi.fn(),
      setIcon: vi.fn(),
      getLatLng: () => position,
      setLatLng: vi.fn(([lat, lng]: [number, number]) => {
        position = { lat, lng };
      }),
      setZIndexOffset: vi.fn(),
    };
    const L = { marker: () => marker, divIcon: vi.fn() } as unknown as typeof Leaflet;
    const map = {
      getBounds: () => ({ contains: () => true }),
      latLngToContainerPoint: () => ({ x: 10, y: 10 }),
      hasLayer: () => true,
    } as unknown as Leaflet.Map;
    const layer = createMarkerLayer(L, map, { onTap: vi.fn(), consumeClick: () => false });
    const bookmark = migrateBookmark({ id: "one", name: "Uno", lat: 45, lng: 10 });
    const input = {
      bookmarks: [bookmark],
      categoryOrder: [],
      colorOf: () => "#00aa88",
      photoUrls: {},
      categoriesById: {},
    };
    try {
      layer.update(input);
      frame?.(0);
      layer.scheduleLayout();
      frame?.(0);
      expect(marker.setLatLng).not.toHaveBeenCalled();
      expect(marker.setZIndexOffset).toHaveBeenCalledTimes(1);
      layer.update({ ...input, bookmarks: [{ ...bookmark, lat: 46 }] });
      frame?.(0);
      expect(marker.setLatLng).toHaveBeenCalledExactlyOnceWith([46, 10]);
      expect(marker.setZIndexOffset).toHaveBeenCalledTimes(1);
    } finally {
      layer.dispose();
      vi.unstubAllGlobals();
    }
  });
});
