const STOPS = [
  { p: 0, opacity: 0.6, scale: 0.8 },
  { p: 25, opacity: 0.8, scale: 1.0 },
  { p: 50, opacity: 0.99, scale: 1.4 },
  { p: 100, opacity: 1, scale: 2.5 },
];

export const BASE_MARKER_PX = 34;

export function priorityStyle(priority: number) {
  const p = Math.min(100, Math.max(0, priority));
  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i]!;
    const b = STOPS[i + 1]!;
    if (p >= a.p && p <= b.p) {
      const t = b.p === a.p ? 0 : (p - a.p) / (b.p - a.p);
      return {
        opacity: a.opacity + (b.opacity - a.opacity) * t,
        scale: a.scale + (b.scale - a.scale) * t,
      };
    }
  }
  return { opacity: 1, scale: 2.5 };
}

export function markerDiameter(priority: number) {
  return BASE_MARKER_PX * priorityStyle(priority).scale;
}

const COLOR_STOPS = [
  { p: 0, r: 239, g: 68, b: 68 },
  { p: 25, r: 249, g: 115, b: 22 },
  { p: 50, r: 234, g: 179, b: 8 },
  { p: 75, r: 34, g: 197, b: 94 },
  { p: 100, r: 6, g: 182, b: 212 },
];

export function priorityColor(priority: number): string {
  const p = Math.min(100, Math.max(0, priority ?? 0));
  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    const a = COLOR_STOPS[i]!;
    const b = COLOR_STOPS[i + 1]!;
    if (p >= a.p && p <= b.p) {
      const t = b.p === a.p ? 0 : (p - a.p) / (b.p - a.p);
      const r = Math.round(a.r + (b.r - a.r) * t);
      const g = Math.round(a.g + (b.g - a.g) * t);
      const blue = Math.round(a.b + (b.b - a.b) * t);
      return `rgb(${r}, ${g}, ${blue})`;
    }
  }
  return "rgb(6, 182, 212)";
}

/** Fascia di priorità per il raggruppamento della Rubrica (dalla più alta). */
export function priorityBand(priority: number): { key: string; label: string; order: number } {
  const p = Math.min(100, Math.max(0, priority ?? 0));
  if (p >= 75) return { key: "high", label: "Alta (75–100)", order: 0 };
  if (p >= 50) return { key: "mid", label: "Media (50–74)", order: 1 };
  if (p >= 25) return { key: "low", label: "Bassa (25–49)", order: 2 };
  return { key: "min", label: "Minima (0–24)", order: 3 };
}
