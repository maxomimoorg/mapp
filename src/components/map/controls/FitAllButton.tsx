// Pulsante React "Inquadra tutti": sostituisce il vecchio L.Control con HTML grezzo.
// È un normale <button>, posizionato dal genitore sopra la mappa.
import { Scan } from "lucide-react";

export function FitAllButton({ onFit }: { onFit: () => void }) {
  return (
    <button
      type="button"
      className="fit-all-btn"
      aria-label="Inquadra tutti i segnalibri"
      title="Inquadra tutti i segnalibri"
      onClick={onFit}
    >
      <Scan size={18} aria-hidden="true" />
    </button>
  );
}
