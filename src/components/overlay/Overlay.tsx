import { useEffect, useRef, type ReactNode } from "react";
import { useDialogAccessibility } from "@/lib/dialog-accessibility";
import { swallowOpeningGesture } from "@/lib/gesture-guard";

/** Pannello toccabile dal primo gesto; scarta solo il rilascio del gesto che l'ha aperto. */
function useOpeningGestureGuard(active = true) {
  useEffect(() => (active ? swallowOpeningGesture() : undefined), [active]);
}

/** Contenitore: foglio a scomparsa dal basso su mobile, riquadro flottante su desktop. */
export function Overlay({
  onClose,
  align = "left",
  width = "20rem",
  framed = true,
  label = "Pannello mappa",
  hidden = false,
  children,
}: {
  onClose: () => void;
  align?: "left" | "center";
  width?: string;
  framed?: boolean;
  label?: string;
  /** Preserva la bozza montata durante Sposta, ma disattiva focus e tastiera. */
  hidden?: boolean;
  children: ReactNode;
}) {
  // Il tasto Indietro qui è gestito dal router (parametri ?panel / ?edit).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogAccessibility(dialogRef, onClose, !hidden);

  useOpeningGestureGuard(!hidden);

  return (
    <div
      style={hidden ? { display: "none" } : undefined}
      aria-hidden={hidden || undefined}
      className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/45 sm:items-center"
      onPointerDown={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={
          align === "center"
            ? "relative w-full sm:w-auto"
            : "relative w-full sm:absolute sm:bottom-4 sm:left-20 sm:w-auto"
        }
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className={framed ? "sheet p-4 sm:w-[var(--sheet-w)]" : "w-full sm:w-[var(--sheet-w)]"}
          style={{ ["--sheet-w" as string]: width }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** Popup dedicato per la ricerca: ancorato in alto e sviluppato verso il basso. */
export function SearchOverlay({
  onClose,
  width = "26rem",
  children,
}: {
  onClose: () => void;
  width?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogAccessibility(dialogRef, onClose);

  useOpeningGestureGuard();

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-start justify-center bg-black/45"
      onPointerDown={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Cerca"
        tabIndex={-1}
        className="relative w-full sm:absolute sm:left-20 sm:top-4 sm:w-auto"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="sheet !rounded-t-none !rounded-b-2xl p-4 sm:!rounded-2xl sm:w-[var(--sheet-w)]"
          style={{ ["--sheet-w" as string]: width }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
