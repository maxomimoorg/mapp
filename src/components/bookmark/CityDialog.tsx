import { LoaderCircle, MapPin, WifiOff } from "lucide-react";
import { SubDialog } from "./SubDialog";
import { LocationBox } from "./LocationBox";
import { cityLabel } from "@/lib/bookmarks/city";

export type CityStatus = "idle" | "loading" | "offline" | "unavailable";

/** Popup della colonna Città: città calcolata, coordinate e Plus Code copiabili e modificabili. */
export function CityDialog({
  city,
  status,
  lat,
  lng,
  onChange,
  onClose,
}: {
  city: string;
  status: CityStatus;
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  onClose: () => void;
}) {
  return (
    <SubDialog onClose={onClose} title="Posizione" width="26rem">
      <div className="space-y-2">
        <div className="pill-cell" aria-live="polite">
          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-move" />
          <span className={`min-w-0 flex-1 truncate ${city ? "text-white/90" : "text-white/50"}`}>
            {cityLabel(city)}
          </span>
          {status === "loading" ? (
            <LoaderCircle
              aria-label="Ricerca della città in corso"
              className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none"
            />
          ) : null}
        </div>

        {status === "offline" ? (
          <p
            role="status"
            className="pill-area flex gap-2 border border-white/20 px-3 py-2 text-xs"
          >
            <WifiOff aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-move" />
            <span className="text-white/85">
              Sei offline: la città non viene aggiornata
              {city ? " e resta l’ultima salvata" : ""}. Coordinate e Plus Code si possono
              modificare subito qui sotto.
            </span>
          </p>
        ) : null}
        {status === "unavailable" ? (
          <p role="status" className="px-3 text-xs text-white/60">
            Città non disponibile per questo punto
            {city ? ": resta l’ultima salvata" : ""}.
          </p>
        ) : null}

        <LocationBox kind="coords" lat={lat} lng={lng} onChange={onChange} />
        <LocationBox kind="plus" lat={lat} lng={lng} onChange={onChange} />
        <p className="px-3 text-[11px] text-white/55">
          Tocca per copiare. Tieni premuto, oppure usa la matita, per modificare.
        </p>
      </div>

      <button type="button" className="panel-btn mt-4 w-full" onClick={onClose}>
        Fatto
      </button>
    </SubDialog>
  );
}
