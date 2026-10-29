// Raggruppamento dei marker a GRIGLIA (Spatial Grid Binning).
//
// Idea semplice: lo schermo viene diviso in quadretti di `cellSize` pixel.
// Tutti i punti che cadono nello stesso quadretto formano un gruppo:
// il primo punto (il più importante, perché l'elenco arriva già ordinato)
// diventa il "capo" visibile, gli altri vengono nascosti e contati nel badge "+N".
//
// Rispetto al vecchio calcolo con cerchi e Math.acos, qui c'è solo una
// divisione e un arrotondamento per punto: costo lineare, nessuna trigonometria.

/** Dimensione predefinita della cella in pixel (circa un marker standard). */
export const DEFAULT_CELL_PX = 40;

export interface ScreenPoint {
  id: string;
  /** Posizione in pixel rispetto al contenitore della mappa. */
  x: number;
  y: number;
}

/**
 * Restituisce una mappa: id del capo-gruppo -> id dei punti nascosti sotto di lui.
 * I punti DEVONO arrivare ordinati dal più importante al meno importante.
 */
export function gridCluster(
  points: ScreenPoint[],
  cellSize = DEFAULT_CELL_PX,
): Map<string, string[]> {
  const leaderOfCell = new Map<string, string>(); // "cx:cy" -> id del capo
  const groups = new Map<string, string[]>(); // id del capo -> membri nascosti

  for (const p of points) {
    const key = `${Math.floor(p.x / cellSize)}:${Math.floor(p.y / cellSize)}`;
    const leader = leaderOfCell.get(key);
    if (leader) {
      // La cella ha già un capo: questo punto si nasconde dietro di lui.
      groups.get(leader)?.push(p.id);
    } else {
      // Cella libera: il punto diventa capo del suo quadretto.
      leaderOfCell.set(key, p.id);
      groups.set(p.id, []);
    }
  }
  return groups;
}
