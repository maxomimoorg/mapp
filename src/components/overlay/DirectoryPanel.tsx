import { useMemo } from "react";
import { MapPin, Move, Pencil, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { BookmarkAvatarContent } from "@/components/bookmark/BookmarkAvatar";
import { TagGlyph } from "@/components/bookmark/TagGlyph";
import { bookmarkAvatar } from "@/lib/bookmarks/avatar";
import { cityLabel } from "@/lib/bookmarks/city";
import {
  DIRECTORY_SORTS,
  DIRECTORY_SORT_LABELS,
  groupDirectory,
  matchesDirectoryQuery,
  type DirectorySort,
} from "@/lib/bookmarks/directory";
import {
  defaultFilter,
  isFilterActive,
  matchesFilter,
  type FilterState,
} from "@/lib/bookmarks/filter";
import { priorityColor } from "@/lib/bookmarks/priority";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import { safeColor, type Bookmark } from "@/lib/bookmarks/types";

export function DirectoryPanel({
  store,
  filter,
  query,
  sort,
  onQuery,
  onSort,
  onResetFilter,
  onFilters,
  onCreate,
  onGoTo,
  onEdit,
  onMove,
  onClose,
}: {
  store: BookmarkStore;
  filter: FilterState;
  query: string;
  sort: DirectorySort;
  onQuery: (query: string) => void;
  onSort: (sort: DirectorySort) => void;
  onResetFilter: (filter: FilterState) => void;
  onFilters: () => void;
  onCreate: () => void;
  onGoTo: (bookmark: Bookmark) => void;
  onEdit: (bookmark: Bookmark) => void;
  onMove: (bookmark: Bookmark) => void;
  onClose: () => void;
}) {
  const groups = useMemo(
    () =>
      groupDirectory(
        store.data.bookmarks.filter(
          (b) => matchesFilter(b, filter, store.categoriesById) && matchesDirectoryQuery(b, query),
        ),
        sort,
        { categoriesById: store.categoriesById, macros: store.data.macros, tags: store.data.tags },
      ),
    [store.data, store.categoriesById, filter, query, sort],
  );
  const count = groups.reduce((n, group) => n + group.items.length, 0);
  const active = isFilterActive(filter);

  return (
    <section className="directory-panel pill-ui" aria-label="Rubrica dei segnalibri">
      <header className="mb-3 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-sm font-semibold">
          Rubrica <span className="directory-muted">· {count}</span>
        </h2>
        <button
          type="button"
          className="panel-icon-btn"
          aria-label="Chiudi Rubrica"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </button>
      </header>
      <div className="directory-toolbar mb-3 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
        <label className="pill-cell min-w-0">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
          <input
            type="search"
            aria-label="Cerca nella Rubrica"
            placeholder="Nome, città, note…"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="min-w-0 w-full bg-transparent outline-hidden"
          />
        </label>
        <button
          type="button"
          className="panel-icon-btn relative"
          aria-label={active ? "Apri filtri, filtri attivi" : "Apri filtri"}
          onClick={onFilters}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {active ? <span className="tag-note-dot" aria-hidden="true" /> : null}
        </button>
        <button
          type="button"
          className="panel-icon-btn"
          aria-label="Nuovo segnalibro"
          onClick={onCreate}
        >
          <Plus className="h-4 w-4" />
        </button>
        <select
          className="panel-input col-span-3 mt-0 text-sm"
          aria-label="Ordina e raggruppa Rubrica"
          value={sort}
          onChange={(e) => onSort(e.target.value as DirectorySort)}
        >
          {DIRECTORY_SORTS.map((s) => (
            <option key={s} value={s}>
              {DIRECTORY_SORT_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="directory-list max-h-[65dvh] space-y-4 overflow-y-auto" aria-live="polite">
        {groups.map((group) => (
          <section key={group.key} aria-label={group.label}>
            <h3 className="directory-muted mb-2 px-2 text-xs font-semibold">{group.label}</h3>
            <ul className="space-y-2">
              {group.items.map((b) => {
                const category = b.categoryId ? store.categoriesById[b.categoryId] : undefined;
                const macro = store.data.macros.find((m) => m.id === category?.macroId);
                const tags = b.tags.flatMap((id) => {
                  const tag = store.data.tags.find((t) => t.id === id);
                  return tag ? [tag] : [];
                });
                return (
                  <li
                    key={b.id}
                    className="directory-row pill-cell"
                    aria-label={`Segnalibro ${b.name || "Senza nome"}`}
                  >
                    <span
                      className="directory-avatar h-11 w-11 shrink-0 overflow-hidden rounded-full border-2"
                      style={{ borderColor: safeColor(category?.color) }}
                    >
                      <BookmarkAvatarContent
                        avatar={bookmarkAvatar(b, store.categoriesById, store.photoUrls)}
                        size="sm"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{b.name || "Senza nome"}</p>
                      <p className="directory-muted flex min-w-0 items-center gap-1 text-xs">
                        <MapPin aria-hidden="true" className="h-3 w-3 shrink-0 text-move" />
                        <span className="truncate">{cityLabel(b.city)}</span>
                        <span
                          title={[macro?.name, category?.name].filter(Boolean).join(" / ")}
                          className="shrink-0"
                        >
                          {macro?.emoji} {category?.emoji}
                        </span>
                      </p>
                      {tags.length ? (
                        <span className="mt-1 flex gap-1 overflow-x-auto" aria-label="Tag attivi">
                          {tags.map((tag) => (
                            <span
                              key={tag.id}
                              className="tag-cell h-5 w-5 shrink-0 text-xs"
                              role="img"
                              aria-label={`${tag.name}${b.tagNotes[tag.id]?.trim() ? ", con appunto" : ""}`}
                              title={tag.name}
                            >
                              <TagGlyph tag={tag} />
                              {b.tagNotes[tag.id]?.trim() ? (
                                <span aria-hidden="true" className="tag-note-dot" />
                              ) : null}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </div>
                    <span
                      className="pill-badge shrink-0"
                      aria-label={`Priorità ${b.priority}%`}
                      style={{ borderColor: priorityColor(b.priority) }}
                    >
                      {b.priority}%
                    </span>
                    <div className="directory-actions flex shrink-0 gap-1">
                      <button
                        type="button"
                        className="panel-icon-btn"
                        aria-label={`Vai sulla mappa: ${b.name}`}
                        title="Vai sulla mappa"
                        onClick={() => onGoTo(b)}
                      >
                        <MapPin className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="panel-icon-btn"
                        aria-label={`Modifica: ${b.name}`}
                        title="Modifica"
                        onClick={() => onEdit(b)}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="panel-icon-btn text-move"
                        aria-label={`Sposta: ${b.name}`}
                        title="Sposta"
                        onClick={() => onMove(b)}
                      >
                        <Move className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {count === 0 ? (
          <div className="space-y-3 py-6 text-center">
            <p>{store.data.bookmarks.length ? "Nessun risultato" : "Nessun segnalibro"}</p>
            <button
              type="button"
              className="panel-btn-ghost"
              onClick={() => {
                onResetFilter(defaultFilter);
                onQuery("");
              }}
            >
              Azzera filtri e ricerca
            </button>
            {store.data.bookmarks.length === 0 ? (
              <button type="button" className="panel-btn" onClick={onCreate}>
                Crea un segnalibro
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
