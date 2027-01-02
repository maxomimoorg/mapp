import { useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, SubDialog } from "./SubDialog";
import { TagGlyph } from "./TagGlyph";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import { TAG_SCOPE_LABELS, isTagAvailable } from "@/lib/bookmarks/tags";
import {
  DEFAULT_COLOR,
  TAG_SCOPES,
  safeColor,
  type Tag,
  type TagScope,
  type TagType,
} from "@/lib/bookmarks/types";

/** Nomi leggibili dei tipi di tag: aggiungere qui i tipi futuri. */
const TAG_TYPE_LABELS: Record<TagType, string> = { simple: "Semplice" };

interface TagDraft {
  name: string;
  emoji: string;
  color: string;
  type: TagType;
  scope: TagScope;
  scopeId: string | null;
}

const blankTag: TagDraft = {
  name: "",
  emoji: "",
  color: DEFAULT_COLOR,
  type: "simple",
  scope: "global",
  scopeId: null,
};

/** Impostazioni di un tag: tipo, nome, emoji, colore e livello di appartenenza. */
function TagSettings({
  store,
  initial,
  title,
  onSave,
  onClose,
}: {
  store: BookmarkStore;
  initial: TagDraft;
  title: string;
  onSave: (draft: TagDraft) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<TagDraft>(initial);
  const [error, setError] = useState<string | null>(null);
  const { macros, categories } = store.data;
  const targets = draft.scope === "macro" ? macros : draft.scope === "category" ? categories : [];

  async function submit() {
    const name = draft.name.trim();
    if (!name) return setError("Scrivi il nome del tag.");
    if (draft.scope !== "global" && !targets.some((t) => t.id === draft.scopeId))
      return setError(
        draft.scope === "macro" ? "Scegli la macro del tag." : "Scegli la categoria del tag.",
      );
    try {
      await onSave({
        ...draft,
        name,
        emoji: draft.emoji.trim(),
        color: safeColor(draft.color),
        scopeId: draft.scope === "global" ? null : draft.scopeId,
      });
      onClose();
    } catch {
      // errore già mostrato dal salvataggio: il popup resta aperto per riprovare
    }
  }

  return (
    <SubDialog onClose={onClose} title={title} width="24rem">
      <div className="space-y-2">
        <label className="panel-label px-3" htmlFor="tag-type">
          Tipo di tag
        </label>
        <select
          id="tag-type"
          className="panel-input mt-0"
          value={draft.type}
          onChange={(e) => setDraft({ ...draft, type: e.target.value as TagType })}
        >
          {(Object.keys(TAG_TYPE_LABELS) as TagType[]).map((t) => (
            <option key={t} value={t}>
              {TAG_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <p className="px-3 text-[11px] text-white/55">
          Semplice: nome, emoji, colore, livello e un appunto di testo su ogni scheda.
        </p>

        <div className="flex items-center gap-2">
          <input
            className="panel-input mt-0 w-14 shrink-0 px-0 text-center"
            aria-label="Emoji del tag"
            placeholder="🙂"
            value={draft.emoji}
            onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
          />
          <input
            className="panel-input mt-0 flex-1"
            autoFocus
            aria-label="Nome del tag"
            placeholder="Nome tag"
            value={draft.name}
            onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
            }}
          />
          <input
            type="color"
            aria-label="Colore del tag"
            className="h-11 w-12 shrink-0 rounded-full border border-white/25 bg-transparent"
            value={safeColor(draft.color)}
            onChange={(e) => setDraft({ ...draft, color: e.target.value })}
          />
        </div>

        <label className="panel-label px-3" htmlFor="tag-scope">
          Livello di appartenenza
        </label>
        <select
          id="tag-scope"
          className="panel-input mt-0"
          value={draft.scope}
          onChange={(e) => {
            setDraft({ ...draft, scope: e.target.value as TagScope, scopeId: null });
            setError(null);
          }}
        >
          {TAG_SCOPES.map((s) => (
            <option key={s} value={s}>
              {s === "global" ? "Globale: tutte le schede" : TAG_SCOPE_LABELS[s]}
            </option>
          ))}
        </select>
        {draft.scope !== "global" ? (
          <select
            className="panel-input mt-0"
            aria-label={draft.scope === "macro" ? "Macro del tag" : "Categoria del tag"}
            value={draft.scopeId ?? ""}
            onChange={(e) => {
              setDraft({ ...draft, scopeId: e.target.value || null });
              setError(null);
            }}
          >
            <option value="">
              {targets.length === 0
                ? draft.scope === "macro"
                  ? "Nessuna macro: creane una dalla categoria"
                  : "Nessuna categoria: creane una"
                : draft.scope === "macro"
                  ? "Scegli la macro…"
                  : "Scegli la categoria…"}
            </option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.emoji ? `${t.emoji} ` : ""}
                {t.name}
              </option>
            ))}
          </select>
        ) : null}
        {error ? (
          <p role="alert" className="px-3 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex gap-2">
        <button type="button" className="panel-btn flex-1" onClick={() => void submit()}>
          Salva
        </button>
        <button type="button" className="panel-btn-ghost flex-1" onClick={onClose}>
          Annulla
        </button>
      </div>
    </SubDialog>
  );
}

type Mode = "select" | "edit" | "delete";

/**
 * Selettore dei tag assegnabili alla scheda: globali oppure della macro/categoria
 * del segnalibro. Con matita o cestino si gestiscono tutti i tag (impostazioni, eliminazione);
 * la pressione prolungata apre le impostazioni del tag.
 */
export function TagDialog({
  store,
  selected,
  categoryId,
  tagNotes = {},
  onChange,
  onClose,
}: {
  store: BookmarkStore;
  selected: string[];
  /** Categoria della scheda: decide quali tag sono assegnabili. */
  categoryId: string | null;
  /** Appunti della scheda: togliere un tag che ne ha uno chiede conferma. */
  tagNotes?: Record<string, string>;
  onChange: (ids: string[]) => void;
  onClose: () => void;
}) {
  const { tags } = store.data;
  const [mode, setMode] = useState<Mode>("select");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmOffId, setConfirmOffId] = useState<string | null>(null);
  const [settingsId, setSettingsId] = useState<string | "new" | null>(null);
  const pressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0 });

  const available = (t: Tag) => isTagAvailable(t, categoryId, store.categoriesById);
  // In selezione: solo i tag assegnabili (più quelli già sulla scheda, per poterli togliere).
  const listed = tags.filter((t) => mode !== "select" || available(t) || selected.includes(t.id));
  const ordered = [...listed].sort((a, b) => {
    const sa = selected.includes(a.id) ? 0 : 1;
    const sb = selected.includes(b.id) ? 0 : 1;
    return sa - sb || a.name.localeCompare(b.name, "it");
  });

  const startPress = (id: string, e: React.PointerEvent) => {
    longRef.current = false;
    startRef.current = { x: e.clientX, y: e.clientY };
    // su Android il tocco lungo attiva selezione testo/menu di sistema: lo blocchiamo
    if (e.pointerType !== "mouse") {
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* cattura non disponibile: la pressione lunga funziona comunque */
      }
    }
    if (pressRef.current) clearTimeout(pressRef.current);
    pressRef.current = setTimeout(() => {
      longRef.current = true;
      if (navigator.vibrate) navigator.vibrate(25);
      setSettingsId(id);
    }, 700);
  };
  const endPress = () => {
    if (pressRef.current) clearTimeout(pressRef.current);
    pressRef.current = null;
  };
  const movePress = (e: React.PointerEvent) => {
    if (!pressRef.current) return;
    if (Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > 12) endPress();
  };

  const target = tags.find((t) => t.id === confirmId);
  const offTarget = tags.find((t) => t.id === confirmOffId);
  const editing = settingsId && settingsId !== "new" ? tags.find((t) => t.id === settingsId) : null;
  const usedBy = target ? store.data.bookmarks.filter((b) => b.tags.includes(target.id)) : [];
  const withNotes = target ? usedBy.filter((b) => b.tagNotes[target.id]?.trim()).length : 0;

  function toggle(t: Tag) {
    const on = selected.includes(t.id);
    if (!on) return onChange([...selected, t.id]);
    if (tagNotes[t.id]?.trim()) return setConfirmOffId(t.id);
    onChange(selected.filter((x) => x !== t.id));
  }

  return (
    <SubDialog onClose={onClose} title="Tag della scheda" width="34rem">
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          aria-label="Nuovo tag"
          className="panel-icon-btn"
          onClick={() => {
            setMode("select");
            setSettingsId("new");
          }}
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Impostazioni dei tag"
          aria-pressed={mode === "edit"}
          className="panel-icon-btn"
          style={{ opacity: mode === "edit" ? 1 : 0.5 }}
          onClick={() => setMode((m) => (m === "edit" ? "select" : "edit"))}
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Elimina tag"
          aria-pressed={mode === "delete"}
          className="panel-icon-btn"
          style={{ opacity: mode === "delete" ? 1 : 0.5 }}
          onClick={() => setMode((m) => (m === "delete" ? "select" : "delete"))}
        >
          <Trash2 className="h-4 w-4" />
        </button>
        <span className="min-w-0 flex-1 text-xs text-white/70">
          {mode === "delete"
            ? "Tocca un tag per eliminarlo"
            : mode === "edit"
              ? "Tocca un tag per le impostazioni"
              : "Tag globali e della macro/categoria"}
        </span>
      </div>

      <div className="flex max-h-[46dvh] flex-wrap gap-2 overflow-y-auto">
        {ordered.map((t) => {
          const on = selected.includes(t.id);
          const out = !available(t);
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={mode === "select" ? on : undefined}
              title={out ? "Non previsto per la categoria di questa scheda" : undefined}
              className={on ? "chip chip-active" : "chip"}
              style={{
                opacity: on ? 1 : 0.75,
                touchAction: "none",
                userSelect: "none",
                WebkitUserSelect: "none",
              }}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => startPress(t.id, e)}
              onPointerMove={movePress}
              onPointerUp={endPress}
              onPointerCancel={endPress}
              onClick={() => {
                if (longRef.current) return;
                if (mode === "delete") return setConfirmId(t.id);
                if (mode === "edit") return setSettingsId(t.id);
                toggle(t);
              }}
            >
              {t.emoji.trim() ? (
                <span aria-hidden="true">{t.emoji}</span>
              ) : (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: safeColor(t.color) }}
                />
              )}
              {t.name}
              {out ? <span className="text-[10px] opacity-70">(altro livello)</span> : null}
            </button>
          );
        })}
        {ordered.length === 0 ? (
          <p className="text-sm text-white/60">
            {tags.length === 0
              ? "Nessun tag: creane uno con +."
              : "Nessun tag per questa categoria: creane uno con +."}
          </p>
        ) : null}
      </div>

      <button type="button" className="panel-btn mt-4 w-full" onClick={onClose}>
        Fatto
      </button>

      {settingsId === "new" ? (
        <TagSettings
          store={store}
          title="Nuovo tag"
          initial={blankTag}
          onClose={() => setSettingsId(null)}
          onSave={async (d) => {
            const t = await store.addTag(d.name, d);
            // Il nuovo tag entra nella scheda solo se il suo livello lo prevede.
            if (isTagAvailable(t, categoryId, store.categoriesById)) onChange([...selected, t.id]);
          }}
        />
      ) : null}

      {editing ? (
        <TagSettings
          store={store}
          title="Impostazioni tag"
          initial={editing}
          onClose={() => setSettingsId(null)}
          onSave={async (d) => {
            await store.updateTag({ ...editing, ...d });
          }}
        />
      ) : null}

      {offTarget ? (
        <ConfirmDialog
          title="Togliere il tag?"
          message={`Il tag «${offTarget.name}» ha un appunto su questa scheda: togliendolo l’appunto viene eliminato.`}
          confirmLabel="Togli tag e appunto"
          onCancel={() => setConfirmOffId(null)}
          onConfirm={() => {
            onChange(selected.filter((x) => x !== offTarget.id));
            setConfirmOffId(null);
          }}
        />
      ) : null}

      {target ? (
        <ConfirmDialog
          message={`Eliminare il tag «${target.name}»?${
            usedBy.length
              ? ` È usato da ${usedBy.length} ${usedBy.length === 1 ? "scheda" : "schede"}${
                  withNotes ? `, ${withNotes} con appunti che verranno eliminati` : ""
                }.`
              : ""
          }`}
          onCancel={() => setConfirmId(null)}
          onConfirm={async () => {
            try {
              await store.removeTag(target.id);
              onChange(selected.filter((x) => x !== target.id));
            } catch {
              // errore già mostrato: il tag resta
            } finally {
              setConfirmId(null);
            }
          }}
        />
      ) : null}
    </SubDialog>
  );
}

