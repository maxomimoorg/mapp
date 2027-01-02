import { bookmarkAvatar } from "@/lib/bookmarks/avatar";
import { BookmarkAvatarContent } from "./BookmarkAvatar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, MapPin, Move, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhotoEditor } from "./PhotoEditor";
import { NotesDialog } from "./NotesDialog";
import { CategoryDialog } from "./CategoryDialog";
import { TagDialog } from "./TagDialog";
import { TagNoteDialog } from "./TagNoteDialog";
import { TagGlyph } from "./TagGlyph";
import { CityDialog, type CityStatus } from "./CityDialog";
import { ConfirmDialog, SubDialog } from "./SubDialog";
import { useBackLayer } from "@/lib/back-stack";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import { safeColor, type Bookmark } from "@/lib/bookmarks/types";
import { priorityColor, priorityStyle } from "@/lib/bookmarks/priority";
import { notesPreview, sanitizePlainText } from "@/lib/bookmarks/rich-text";
import { cityLabel, lookupCity } from "@/lib/bookmarks/city";
import { orphanedTags, tagNoteEntries, withoutTags } from "@/lib/bookmarks/tags";

const coordKey = (lat: number, lng: number) => `${lat.toFixed(6)},${lng.toFixed(6)}`;

export function BookmarkEditor({
  bookmark,
  store,
  onClose,
  isNew = false,
  onRequestMove,
  autoMove = false,
}: {
  bookmark: Bookmark;
  store: BookmarkStore;
  onClose: () => void;
  isNew?: boolean;
  /**
   * Avvia la modalità «Sposta»: la scheda viene nascosta e `apply` riceve le
   * nuove coordinate al rilascio. Se l'utente annulla, `apply` non viene chiamata.
   */
  onRequestMove?: (draft: Bookmark, apply: (lat: number, lng: number) => void) => void;
  /** Entra subito in modalità «Sposta» (azione rapida della Rubrica). */
  autoMove?: boolean;
}) {
  const [draft, setDraft] = useState<Bookmark>(bookmark);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [lightbox, setLightbox] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [dialog, setDialog] = useState<"notes" | "category" | "tags" | "city" | null>(null);
  const [tagNoteId, setTagNoteId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Cambio categoria in sospeso: alcuni tag della scheda non sono previsti dalla nuova categoria.
  const [pendingCategory, setPendingCategory] = useState<{
    categoryId: string | null;
    tagIds: string[];
  } | null>(null);
  const [cityStatus, setCityStatus] = useState<CityStatus>("idle");
  const [cityRetry, setCityRetry] = useState(0);
  const fileRef = useRef<HTMLInputElement | null>(null);
  // Coordinate per cui la città è già nota: evita richieste ripetute.
  const cityKey = useRef<string | null>(
    isNew || !bookmark.city ? null : coordKey(bookmark.lat, bookmark.lng),
  );

  // Livelli interni dell'editor: foto ingrandita e ritaglio foto.
  // Gli hook vanno chiamati sempre, nello stesso ordine: per questo stanno in alto.
  useBackLayer(lightbox, () => setLightbox(false));
  useBackLayer(photoFile !== null, () => setPhotoFile(null));

  const { tags, macros, categories } = store.data;
  const photoUrl = draft.photoId ? store.photoUrls[draft.photoId] : undefined;
  const category = draft.categoryId ? store.categoriesById[draft.categoryId] : undefined;
  const macro = category?.macroId ? macros.find((m) => m.id === category.macroId) : undefined;
  const avatar = bookmarkAvatar(draft, store.categoriesById, store.photoUrls);
  const ringColor = safeColor(category?.color);
  const style = useMemo(() => priorityStyle(draft.priority), [draft.priority]);
  const selectedTags = draft.tags
    .map((id) => tags.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const noteEntries = tagNoteEntries(draft, tags);
  const noteTag = tagNoteId ? tags.find((t) => t.id === tagNoteId) : undefined;
  const preview = notesPreview(draft.notes ?? "");
  const releasePendingPhoto = store.releasePendingPhoto;
  useEffect(() => {
    const id = draft.photoId;
    return () => {
      if (id) releasePendingPhoto(id);
    };
  }, [draft.photoId, releasePendingPhoto]);

  // Aggiorna lat/lng (e l'indirizzo testuale): popup posizione e modalità Sposta.
  const updateLocation = useCallback(
    (lat: number, lng: number) =>
      setDraft((d) => ({ ...d, lat, lng, address: `${lat.toFixed(6)}, ${lng.toFixed(6)}` })),
    [],
  );

  // Città: calcolata alla creazione e a ogni cambio di posizione. Offline (o se il
  // servizio non risponde) resta l'ultima città salvata; al ritorno della rete si riprova.
  useEffect(() => {
    const key = coordKey(draft.lat, draft.lng);
    if (cityKey.current === key) return;
    const ctrl = new AbortController();
    setCityStatus("loading");
    lookupCity(draft.lat, draft.lng, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        if (res.status === "ok") {
          cityKey.current = key;
          setDraft((d) => ({ ...d, city: res.city }));
          setCityStatus("idle");
        } else setCityStatus(res.status);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [draft.lat, draft.lng, cityRetry]);

  useEffect(() => {
    const retry = () => setCityRetry((n) => n + 1);
    const offline = () => setCityStatus((s) => (s === "idle" ? s : "offline"));
    window.addEventListener("online", retry);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("offline", offline);
    };
  }, []);

  const startMove = useCallback(() => {
    setDialog(null);
    onRequestMove?.(draft, updateLocation);
  }, [draft, onRequestMove, updateLocation]);

  // Azione rapida «Sposta» della Rubrica: si entra in modalità Sposta appena aperta la scheda.
  const autoMoved = useRef(false);
  useEffect(() => {
    if (!autoMove || autoMoved.current) return;
    autoMoved.current = true;
    startMove();
  }, [autoMove, startMove]);

  // Stato dei dialoghi: un solo valore `dialog` garantisce che sia aperto
  // al massimo un dialogo principale alla volta; null = nessuno.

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

  /** Cambio categoria: i tag non più previsti non spariscono mai senza una scelta esplicita. */
  function chooseCategory(categoryId: string | null) {
    const orphans = orphanedTags(draft, tags, categoryId, store.categoriesById);
    if (orphans.length === 0) setDraft((d) => ({ ...d, categoryId }));
    else setPendingCategory({ categoryId, tagIds: orphans.map((t) => t.id) });
  }

  function removeTag(id: string) {
    setDraft((d) => withoutTags(d, [id]));
  }

  if (photoFile) {
    return (
      <div className="sheet pill-ui p-4">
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

  const pendingTags = pendingCategory
    ? pendingCategory.tagIds
        .map((id) => tags.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
    : [];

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
          className="bookmark-action bookmark-action-move"
          aria-label="Sposta"
          title="Sposta sulla mappa"
          disabled={saving || !onRequestMove}
          onClick={startMove}
        >
          <Move aria-hidden="true" />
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
      <div className="sheet pill-ui bookmark-panel-body p-4">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="shrink-0">
              {/* Tocco sull'immagine: ingrandisce la foto, oppure ne fa scegliere una se manca. */}
              <button
                type="button"
                aria-label={photoUrl ? "Ingrandisci foto" : "Aggiungi foto"}
                className="block h-16 w-16 overflow-hidden rounded-full border-[3px] bg-white"
                style={{ borderColor: ringColor, opacity: style.opacity }}
                onClick={() => (photoUrl ? setLightbox(true) : fileRef.current?.click())}
              >
                <BookmarkAvatarContent avatar={avatar} />
              </button>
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
                  className="w-full rounded-full px-3 py-1 text-left text-base font-semibold leading-snug text-white/90 line-clamp-3 break-words sm:text-lg"
                  onClick={() => setEditingName(true)}
                >
                  {draft.name.trim() || <span className="text-white/50">Nome</span>}
                </button>
              )}
            </div>
          </div>

          {/* Riga a 3 colonne: Città · Macro · Categoria. */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              className="pill-cell"
              aria-label={`Città: ${cityLabel(draft.city)}. Tocca per coordinate e Plus Code`}
              onClick={() => setDialog("city")}
            >
              <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-move" />
              <span
                data-testid="bookmark-city"
                className={`min-w-0 flex-1 truncate ${draft.city ? "text-white/90" : "text-white/50"}`}
              >
                {cityLabel(draft.city)}
              </span>
            </button>

            <div
              className="pill-cell"
              role="group"
              aria-label={`Macro: ${macro?.name ?? "nessuna"}`}
              data-testid="bookmark-macro"
            >
              {macro?.emoji ? <span aria-hidden="true">{macro.emoji}</span> : null}
              <span
                className={`min-w-0 flex-1 truncate ${macro ? "text-white/90" : "text-white/50"}`}
              >
                {macro?.name ?? "Nessuna macro"}
              </span>
            </div>

            <button
              type="button"
              className="pill-cell"
              aria-label={`Categoria: ${category?.name ?? "nessuna"}. Tocca per cambiare`}
              onClick={() => setDialog("category")}
            >
              {category ? (
                category.emoji ? (
                  <span aria-hidden="true">{category.emoji}</span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: safeColor(category.color) }}
                  />
                )
              ) : null}
              <span
                className={`min-w-0 flex-1 truncate ${category ? "text-white/90" : "text-white/50"}`}
              >
                {category?.name ?? "Categoria"}
              </span>
            </button>
          </div>

          {/* TAG: griglia di sole emoji (massimo 10 colonne); l'ultimo slot aggiunge un tag. */}
          <ul
            aria-label="Tag della scheda"
            className="grid list-none grid-cols-8 gap-1.5 sm:grid-cols-10"
          >
            {selectedTags.map((t) => {
              const hasNote = Boolean(draft.tagNotes[t.id]?.trim());
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    className="tag-cell w-full"
                    title={t.name}
                    aria-label={`Tag ${t.name}${hasNote ? ", con appunto" : ""}. Tocca per dettagli e appunto`}
                    onClick={() => setTagNoteId(t.id)}
                  >
                    <TagGlyph tag={t} />
                    {hasNote ? <span aria-hidden="true" className="tag-note-dot" /> : null}
                  </button>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                className="tag-cell tag-cell-add w-full"
                aria-label="Aggiungi tag"
                title="Aggiungi tag"
                onClick={() => setDialog("tags")}
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          </ul>

          {/* PRIORITÀ: nessuna etichetta, il badge colorato mostra il valore */}
          <div className="relative pt-5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-full px-2 py-0.5 text-[11px] font-medium"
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
            className="panel-input pill-area mt-0 block min-h-[5.5rem] w-full px-4 text-left"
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
            {noteEntries.length > 0 ? (
              <span className="mt-2 flex items-center gap-1 text-[11px] text-white/60">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-move" />
                {noteEntries.length === 1
                  ? "1 appunto dai tag"
                  : `${noteEntries.length} appunti dai tag`}
              </span>
            ) : null}
          </button>

          {dialog === "notes" ? (
            <NotesDialog
              value={draft.notes ?? ""}
              tagNotes={noteEntries}
              onOpenTagNote={(id) => {
                setDialog(null);
                setTagNoteId(id);
              }}
              onClose={() => setDialog(null)}
              onSave={(html) => setDraft((d) => ({ ...d, notes: html }))}
            />
          ) : null}

          {dialog === "city" ? (
            <CityDialog
              city={draft.city}
              status={cityStatus}
              lat={draft.lat}
              lng={draft.lng}
              onChange={updateLocation}
              onClose={() => setDialog(null)}
            />
          ) : null}

          {dialog === "category" ? (
            <CategoryDialog
              store={store}
              selectedId={draft.categoryId}
              onSelect={chooseCategory}
              onClose={() => setDialog(null)}
            />
          ) : null}

          {dialog === "tags" ? (
            <TagDialog
              store={store}
              selected={draft.tags}
              categoryId={draft.categoryId}
              tagNotes={draft.tagNotes}
              onChange={(ids) =>
                setDraft((d) =>
                  // I tag tolti portano via anche il loro appunto (già confermato nel selettore).
                  withoutTags(
                    { ...d, tags: ids },
                    Object.keys(d.tagNotes).filter((id) => !ids.includes(id)),
                  ),
                )
              }
              onClose={() => setDialog(null)}
            />
          ) : null}

          {noteTag ? (
            <TagNoteDialog
              tag={noteTag}
              note={draft.tagNotes[noteTag.id] ?? ""}
              macros={macros}
              categories={categories}
              onSave={(note) =>
                setDraft((d) => {
                  const clean = sanitizePlainText(note);
                  const rest = Object.fromEntries(
                    Object.entries(d.tagNotes).filter(([id]) => id !== noteTag.id),
                  );
                  return { ...d, tagNotes: clean ? { ...rest, [noteTag.id]: clean } : rest };
                })
              }
              onRemove={() => removeTag(noteTag.id)}
              onClose={() => setTagNoteId(null)}
            />
          ) : null}

          {pendingCategory ? (
            <SubDialog
              onClose={() => setPendingCategory(null)}
              title="Tag non previsti dalla nuova categoria"
              width="24rem"
            >
              <p className="mb-3 text-sm text-white/85">
                {pendingTags.length === 1 ? "Questo tag appartiene" : "Questi tag appartengono"} a
                un’altra macro o categoria. Puoi mantenerli sulla scheda oppure rimuoverli
                {pendingTags.some((t) => draft.tagNotes[t.id]?.trim())
                  ? " insieme ai loro appunti"
                  : ""}
                .
              </p>
              <ul className="mb-4 space-y-1.5">
                {pendingTags.map((t) => (
                  <li key={t.id} className="pill-cell">
                    <span className="tag-cell h-7 w-7 shrink-0 text-sm">
                      <TagGlyph tag={t} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{t.name}</span>
                    {draft.tagNotes[t.id]?.trim() ? (
                      <span className="pill-badge shrink-0">con appunto</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  className="panel-btn"
                  onClick={() => {
                    setDraft((d) => ({ ...d, categoryId: pendingCategory.categoryId }));
                    setPendingCategory(null);
                  }}
                >
                  Mantieni i tag
                </button>
                <button
                  type="button"
                  className="panel-btn-danger"
                  onClick={() => {
                    setDraft((d) =>
                      withoutTags(
                        { ...d, categoryId: pendingCategory.categoryId },
                        pendingCategory.tagIds,
                      ),
                    );
                    setPendingCategory(null);
                  }}
                >
                  Rimuovi i tag
                </button>
                <button
                  type="button"
                  className="panel-btn-ghost"
                  onClick={() => setPendingCategory(null)}
                >
                  Non cambiare categoria
                </button>
              </div>
            </SubDialog>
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
              className="fixed inset-0 z-[3000] flex flex-col items-center justify-center gap-3 bg-black p-2"
              role="dialog"
              aria-label="Foto del segnalibro"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setLightbox(false)}
            >
              <img
                src={photoUrl}
                alt={draft.name || "Foto segnalibro"}
                className="max-h-[80dvh] max-w-[92vw] rounded-3xl object-contain"
              />
              <div className="pill-ui flex gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="panel-btn"
                  onClick={() => {
                    setLightbox(false);
                    fileRef.current?.click();
                  }}
                >
                  Cambia foto
                </button>
                <button
                  type="button"
                  className="panel-btn-ghost"
                  onClick={() => {
                    setDraft((d) => ({ ...d, photoId: null }));
                    setLightbox(false);
                  }}
                >
                  Rimuovi foto
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
