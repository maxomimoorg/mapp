import { useState } from "react";
import { Check, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, SubDialog } from "./SubDialog";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import { safeColor, type Category } from "@/lib/bookmarks/types";

interface Draft {
  name: string;
  color: string;
  emoji: string;
  macroId: string | null;
}

const blank: Draft = { name: "", color: "#e2b714", emoji: "", macroId: null };

function CategoryForm({
  store,
  draft,
  setDraft,
  action,
  onSubmit,
}: {
  store: BookmarkStore;
  draft: Draft;
  setDraft: (d: Draft) => void;
  action: string;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-white/20 p-2">
      <div className="flex items-center gap-2">
        <input
          className="panel-input mt-0 w-14 shrink-0 text-center"
          aria-label="Emoji categoria"
          placeholder="🙂"
          value={draft.emoji}
          onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
        />
        <input
          className="panel-input mt-0 flex-1"
          autoFocus
          placeholder="Nome categoria"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
        <input
          type="color"
          aria-label="Colore categoria"
          className="h-11 w-12 shrink-0 rounded border border-white/25 bg-transparent"
          value={draft.color}
          onChange={(e) => setDraft({ ...draft, color: e.target.value })}
        />
      </div>
      <div className="flex items-center gap-2">
        <select
          className="panel-input mt-0 flex-1"
          aria-label="Macro della categoria"
          value={draft.macroId ?? ""}
          onChange={(e) => setDraft({ ...draft, macroId: e.target.value || null })}
        >
          <option value="">Nessuna macro</option>
          {store.data.macros.map((m) => (
            <option key={m.id} value={m.id}>
              {m.emoji ? `${m.emoji} ` : ""}
              {m.name}
            </option>
          ))}
        </select>
        <button type="button" className="panel-btn shrink-0" onClick={onSubmit}>
          {action}
        </button>
      </div>
    </div>
  );
}

// Form macro (emoji + nome + Salva/Annulla), usato sia inline nel cassetto
// in modifica sia in fondo al pannello per la creazione.
function MacroForm({
  name,
  emoji,
  setName,
  setEmoji,
  onSave,
  onCancel,
}: {
  name: string;
  emoji: string;
  setName: (v: string) => void;
  setEmoji: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/20 p-2">
      <input
        className="panel-input mt-0 w-14 shrink-0 text-center"
        aria-label="Emoji macro"
        placeholder="📁"
        value={emoji}
        onChange={(e) => setEmoji(e.target.value)}
      />
      <input
        className="panel-input mt-0 min-w-0 flex-1"
        autoFocus
        placeholder="Nome macro"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSave();
          if (e.key === "Escape") onCancel();
        }}
      />
      <button type="button" className="panel-btn shrink-0" onClick={onSave}>
        Salva
      </button>
      <button type="button" className="panel-btn-ghost shrink-0" onClick={onCancel}>
        Annulla
      </button>
    </div>
  );
}

export function CategoryDialog({
  store,
  selectedId,
  onSelect,
  onClose,
}: {
  store: BookmarkStore;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const { categories, macros } = store.data;
  const [editId, setEditId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const target = categories.find((c) => c.id === confirmId);

  // Gestione macro: editMacroId è l'id della macro in modifica, "new" per la
  // creazione, null se nessun form macro è aperto.
  const [editMacroId, setEditMacroId] = useState<string | null>(null);
  const [macroName, setMacroName] = useState("");
  const [macroEmoji, setMacroEmoji] = useState("");
  const [confirmMacroId, setConfirmMacroId] = useState<string | null>(null);
  const macroTarget = macros.find((m) => m.id === confirmMacroId);
  const macroLinked = categories.filter((c) => c.macroId === confirmMacroId).length;

  const saveMacro = async () => {
    if (!macroName.trim()) return;
    if (editMacroId === "new") await store.addMacro(macroName.trim(), macroEmoji.trim());
    else {
      const m = macros.find((x) => x.id === editMacroId);
      if (m) await store.updateMacro({ ...m, name: macroName.trim(), emoji: macroEmoji.trim() });
    }
    setEditMacroId(null);
  };

  // Stato dei cassetti: un Set con gli id delle macro aperte.
  // Parte vuoto, quindi di default tutti i cassetti sono CHIUSI.
  const [openMacros, setOpenMacros] = useState<Set<string>>(() => new Set());

  // Toggle di un cassetto: creiamo SEMPRE un nuovo Set (immutabilità),
  // altrimenti React non si accorgerebbe del cambiamento e non ridisegnerebbe.
  const toggleMacro = (id: string) =>
    setOpenMacros((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Raggruppamento per chiave (macroId): una sola passata sull'array delle
  // categorie produce una mappa macroId -> categorie di quella macro.
  // Le categorie senza macro (o con una macro non più esistente) finiscono in "loose".
  const byMacro = new Map<string, Category[]>();
  const loose: Category[] = [];
  for (const c of categories) {
    if (c.macroId && macros.some((m) => m.id === c.macroId)) {
      const list = byMacro.get(c.macroId) ?? [];
      list.push(c);
      byMacro.set(c.macroId, list);
    } else {
      loose.push(c);
    }
  }

  const startEdit = (c: Category) => {
    setEditId(c.id);
    setDraft({ name: c.name, color: safeColor(c.color), emoji: c.emoji, macroId: c.macroId });
    setCreating(false);
  };

  // Riga di una singola categoria (o il suo form di modifica).
  const renderCategory = (c: Category) => {
    return editId === c.id ? (
      <CategoryForm
        key={c.id}
        store={store}
        draft={draft}
        setDraft={setDraft}
        action="Salva"
        onSubmit={async () => {
          if (!draft.name.trim()) return;
          await store.updateCategory({
            ...c,
            ...draft,
            name: draft.name.trim(),
            emoji: draft.emoji.trim(),
          });
          setEditId(null);
        }}
      />
    ) : (
      <div key={c.id} className="flex items-center gap-1">
        <button
          type="button"
          className="panel-menu-item flex-1 rounded-lg"
          onClick={() => {
            onSelect(c.id);
            onClose();
          }}
        >
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-full"
            style={{ backgroundColor: safeColor(c.color) }}
          />
          {c.emoji ? <span>{c.emoji}</span> : null}
          {/* Niente più badge della macro: la categoria è già dentro il suo cassetto. */}
          <span className="flex-1 truncate text-left">{c.name}</span>
          {selectedId === c.id ? <Check className="h-4 w-4" /> : null}
        </button>
        <button
          type="button"
          aria-label={`Modifica ${c.name}`}
          className="panel-icon-btn"
          onClick={() => startEdit(c)}
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={`Elimina ${c.name}`}
          className="panel-icon-btn"
          onClick={() => setConfirmId(c.id)}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  return (
    <SubDialog onClose={onClose} title="Categoria" width="32rem">
      <div className="max-h-[52dvh] space-y-1 overflow-y-auto pr-1">
        <button
          type="button"
          className="panel-menu-item w-full rounded-lg"
          onClick={() => {
            onSelect(null);
            onClose();
          }}
        >
          <span className="flex-1 text-left">Nessuna categoria</span>
          {selectedId === null ? <Check className="h-4 w-4" /> : null}
        </button>

        {/* Un cassetto per ogni macro, nell'ordine in cui sono definite. */}
        {macros.map((m) => {
          const list = byMacro.get(m.id) ?? [];
          const open = openMacros.has(m.id);
          const panelId = `macro-panel-${m.id}`;
          return (
            <div key={m.id}>
              {/* Intestazione cliccabile: aria-expanded comunica lo stato agli
                  screen reader, aria-controls indica quale pannello governa. */}
              {editMacroId === m.id ? (
                <MacroForm
                  name={macroName}
                  emoji={macroEmoji}
                  setName={setMacroName}
                  setEmoji={setMacroEmoji}
                  onSave={saveMacro}
                  onCancel={() => setEditMacroId(null)}
                />
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="panel-menu-item min-w-0 flex-1 rounded-lg"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => toggleMacro(m.id)}
                  >
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
                      aria-hidden="true"
                    />
                    {m.emoji ? <span>{m.emoji}</span> : null}
                    <span className="min-w-0 truncate text-left">{m.name}</span>
                    {/* Contatore centrato nello spazio tra nome e azioni. */}
                    <span className="flex-1 text-center text-xs text-white/50">
                      ({list.length})
                    </span>
                  </button>
                  {/* Azioni visibili solo a cassetto chiuso. Sono fratelli del
                      pulsante di toggle (niente <button> annidati); stopPropagation
                      evita comunque che il click arrivi a eventuali contenitori. */}
                  {!open ? (
                    <>
                      <button
                        type="button"
                        aria-label={`Modifica macro ${m.name}`}
                        className="panel-icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditMacroId(m.id);
                          setMacroName(m.name);
                          setMacroEmoji(m.emoji);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Elimina macro ${m.name}`}
                        className="panel-icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmMacroId(m.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  ) : null}
                </div>
              )}
              {/* Contenuto: renderizzato solo se aperto, con rientro e bordo
                  a sinistra per evidenziare la gerarchia. */}
              {open ? (
                <div id={panelId} className="ml-2 space-y-1 border-l border-white/10 pl-3">
                  {list.length ? (
                    list.map(renderCategory)
                  ) : (
                    <p className="py-2 text-xs text-white/50">Nessuna categoria</p>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}

        {/* Categorie senza macro: restano visibili, fuori dai cassetti. */}
        {loose.map(renderCategory)}
      </div>

      {editMacroId === "new" ? (
        <div className="mt-3">
          <MacroForm
            name={macroName}
            emoji={macroEmoji}
            setName={setMacroName}
            setEmoji={setMacroEmoji}
            onSave={saveMacro}
            onCancel={() => setEditMacroId(null)}
          />
        </div>
      ) : (
        <button
          type="button"
          className="panel-btn-ghost mt-3 w-full border border-white/40"
          onClick={() => {
            setEditMacroId("new");
            setMacroName("");
            setMacroEmoji("");
          }}
        >
          <Plus className="h-4 w-4" /> Nuova macro
        </button>
      )}

      {creating ? (
        <div className="mt-2">
          <CategoryForm
            store={store}
            draft={draft}
            setDraft={setDraft}
            action="Aggiungi"
            onSubmit={async () => {
              if (!draft.name.trim()) return;
              const c = await store.addCategory(
                draft.name.trim(),
                draft.color,
                draft.emoji.trim(),
                draft.macroId,
              );
              onSelect(c.id);
              setCreating(false);
              onClose();
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          className="panel-btn mt-2 w-full"
          onClick={() => {
            setEditId(null);
            setDraft(blank);
            setCreating(true);
          }}
        >
          <Plus className="h-4 w-4" /> Nuova categoria
        </button>
      )}

      {target ? (
        <ConfirmDialog
          message={`Eliminare la categoria «${target.name}»?`}
          onCancel={() => setConfirmId(null)}
          onConfirm={async () => {
            await store.removeCategory(target.id);
            if (selectedId === target.id) onSelect(null);
            setConfirmId(null);
          }}
        />
      ) : null}

      {macroTarget ? (
        <ConfirmDialog
          message={`Eliminare la macro «${macroTarget.name}»? ${macroLinked ? `Le sue ${macroLinked} categorie restano, senza macro.` : ""}`}
          onCancel={() => setConfirmMacroId(null)}
          onConfirm={async () => {
            await store.removeMacro(macroTarget.id);
            setConfirmMacroId(null);
          }}
        />
      ) : null}
    </SubDialog>
  );
}
