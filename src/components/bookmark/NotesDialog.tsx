import { useEffect, useRef, useState } from "react";
import { Bold, Italic, Link2, List, Pencil } from "lucide-react";
import { SubDialog } from "./SubDialog";
import { TagGlyph } from "./TagGlyph";
import { sanitizeNotes } from "@/lib/bookmarks/rich-text";
import type { Tag } from "@/lib/bookmarks/types";

/** Editor note con formattazione di base (grassetto, corsivo, elenco, link).
 *  Se c'è già del contenuto, si apre in modalità lettura con i link cliccabili.
 *  In fondo, il riepilogo degli appunti presi sulla scheda attraverso i tag. */
export function NotesDialog({
  value,
  onSave,
  onClose,
  tagNotes = [],
  onOpenTagNote,
}: {
  value: string;
  onSave: (html: string) => void;
  onClose: () => void;
  /** Appunti dei tag di questa scheda, già nell'ordine dei tag. */
  tagNotes?: ReadonlyArray<{ tag: Tag; note: string }>;
  /** Salta all'appunto del tag toccato. */
  onOpenTagNote?: (tagId: string) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState(!value.trim());

  useEffect(() => {
    if (!editing) return;
    const el = ref.current;
    if (!el) return;
    el.innerHTML = sanitizeNotes(value || "");
    const t = setTimeout(() => {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }, 30);
    return () => clearTimeout(t);
  }, [editing, value]);

  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
  };

  return (
    <SubDialog onClose={onClose} title="Note" width="40rem">
      <div className="mb-2 flex gap-2">
        {editing ? (
          <>
            <button
              type="button"
              aria-label="Grassetto"
              className="panel-icon-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("bold")}
            >
              <Bold className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Corsivo"
              className="panel-icon-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("italic")}
            >
              <Italic className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Elenco puntato"
              className="panel-icon-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("insertUnorderedList")}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Link"
              className="panel-icon-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const url = window.prompt("Indirizzo del link (https://…)");
                if (url && /^(https?:|mailto:|tel:)/i.test(url.trim()))
                  exec("createLink", url.trim());
              }}
            >
              <Link2 className="h-4 w-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            aria-label="Modifica note"
            className="panel-icon-btn"
            onClick={() => setEditing(true)}
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </div>

      {editing ? (
        <div
          ref={ref}
          contentEditable
          role="textbox"
          aria-label="Testo delle note"
          suppressContentEditableWarning
          className="notes-editor min-h-[9rem] max-h-[50dvh] overflow-y-auto pill-area border border-white/20 bg-black/50 p-4 text-sm text-white/90 outline-none"
        />
      ) : (
        <div
          className="notes-editor min-h-[9rem] max-h-[50dvh] overflow-y-auto pill-area border border-white/20 bg-black/50 p-4 text-sm text-white/90"
          dangerouslySetInnerHTML={{ __html: sanitizeNotes(value) }}
        />
      )}

      <div className="mt-3 flex gap-2">
        {editing ? (
          <>
            <button
              type="button"
              className="panel-btn flex-1"
              onClick={() => {
                onSave(sanitizeNotes(ref.current?.innerHTML ?? ""));
                onClose();
              }}
            >
              Salva note
            </button>
            <button type="button" className="panel-btn-ghost flex-1" onClick={onClose}>
              Annulla
            </button>
          </>
        ) : (
          <button type="button" className="panel-btn flex-1" onClick={onClose}>
            Chiudi
          </button>
        )}
      </div>

      {tagNotes.length > 0 ? (
        <footer className="mt-4 border-t border-white/15 pt-3">
          <p className="mb-2 px-1 text-xs font-semibold text-white/70">Appunti dei tag</p>
          <ul className="max-h-[24dvh] space-y-1.5 overflow-y-auto">
            {tagNotes.map(({ tag, note }) => (
              <li key={tag.id}>
                <button
                  type="button"
                  className="pill-cell w-full"
                  aria-label={`Appunto del tag ${tag.name}: ${note}. Tocca per aprirlo`}
                  onClick={() => {
                    // In modifica le note scritte finora vengono tenute prima di saltare al tag.
                    if (editing) onSave(sanitizeNotes(ref.current?.innerHTML ?? ""));
                    onOpenTagNote?.(tag.id);
                  }}
                >
                  <span className="tag-cell h-7 w-7 shrink-0 text-sm">
                    <TagGlyph tag={tag} />
                  </span>
                  <span className="shrink-0 font-semibold text-white/90">{tag.name}</span>
                  <span className="min-w-0 flex-1 truncate text-white/70">{note}</span>
                </button>
              </li>
            ))}
          </ul>
        </footer>
      ) : null}
    </SubDialog>
  );
}
