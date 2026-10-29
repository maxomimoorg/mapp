import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import { toggleMacro, type FilterState } from "@/lib/bookmarks/filter";
import type { Category } from "@/lib/bookmarks/types";
import { priorityColor } from "@/lib/bookmarks/priority";

/**
 * Chiave di localStorage dove salviamo gli id delle macro CHIUSE.
 * Il suffisso ".v1" è una "versione dello schema": se un giorno cambiamo
 * il formato dei dati salvati, basta passare a ".v2" per non leggere
 * per errore i vecchi valori.
 */
const COLLAPSED_KEY = "mapp.filter.collapsedMacros.v1";

/** Legge in modo sicuro l'elenco delle macro chiuse da localStorage. */
function loadCollapsed(): string[] {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    // Accettiamo solo un array di stringhe: dati corrotti = nessun cassetto chiuso.
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    // localStorage può essere bloccato (es. navigazione privata): ignoriamo l'errore.
    return [];
  }
}

/** Salva l'elenco delle macro chiuse; eventuali errori vengono ignorati. */
function saveCollapsed(ids: string[]) {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(ids));
  } catch {
    /* spazio esaurito o storage non disponibile: la UI funziona comunque */
  }
}

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/*
 * Classi comuni dei due pulsanti di modalità priorità:
 * bassi (h-7) e larghi (px-3.5), angoli leggermente arrotondati,
 * testo nero in grassetto per contrastare con il gradiente colorato.
 */
const MODE_BTN_BASE = "h-7 rounded-md px-3.5 text-xs font-extrabold text-black transition-opacity";
/* Pulsante attivo: piena opacità + anello bianco per evidenziarlo. */
const MODE_BTN_ON = "opacity-100 ring-2 ring-white shadow-sm";
/* Pulsante inattivo: attenuato, si "accende" leggermente al passaggio del mouse. */
const MODE_BTN_OFF = "opacity-35 hover:opacity-60";

export function FilterPanel({
  store,
  filter,
  setFilter,
}: {
  store: BookmarkStore;
  filter: FilterState;
  setFilter: (f: FilterState) => void;
}) {
  const { categories, macros } = store.data;
  const catKeys = [...categories.map((c) => c.id), "none"];
  const tagKeys = [...store.data.tags.map((t) => t.id), "none"];
  const allCats = filter.excludedCategories.length === 0;
  const allTags = filter.excludedTags.length === 0;
  const excludedMacros = filter.excludedMacros ?? [];
  const macroIds = new Set(macros.map((m) => m.id));
  const loose = categories.filter((c) => !c.macroId || !macroIds.has(c.macroId));

  /*
   * Stato dei cassetti. Memorizziamo le macro CHIUSE (non quelle aperte):
   * così ogni macro nuova o sconosciuta risulta automaticamente APERTA,
   * che è il comportamento di default richiesto.
   */
  const [collapsed, setCollapsed] = useState<string[]>([]);

  /*
   * Ripristino da localStorage DOPO il primo render (useEffect).
   * Leggere localStorage durante il render causerebbe differenze tra
   * l'HTML generato dal server (dove localStorage non esiste) e il client.
   */
  useEffect(() => {
    setCollapsed(loadCollapsed());
  }, []);

  /** Apre/chiude un cassetto e persiste subito la nuova lista. */
  const toggleDrawer = (id: string) => {
    setCollapsed((prev) => {
      const next = toggle(prev, id);
      saveCollapsed(next);
      return next;
    });
  };

  const catRow = (c: Category, dimmed = false) => (
    <label
      key={c.id}
      className={`flex items-center gap-2 py-1 text-sm ${dimmed ? "opacity-40" : ""}`}
    >
      <input
        type="checkbox"
        checked={!filter.excludedCategories.includes(c.id)}
        onChange={() =>
          setFilter({ ...filter, excludedCategories: toggle(filter.excludedCategories, c.id) })
        }
      />
      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />
      {c.emoji ? <span>{c.emoji}</span> : null}
      {c.name}
    </label>
  );

  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold tracking-wide">Filtro</h2>

      {/* ───────────── 1ª AREA: PRIORITÀ ───────────── */}
      {/*
        Un'unica riga compatta: etichetta, i due pulsanti di modalità e il
        valore corrente. Usare una sola riga flex risparmia spazio verticale.
      */}
      <div className="flex items-center gap-2">
        <p className="text-[11px] uppercase tracking-wide text-white/50">Priorità</p>

        {/*
          role="group" + aria-label raggruppano i due pulsanti per gli screen
          reader; aria-pressed comunica quale modalità è attiva.
        */}
        <div role="group" aria-label="Modalità priorità" className="flex items-center gap-1.5">
          {/* 1° tasto "<": priorità MINORE di N% → gradiente "caldo" rosso→giallo. */}
          <button
            type="button"
            aria-pressed={filter.priorityMode === "lt"}
            aria-label="Mostra priorità minore della soglia"
            className={`${MODE_BTN_BASE} bg-gradient-to-r from-red-500 via-orange-500 to-yellow-500 ${
              filter.priorityMode === "lt" ? MODE_BTN_ON : MODE_BTN_OFF
            }`}
            onClick={() => setFilter({ ...filter, priorityMode: "lt" })}
          >
            &lt;
          </button>
          {/* 2° tasto ">": priorità MAGGIORE di N% → gradiente "freddo" giallo→turchese. */}
          <button
            type="button"
            aria-pressed={filter.priorityMode === "gt"}
            aria-label="Mostra priorità maggiore della soglia"
            className={`${MODE_BTN_BASE} bg-gradient-to-r from-yellow-500 via-green-500 to-cyan-500 ${
              filter.priorityMode === "gt" ? MODE_BTN_ON : MODE_BTN_OFF
            }`}
            onClick={() => setFilter({ ...filter, priorityMode: "gt" })}
          >
            &gt;
          </button>
        </div>

        {/* ml-auto spinge il valore percentuale all'estremità destra della riga. */}
        <span
          className="ml-auto text-sm font-medium"
          style={{ color: priorityColor(filter.priority) }}
        >
          {filter.priority}%
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={filter.priority}
        aria-label="Soglia di priorità"
        className="panel-range mt-1.5 w-full"
        style={{ accentColor: priorityColor(filter.priority) }}
        onChange={(e) => setFilter({ ...filter, priority: Number(e.target.value) })}
      />

      {/* ───────────── 2ª AREA: MACRO / CATEGORIE ───────────── */}
      <p className="mb-1 mt-4 text-[11px] uppercase tracking-wide text-white/50">Categorie</p>
      <label className="flex items-center gap-2 py-1 text-sm">
        <input
          type="checkbox"
          checked={allCats}
          onChange={() => setFilter({ ...filter, excludedCategories: allCats ? catKeys : [] })}
        />
        Tutte / nessuna
      </label>

      {macros.map((m) => {
        const off = excludedMacros.includes(m.id);
        const inMacro = categories.filter((c) => c.macroId === m.id);
        const isOpen = !collapsed.includes(m.id);
        // id univoco del contenuto: serve ad aria-controls per collegarlo all'intestazione.
        const panelId = `filter-macro-panel-${m.id}`;
        return (
          <div key={m.id} className="mt-1 rounded-md border border-white/15 px-2 py-1">
            {/*
              Intestazione del cassetto: checkbox e pulsante sono FRATELLI.
              Così il click sulla checkbox filtra la macro, mentre il click
              sul pulsante apre/chiude il cassetto, senza interferenze.
            */}
            <div className="flex items-center gap-2 py-1 text-sm font-semibold">
              <input
                type="checkbox"
                aria-label={`Mostra macro ${m.name}`}
                checked={!off}
                onChange={() => setFilter(toggleMacro(filter, m.id))}
              />
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="flex flex-1 items-center gap-1.5 text-left"
                onClick={() => toggleDrawer(m.id)}
              >
                {/* La freccia ruota di 90° quando il cassetto è aperto. */}
                <ChevronRight
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`}
                />
                {m.emoji ? <span>{m.emoji}</span> : null}
                {m.name}
              </button>
            </div>
            {/* Il contenuto viene renderizzato solo a cassetto aperto. */}
            {isOpen ? (
              <div id={panelId} className="pl-5">
                {inMacro.length === 0 ? (
                  <p className="py-1 text-xs text-white/40">Nessuna categoria</p>
                ) : (
                  inMacro.map((c) => catRow(c, off))
                )}
              </div>
            ) : null}
          </div>
        );
      })}

      {/* Categorie sfuse (senza macro) e "Senza categoria", subito sotto i cassetti. */}
      {loose.map((c) => catRow(c))}
      <label className="flex items-center gap-2 py-1 text-sm">
        <input
          type="checkbox"
          checked={!filter.excludedCategories.includes("none")}
          onChange={() =>
            setFilter({ ...filter, excludedCategories: toggle(filter.excludedCategories, "none") })
          }
        />
        Senza categoria
      </label>

      {/* ───────────── 3ª AREA: TAG (invariata) ───────────── */}
      <p className="mb-1 mt-4 text-[11px] uppercase tracking-wide text-white/50">Tag</p>
      <label className="flex items-center gap-2 py-1 text-sm">
        <input
          type="checkbox"
          checked={allTags}
          onChange={() => setFilter({ ...filter, excludedTags: allTags ? tagKeys : [] })}
        />
        Tutti / nessuno
      </label>
      <div className="mt-1 flex flex-wrap gap-1">
        {store.data.tags.map((t) => {
          const active = !filter.excludedTags.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              className={active ? "chip chip-active" : "chip"}
              onClick={() =>
                setFilter({ ...filter, excludedTags: toggle(filter.excludedTags, t.id) })
              }
            >
              {t.name}
            </button>
          );
        })}
        <button
          type="button"
          className={!filter.excludedTags.includes("none") ? "chip chip-active" : "chip"}
          onClick={() =>
            setFilter({ ...filter, excludedTags: toggle(filter.excludedTags, "none") })
          }
        >
          Senza tag
        </button>
      </div>
    </div>
  );
}
