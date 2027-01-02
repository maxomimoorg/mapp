import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { BookmarkAvatarContent } from "@/components/bookmark/BookmarkAvatar";
import type { BookmarkAvatar } from "@/lib/bookmarks/avatar";
import { useBackLayer } from "@/lib/back-stack";
import { useDialogAccessibility } from "@/lib/dialog-accessibility";
import type { MapApi } from "./MapView";
import { dropPoint, movePositions, type ScreenPoint } from "./move-geometry";

const AVATAR_PX = 56;
const KEY_STEP_PX = 12;

/**
 * Modalità «Sposta»: la scheda è nascosta e sulla mappa fluttua l'immagine del segnalibro.
 * Trascinandola, l'immagine sale sopra il dito e una X fucsia indica il punto esatto;
 * al rilascio il centro della X diventa la nuova posizione della bozza.
 * Indietro, Esc o «Annulla» lasciano le coordinate com'erano.
 */
export function MoveMode({
  api,
  lat,
  lng,
  avatar,
  color,
  onCommit,
  onCancel,
}: {
  api: Pick<MapApi, "project" | "unproject" | "onViewChange">;
  lat: number;
  lng: number;
  avatar: BookmarkAvatar;
  color: string;
  onCommit: (lat: number, lng: number) => void;
  onCancel: () => void;
}) {
  const [anchor, setAnchor] = useState<ScreenPoint>(() => api.project(lat, lng));
  // Punto del dito durante il trascinamento; null = immagine ferma sulla posizione attuale.
  const [pointer, setPointer] = useState<ScreenPoint | null>(null);
  // Spostamento da tastiera (frecce): la X coincide con questo punto.
  const [keyPoint, setKeyPoint] = useState<ScreenPoint | null>(null);
  const pointerId = useRef<number | null>(null);
  const handleRef = useRef<HTMLButtonElement | null>(null);
  const regionRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(true, onCancel);
  useDialogAccessibility(regionRef, onCancel);

  useEffect(() => {
    const sync = () => setAnchor(api.project(lat, lng));
    sync();
    return api.onViewChange(sync);
  }, [api, lat, lng]);

  useEffect(() => {
    handleRef.current?.focus({ preventScroll: true });
  }, []);

  const dragging = pointer !== null;
  const positions = pointer ? movePositions(pointer) : null;
  const avatarAt = positions?.avatar ?? keyPoint ?? anchor;
  const crossAt = positions?.cross ?? keyPoint;

  const commitAt = (p: ScreenPoint) => {
    const next = api.unproject(p.x, p.y);
    onCommit(next.lat, next.lng);
  };

  return (
    <div
      ref={regionRef}
      tabIndex={-1}
      role="region"
      aria-label="Sposta segnalibro"
      className="pointer-events-none fixed inset-0 z-[2500]"
    >
      <div className="move-toolbar pointer-events-auto absolute left-1/2 top-[max(1rem,env(safe-area-inset-top))] flex max-w-[calc(100vw-7rem)] -translate-x-1/2 items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-xs backdrop-blur">
        <span className="min-w-0 truncate" aria-live="polite">
          {dragging ? "Rilascia: la X segna il punto" : "Trascina l’immagine sul nuovo punto"}
        </span>
        <button
          type="button"
          className="panel-btn-ghost inline-flex shrink-0 items-center gap-1 px-3 py-1.5 font-semibold"
          onClick={onCancel}
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
          Annulla
        </button>
      </div>

      {crossAt ? (
        <span
          data-testid="move-cross"
          aria-hidden="true"
          className="move-cross"
          style={{ transform: `translate(${crossAt.x}px, ${crossAt.y}px)` }}
        />
      ) : null}

      <button
        ref={handleRef}
        type="button"
        data-testid="move-handle"
        aria-label="Segnalibro da spostare: trascina, oppure usa le frecce e premi Invio"
        className={`move-handle pointer-events-auto ${dragging ? "is-dragging" : ""}`}
        style={{
          width: AVATAR_PX,
          height: AVATAR_PX,
          transform: `translate(${avatarAt.x - AVATAR_PX / 2}px, ${avatarAt.y - AVATAR_PX / 2}px)`,
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          pointerId.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* cattura non disponibile: il trascinamento funziona finché si resta sull'immagine */
          }
          setKeyPoint(null);
          setPointer({ x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          if (pointerId.current !== e.pointerId) return;
          e.preventDefault();
          setPointer({ x: e.clientX, y: e.clientY });
        }}
        onPointerUp={(e) => {
          if (pointerId.current !== e.pointerId) return;
          pointerId.current = null;
          setPointer(null);
          commitAt(dropPoint({ x: e.clientX, y: e.clientY }));
        }}
        onPointerCancel={(e) => {
          if (pointerId.current !== e.pointerId) return;
          // Gesto interrotto dal sistema: l'immagine torna al suo posto, nulla cambia.
          pointerId.current = null;
          setPointer(null);
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 1 : KEY_STEP_PX;
          const from = keyPoint ?? anchor;
          const moves: Record<string, ScreenPoint> = {
            ArrowUp: { x: from.x, y: from.y - step },
            ArrowDown: { x: from.x, y: from.y + step },
            ArrowLeft: { x: from.x - step, y: from.y },
            ArrowRight: { x: from.x + step, y: from.y },
          };
          const next = moves[e.key];
          if (next) {
            e.preventDefault();
            setKeyPoint(next);
          } else if (e.key === "Enter" && keyPoint) {
            e.preventDefault();
            commitAt(keyPoint);
          }
        }}
      >
        <span className="move-handle-inner" style={{ borderColor: color }}>
          <BookmarkAvatarContent avatar={avatar} />
        </span>
      </button>
    </div>
  );
}
