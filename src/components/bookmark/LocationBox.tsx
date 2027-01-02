import { useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil } from "lucide-react";
import { toast } from "sonner";
import { decodePlusCode, encodePlusCode, parseLocation } from "@/lib/bookmarks/parse-location";

const LONG_PRESS_MS = 1000;

/**
 * Riga coordinate o Plus Code.
 *
 * - Tocco breve: copia il testo negli appunti.
 * - Pressione prolungata (1 s) oppure pulsante matita: apre il campo di modifica;
 *   il click che segue il rilascio viene ignorato, così non si copia per errore.
 * Accetta coordinate, Plus Code completi o brevi (riferiti alla posizione attuale):
 * tutto è interpretato sul dispositivo, quindi funziona anche offline.
 */
export function LocationBox({
  kind,
  lat,
  lng,
  onChange,
}: {
  kind: "coords" | "plus";
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const coords = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  const plus = encodePlusCode(lat, lng);
  const text = kind === "coords" ? coords : plus;
  const label = kind === "coords" ? "Coordinate" : "Plus Code";
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFired = useRef(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const cancelPress = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const startEdit = () => {
    setValue(text);
    setError(null);
    setEditing(true);
  };

  const startPress = () => {
    longFired.current = false;
    cancelPress();
    timer.current = setTimeout(() => {
      longFired.current = true;
      startEdit();
    }, LONG_PRESS_MS);
  };

  async function copy() {
    if (longFired.current) {
      longFired.current = false;
      return;
    }
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1500);
      toast.success(kind === "coords" ? "Coordinate copiate" : "Plus Code copiato");
    } catch {
      toast.error("Impossibile copiare negli appunti");
    }
  }

  function apply() {
    const input = value.trim();
    if (!input) {
      setEditing(false);
      return;
    }
    const res = parseLocation(input);
    let next: { lat: number; lng: number } | null = null;
    if (res?.kind === "coords") next = res.coords;
    else if (res?.kind === "short-plus") next = decodePlusCode(res.code, { lat, lng });
    else if (!res || res.kind === "place-name") {
      next = decodePlusCode(input.toUpperCase().split(/\s+/)[0] ?? "", { lat, lng });
    }
    if (!next) {
      setError(res?.kind === "error" ? res.message : "Inserisci coordinate o un Plus Code valido.");
      return;
    }
    onChange(next.lat, next.lng);
    setEditing(false);
  }

  const Icon = copied ? Check : Copy;

  if (editing)
    return (
      <div>
        <input
          className="panel-input mt-0 font-mono text-sm"
          autoFocus
          value={value}
          aria-label={`Modifica ${label.toLowerCase()}`}
          placeholder="Coordinate o Plus Code…"
          autoComplete="off"
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onBlur={() =>
            value.trim() && value.trim() !== coords && value.trim() !== plus
              ? apply()
              : setEditing(false)
          }
          onKeyDown={(e) => {
            if (e.key === "Enter") apply();
            if (e.key === "Escape") {
              e.stopPropagation();
              setEditing(false);
            }
          }}
        />
        {error ? (
          <p role="alert" className="mt-1 px-3 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="pill-cell flex-1 select-none"
        style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
        aria-label={`${label}: ${text}. Tocca per copiare, tieni premuto per modificare`}
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => void copy()}
      >
        <span className="w-16 shrink-0 text-[11px] text-white/60">{label}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-sm text-white/90">
          {text || "—"}
        </span>
        <Icon
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 ${copied ? "text-emerald-400" : "opacity-60"}`}
        />
      </button>
      <button
        type="button"
        className="panel-icon-btn shrink-0"
        aria-label={`Modifica ${label.toLowerCase()}`}
        onClick={startEdit}
      >
        <Pencil aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
