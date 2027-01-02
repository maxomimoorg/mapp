import { useState } from "react";
import { ConfirmDialog, SubDialog } from "./SubDialog";
import { TagGlyph } from "./TagGlyph";
import { tagScopeLabel } from "@/lib/bookmarks/tags";
import type { Category, Macro, Tag } from "@/lib/bookmarks/types";

/**
 * Popup di un tag attivo sulla scheda: dettagli generali del tag e, sotto,
 * l'appunto che vale solo per questo segnalibro (salvato sulla scheda, non sul tag).
 */
export function TagNoteDialog({
  tag,
  note,
  macros,
  categories,
  onSave,
  onRemove,
  onClose,
}: {
  tag: Tag;
  note: string;
  macros: readonly Macro[];
  categories: readonly Category[];
  onSave: (note: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(note);
  const [confirmRemove, setConfirmRemove] = useState(false);

  return (
    <SubDialog onClose={onClose} title="Tag" width="26rem">
      <div className="flex items-center gap-3">
        <span className="tag-cell h-12 w-12 shrink-0 text-2xl">
          <TagGlyph tag={tag} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-white/90">{tag.name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <span className="pill-badge">{tagScopeLabel(tag, macros, categories)}</span>
            <span className="pill-badge">Semplice</span>
          </div>
        </div>
      </div>

      <label className="panel-label mt-4 px-3" htmlFor="tag-note-text">
        Appunto su questa scheda
      </label>
      <textarea
        id="tag-note-text"
        className="panel-input pill-area min-h-[7rem] resize-y text-sm"
        placeholder="Scrivi un appunto che vale solo per questo segnalibro…"
        value={value}
        maxLength={4000}
        onChange={(e) => setValue(e.target.value)}
      />

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="panel-btn flex-1"
          onClick={() => {
            onSave(value);
            onClose();
          }}
        >
          Salva appunto
        </button>
        <button type="button" className="panel-btn-ghost flex-1" onClick={onClose}>
          Annulla
        </button>
      </div>
      <button
        type="button"
        className="panel-btn-ghost mt-2 w-full text-white/75"
        onClick={() => {
          // Un tag con appunto non sparisce senza conferma.
          if (note.trim() || value.trim()) setConfirmRemove(true);
          else {
            onRemove();
            onClose();
          }
        }}
      >
        Togli il tag dalla scheda
      </button>

      {confirmRemove ? (
        <ConfirmDialog
          title="Togliere il tag?"
          message={`Il tag «${tag.name}» ha un appunto su questa scheda: togliendolo l’appunto viene eliminato.`}
          confirmLabel="Togli tag e appunto"
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            setConfirmRemove(false);
            onRemove();
            onClose();
          }}
        />
      ) : null}
    </SubDialog>
  );
}
