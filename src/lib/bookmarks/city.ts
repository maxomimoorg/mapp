import { reverseGeocodePlace } from "./geocode";
import { sanitizeCity } from "./rich-text";

/** Etichetta mostrata finché la città non è nota. */
export const CITY_PLACEHOLDER = "Città";

export type CityLookup =
  | { status: "ok"; city: string }
  /** Dispositivo offline: nessuna richiesta, resta l'ultima città salvata. */
  | { status: "offline" }
  /** Servizio non raggiungibile o nessuna città per quel punto. */
  | { status: "unavailable" };

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Città delle coordinate. Offline non parte nessuna richiesta di rete:
 * chi chiama tiene l'ultima città salvata oppure l'etichetta predefinita.
 */
export async function lookupCity(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<CityLookup> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { status: "unavailable" };
  if (isOffline()) return { status: "offline" };
  try {
    const place = await reverseGeocodePlace(lat, lng, signal);
    const city = sanitizeCity(place?.city);
    return city ? { status: "ok", city } : { status: "unavailable" };
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    return isOffline() ? { status: "offline" } : { status: "unavailable" };
  }
}

/** Testo della colonna Città: ultima città nota oppure l'etichetta predefinita. */
export function cityLabel(city: string | undefined): string {
  return city?.trim() || CITY_PLACEHOLDER;
}
