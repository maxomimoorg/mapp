import { bookmarkAvatar } from "@/lib/bookmarks/avatar";
import { BookmarkAvatarContent } from "./BookmarkAvatar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, LoaderCircle, Pencil, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { PhotoEditor } from "./PhotoEditor";
import { NotesDialog } from "./NotesDialog";
import { CategoryDialog } from "./CategoryDialog";
import { TagDialog } from "./TagDialog";
import { ConfirmDialog } from "./SubDialog";
import { useBackLayer } from "@/lib/back-stack";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import { safeColor, type Bookmark } from "@/lib/bookmarks/types";
import { priorityColor, priorityStyle } from "@/lib/bookmarks/priority";
import { notesPreview } from "@/lib/bookmarks/rich-text";
import { decodePlusCode, encodePlusCode, parseLocation } from "@/lib/bookmarks/parse-location";

export function BookmarkEditor({
  bookmark,
  store,
  onClose,
  isNew = false,
}: {
  bookmark: Bookmark;
  store: BookmarkStore;
  onClose: () => void;
  isNew?: boolean;
}) {
  const [draft, setDraft] = useState<Bookmark>(bookmark);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [dialog, setDialog] = useState<"notes" | "category" | "tags" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Livelli interni dell'editor: menu foto, foto ingrandita e ritaglio foto.
  // Gli hook vanno chiamati sempre, nello stesso ordine: per questo stanno in alto.
  useBackLayer(photoMenu, () => setPhotoMenu(false));
  useBackLayer(lightbox, () => setLightbox(false));
  useBackLayer(photoFile !== null, () => setPhotoFile(null));

  const { tags } = store.data;
  const photoUrl = draft.photoId ? store.photoUrls[draft.photoId] : undefined;
  const category = draft.categoryId ? store.categoriesById[draft.categoryId] : undefined;
  const avatar = bookmarkAvatar(draft, store.categoriesById, store.photoUrls);
  const ringColor = safeColor(category?.color);
  const style = useMemo(() => priorityStyle(draft.priority), [draft.priority]);
  const selectedTags = draft.tags
    .map((id) => tags.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const preview = notesPreview(draft.notes ?? "");
  const releasePendingPhoto = store.releasePendingPhoto;
  useEffect(() => {
    const id = draft.photoId;
    return () => {
      if (id) releasePendingPhoto(id);
    };
  }, [draft.photoId, releasePendingPhoto]);

  // Aggiorna lat/lng (e l'indirizzo testuale) da entrambi i riquadri posizione.
  const updateLocation = (lat: number, lng: number) =>
    setDraft((d) => ({ ...d, lat, lng, address: `${lat.toFixed(6)}, ${lng.toFixed(6)}` }));

  // Stato dei dialoghi: un solo valore `dialog` ("notes" | "category" | "tags" | null)
  // garantisce che sia aperto al massimo un dialogo alla volta; null = nessuno.

  // Esc chiude prima la foto ingrandita
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setLightbox(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [lightbox]);

  async function handleSave() {
    setSaving(true);
    try {
      const next = draft;
      await store.saveBookmark(next);
      onClose();
    } catch {
      // errore già mostrato dal salvataggio: l'editor resta aperto per riprovare
    } finally {
      setSaving(false);
    }
  }

  if (photoFile) {
    return (
      <div className="sheet p-4">
        <PhotoEditor
          file={photoFile}
          onCancel={() => setPhotoFile(null)}
          onDone={async (blob) => {
            try {
              const id = await store.savePhoto(blob);
              setDraft((d) => ({ ...d, photoId: id }));
              setPhotoFile(null);
            } catch {
              // errore già mostrato: si resta nell'editor foto
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="bookmark-panel">
      <div className="bookmark-panel-actions">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="bookmark-action bookmark-action-delete"
          aria-label={isNew ? "Annulla" : "Elimina"}
          title={isNew ? "Annulla" : "Elimina"}
          disabled={saving}
          onClick={() => {
            if (isNew) onClose();
            else setConfirmDelete(true);
          }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="bookmark-action bookmark-action-save"
          aria-label={saving ? "Salvataggio…" : "Salva"}
          title={saving ? "Salvataggio…" : "Salva"}
          aria-busy={saving}
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? (
            <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Save aria-hidden="true" />
          )}
        </Button>
      </div>
      <div className="sheet bookmark-panel-body p-4">
        <div className="space-y-3">
          <div>
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-label={photoUrl ? "Ingrandisci foto" : "Aggiungi foto"}
                  className="block h-16 w-16 overflow-hidden rounded-full border-[3px] bg-white"
                  style={{ borderColor: ringColor, opacity: style.opacity }}
                  onClick={() => (photoUrl ? setLightbox(true) : fileRef.current?.click())}
                >
                  <BookmarkAvatarContent avatar={avatar} />
                </button>
                <button
                  type="button"
                  aria-label="Modifica foto"
                  className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full border border-white/25 bg-black/80 text-white shadow"
                  onClick={() =>
                    draft.photoId ? setPhotoMenu((v) => !v) : fileRef.current?.click()
                  }
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {photoMenu ? (
                  <div className="panel-menu absolute left-0 top-full z-20 mt-2 w-40">
                    <button
                      type="button"
                      className="panel-menu-item"
                      onClick={() => {
                        setPhotoMenu(false);
                        fileRef.current?.click();
                      }}
                    >
                      Cambia foto
                    </button>
                    <button
                      type="button"
                      className="panel-menu-item"
                      onClick={() => {
                        setDraft((d) => ({ ...d, photoId: null }));
                        setPhotoMenu(false);
                      }}
                    >
                      Rimuovi foto
                    </button>
                  </div>
                ) : null}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPhotoFile(f);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="min-w-0 flex-1">
                {editingName ? (
                  <input
                    className="panel-input mt-0"
                    autoFocus
                    value={draft.name}
                    placeholder="Nome del luogo"
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    onBlur={() => setEditingName(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setEditingName(false);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="w-full rounded-lg px-1 py-1 text-left text-base font-semibold leading-snug text-white/90 line-clamp-3 break-words sm:text-lg"
                    onClick={() => setEditingName(true)}
                  >
                    {draft.name.trim() || <span className="text-white/50">Nome</span>}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/*
        GRIGLIA METADATI 2×2
        - `grid grid-cols-2` crea due colonne di uguale larghezza (1fr ciascuna).
        - `auto-rows-fr` rende tutte le righe alte quanto la più alta: così i
          quattro riquadri risultano bilanciati anche se il contenuto varia
          (es. coordinate su 2 righe vs categoria su 1 riga).
        - Ogni cella usa la stessa classe `metaCell` (padding, bordo, raggio,
          altezza minima) definita in fondo al file, per uno stile uniforme.
        - Non ci sono etichette visive: ogni controllo espone un `aria-label`
          descrittivo, così gli screen reader annunciano comunque il significato.
      */}
          <div className="grid grid-cols-2 auto-rows-fr gap-2">
            {/* Top-left: Categoria → apre CategoryDialog impostando lo stato `dialog` */}
            <button
              type="button"
              className={`${metaCell} flex items-center gap-2`}
              aria-label={`Categoria: ${category?.name ?? "nessuna"}. Tocca per cambiare`}
              onClick={() => setDialog("category")}
            >
              {category ? (
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
              ) : null}
              <span
                className={`flex-1 truncate text-sm ${category ? "text-white/90" : "text-white/50"}`}
              >
                {category?.name ?? "Nessuna categoria"}
              </span>
            </button>

            {/* Top-right: Coordinate (lat sopra, lng sotto) */}
            <LocationBox kind="coords" lat={draft.lat} lng={draft.lng} onChange={updateLocation} />

            {/* Bottom-left: Tag, max 2 righe (line-clamp-2) → apre TagDialog */}
            <button
              type="button"
              className={`${metaCell} flex items-center`}
              aria-label={
                selectedTags.length
                  ? `Tag: ${selectedTags.map((t) => t.name).join(", ")}. Tocca per modificare`
                  : "Nessun tag. Tocca per aggiungere"
              }
              onClick={() => setDialog("tags")}
            >
              {selectedTags.length > 0 ? (
                <span className="line-clamp-2 overflow-hidden text-xs leading-5 text-white/90">
                  {selectedTags.map((t) => `#${t.name}`).join("  ")}
                </span>
              ) : (
                <span className="text-xs text-white/50">Nessun tag</span>
              )}
            </button>

            {/* Bottom-right: Plus Code su 1 riga */}
            <LocationBox kind="plus" lat={draft.lat} lng={draft.lng} onChange={updateLocation} />
          </div>

          {/* PRIORITÀ: nessuna etichetta, il badge colorato mostra il valore */}
          <div className="relative pt-5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 -translate-x-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium"
              style={{
                left: `calc(${draft.priority}% + ${8 - draft.priority * 0.16}px)`,
                backgroundColor: priorityColor(draft.priority),
                color: draft.priority >= 40 && draft.priority <= 65 ? "#000" : "#fff",
              }}
            >
              {draft.priority}%
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={draft.priority}
              aria-label="Priorità"
              aria-valuetext={`${draft.priority}%`}
              className="panel-range"
              style={{ accentColor: priorityColor(draft.priority) }}
              onChange={(e) => setDraft((d) => ({ ...d, priority: Number(e.target.value) }))}
            />
          </div>

          {/* NOTE: area ampia in fondo, anteprima fino a 6 righe → apre NotesDialog */}
          <button
            type="button"
            className="panel-input mt-0 block min-h-[5.5rem] w-full text-left"
            aria-label={preview ? "Note. Tocca per modificare" : "Aggiungi note"}
            onClick={() => setDialog("notes")}
          >
            {preview ? (
              <span className="line-clamp-6 whitespace-pre-line text-sm text-white/90">
                {preview}
              </span>
            ) : (
              <span className="text-sm text-white/50">Aggiungi note...</span>
            )}
          </button>

          {dialog === "notes" ? (
            <NotesDialog
              value={draft.notes ?? ""}
              onClose={() => setDialog(null)}
              onSave={(html) => setDraft((d) => ({ ...d, notes: html }))}
            />
          ) : null}

          {dialog === "category" ? (
            <CategoryDialog
              store={store}
              selectedId={draft.categoryId}
              onSelect={(id) => setDraft((d) => ({ ...d, categoryId: id }))}
              onClose={() => setDialog(null)}
            />
          ) : null}

          {dialog === "tags" ? (
            <TagDialog
              store={store}
              selected={draft.tags}
              onChange={(ids) => setDraft((d) => ({ ...d, tags: ids }))}
              onClose={() => setDialog(null)}
            />
          ) : null}

          {confirmDelete ? (
            <ConfirmDialog
              message={`Eliminare il segnalibro${draft.name.trim() ? ` «${draft.name.trim()}»` : ""}?`}
              onCancel={() => setConfirmDelete(false)}
              onConfirm={async () => {
                try {
                  await store.removeBookmark(draft.id);
                  onClose();
                } catch {
                  // errore già mostrato: il segnalibro resta
                } finally {
                  setConfirmDelete(false);
                }
              }}
            />
          ) : null}

          {lightbox && photoUrl ? (
            <div
              className="fixed inset-0 z-[3000] grid place-items-center bg-black p-2"
              role="dialog"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setLightbox(false)}
            >
              <img
                src={photoUrl}
                alt={draft.name || "Foto segnalibro"}
                className="max-h-[92dvh] max-w-[92vw] rounded-2xl object-contain"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Stile condiviso dai quattro riquadri della griglia metadati.
 * `panel-input mt-0` dà bordo, raggio e sfondo semitrasparente; `min-h-14`,
 * `px-3 py-2` e `min-w-0` garantiscono stessa altezza minima, stesso padding
 * e permettono al testo di troncarsi invece di allargare la colonna.
 */
const metaCell = "panel-input mt-0 h-full min-h-14 min-w-0 px-3 py-2 text-left";

const LONG_PRESS_MS = 1000;

/**
 * Riquadro coordinate o Plus Code.
 *
 * Logica tocco / pressione prolungata:
 * - `pointerdown` avvia un timer di LONG_PRESS_MS (1 s).
 * - Se il dito si alza prima (`pointerup`/`leave`/`cancel`), il timer viene
 *   annullato e il successivo `click` copia il testo negli appunti
 *   (navigator.clipboard), mostrando l'icona Check per 1,5 s.
 * - Se il timer scade, `longFired` diventa true e si apre un campo di
 *   modifica sovrapposto alla cella; il `click` che segue al rilascio viene
 *   ignorato grazie a quel flag, così non si copia per errore.
 */
function LocationBox({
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

  // Pulizia dei timer quando il componente viene smontato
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

  const startPress = () => {
    longFired.current = false;
    cancelPress();
    timer.current = setTimeout(() => {
      longFired.current = true;
      setValue(text);
      setError(null);
      setEditing(true);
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

  // Interpreta l'input: coordinate, Plus Code completo o breve (recuperato
  // rispetto alla posizione attuale).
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
      next = decodePlusCode(input.toUpperCase().split(/\s+/)[0] ?? "", {
        lat,
        lng,
      });
    }
    if (!next) {
      setError(res?.kind === "error" ? res.message : "Inserisci coordinate o un Plus Code valido.");
      return;
    }
    onChange(next.lat, next.lng);
    setEditing(false);
  }

  const Icon = copied ? Check : Copy;

  return (
    <div className="relative min-w-0">
      <button
        type="button"
        className={`${metaCell} flex w-full select-none items-center gap-2`}
        style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
        aria-label={`${label}: ${text}. Tocca per copiare, tieni premuto per modificare`}
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => void copy()}
      >
        {kind === "coords" ? (
          // Latitudine e longitudine su due righe distinte, mono ridotto
          <span className="flex min-w-0 flex-1 flex-col font-mono text-[11px] leading-4 text-white/90">
            <span className="truncate">{lat.toFixed(6)}</span>
            <span className="truncate">{lng.toFixed(6)}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate font-mono text-sm text-white/90">
            {text || "—"}
          </span>
        )}
        <Icon
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 ${copied ? "text-emerald-400" : "opacity-60"}`}
        />
      </button>
      {editing ? (
        <div className="absolute inset-x-0 top-0 z-10 flex h-full flex-col">
          <input
            className="panel-input mt-0 h-full w-full bg-[#101014] text-sm focus:border-white/50"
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
            <p role="alert" className="mt-1 text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
