import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { useBackLayer } from "@/lib/back-stack";
import { useDialogAccessibility } from "@/lib/dialog-accessibility";
import { Button } from "@/components/ui/button";

/** Popup annidato: si chiude con tap esterno o Esc, stile coerente con i pannelli. */
export function SubDialog({
  onClose,
  title,
  width = "34rem",
  children,
}: {
  onClose: () => void;
  title?: string;
  width?: string;
  children: React.ReactNode;
}) {
  // Ogni popup annidato è un nuovo livello: Indietro chiude lui, non il genitore.
  useBackLayer(true, onClose);

  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogAccessibility(dialogRef, onClose, mounted);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  // portale sul body: il pannello genitore usa backdrop-filter e ritaglierebbe il popup
  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-end justify-center bg-black/55 sm:items-center"
      onPointerDown={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title || "Dettagli segnalibro"}
        tabIndex={-1}
        className="relative w-full sm:w-auto"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="sheet pill-ui p-4 sm:w-[var(--sheet-w)]"
          style={{ ["--sheet-w" as string]: width }}
        >
          {title ? <p className="mb-3 px-1 text-sm font-semibold text-white/90">{title}</p> : null}
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Conferma riusabile per le eliminazioni. */
export function ConfirmDialog({
  message,
  title = "Conferma eliminazione",
  confirmLabel = "Elimina",
  onConfirm,
  onCancel,
}: {
  message: string;
  title?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <SubDialog onClose={onCancel} width="22rem" title={title}>
      <p className="mb-4 text-sm text-white/90">{message}</p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="destructive"
          className="panel-btn-danger flex-1"
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button type="button" variant="ghost" className="panel-btn-ghost flex-1" onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </SubDialog>
  );
}
