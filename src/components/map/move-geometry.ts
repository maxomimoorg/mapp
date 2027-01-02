// Geometria della modalità «Sposta», separata dal componente per poterla provare da sola.

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Di quanto l'immagine sale sopra il dito e, in modo speculare, la X scende sotto (px). */
export const MOVE_OFFSET_PX = 48;

/**
 * Durante il trascinamento l'immagine sta sopra il dito/cursore e la X di
 * precisione sotto, con lo stesso scarto: è il centro della X a decidere il punto.
 */
export function movePositions(pointer: ScreenPoint): { avatar: ScreenPoint; cross: ScreenPoint } {
  return {
    avatar: { x: pointer.x, y: pointer.y - MOVE_OFFSET_PX },
    cross: { x: pointer.x, y: pointer.y + MOVE_OFFSET_PX },
  };
}

/** Punto dello schermo che diventerà la nuova posizione al rilascio. */
export function dropPoint(pointer: ScreenPoint): ScreenPoint {
  return movePositions(pointer).cross;
}
