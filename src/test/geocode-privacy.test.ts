import { afterEach, describe, expect, it, vi } from "vitest";
import { searchPlaces } from "@/lib/bookmarks/geocode";

afterEach(() => vi.unstubAllGlobals());

describe("richieste esterne della ricerca", () => {
  it("interpreta coordinate e Plus Code completi senza richieste", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await searchPlaces("41.9028, 12.4964"))[0]?.lat).toBeCloseTo(41.9028);
    expect((await searchPlaces("8FHJQMHF+RM"))[0]?.precise).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("invia il testo a Photon e usa Nominatim come fallback", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ features: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ place_id: 1, display_name: "Roma", lat: "41.9", lon: "12.5" }],
      });
    vi.stubGlobal("fetch", fetch);
    expect((await searchPlaces("Roma"))[0]?.label).toBe("Roma");
    expect(fetch).toHaveBeenCalledTimes(2);
    const first = new URL(fetch.mock.calls[0]?.[0]);
    const second = new URL(fetch.mock.calls[1]?.[0]);
    expect(first.origin).toBe("https://photon.komoot.io");
    expect(first.searchParams.get("q")).toBe("Roma");
    expect(second.origin).toBe("https://nominatim.openstreetmap.org");
    expect(second.searchParams.get("q")).toBe("Roma");
  });
});
