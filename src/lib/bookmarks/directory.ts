import { notesToText } from "./rich-text";
import { priorityBand } from "./priority";
import type { Bookmark, Category, Macro, Tag } from "./types";

/** Raggruppamenti/ordinamenti disponibili nella Rubrica. */
export const DIRECTORY_SORTS = ["alpha", "city", "category", "priority", "updated"] as const;
export type DirectorySort = (typeof DIRECTORY_SORTS)[number];

export const DIRECTORY_SORT_LABELS: Record<DirectorySort, string> = {
  alpha: "A–Z",
  city: "Città",
  category: "Macro / Categoria",
  priority: "Priorità",
  updated: "Ultima modifica",
};

const SORT_KEY = "mapp.directory.sort.v1";

export function loadDirectorySort(): DirectorySort {
  try {
    const raw = window.localStorage.getItem(SORT_KEY);
    return DIRECTORY_SORTS.includes(raw as DirectorySort) ? (raw as DirectorySort) : "alpha";
  } catch {
    return "alpha";
  }
}

export function saveDirectorySort(sort: DirectorySort): void {
  try {
    window.localStorage.setItem(SORT_KEY, sort);
  } catch {
    /* storage non disponibile */
  }
}

export interface DirectoryContext {
  categoriesById: Record<string, Category | undefined>;
  macros: readonly Macro[];
  tags: readonly Tag[];
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("it")
    .trim();

/** Ricerca locale: ogni parola deve comparire in nome, città, indirizzo, note o appunti dei tag. */
export function matchesDirectoryQuery(b: Bookmark, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(
    [b.name, b.city, b.address, notesToText(b.notes), ...Object.values(b.tagNotes)].join("\n"),
  );
  return words.every((w) => haystack.includes(w));
}

export interface DirectoryGroup {
  key: string;
  label: string;
  items: Bookmark[];
}

const byName = (a: Bookmark, b: Bookmark) =>
  a.name.localeCompare(b.name, "it", { sensitivity: "base", numeric: true }) ||
  a.createdAt - b.createdAt;

function groupBy(
  items: Bookmark[],
  keyOf: (b: Bookmark) => { key: string; label: string; order: string | number },
): DirectoryGroup[] {
  const groups = new Map<string, DirectoryGroup & { order: string | number }>();
  for (const b of items) {
    const { key, label, order } = keyOf(b);
    const g = groups.get(key) ?? { key, label, order, items: [] };
    g.items.push(b);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) =>
      typeof a.order === "number" && typeof b.order === "number"
        ? a.order - b.order
        : String(a.order).localeCompare(String(b.order), "it", { sensitivity: "base" }),
    )
    .map(({ key, label, items: list }) => ({ key, label, items: list }));
}

/** Ordina e raggruppa i segnalibri della Rubrica. I gruppi «senza…» vanno sempre in fondo. */
export function groupDirectory(
  bookmarks: readonly Bookmark[],
  sort: DirectorySort,
  ctx: DirectoryContext,
): DirectoryGroup[] {
  const items = [...bookmarks].sort(byName);
  const LAST = "\uffff";
  switch (sort) {
    case "alpha":
      return groupBy(items, (b) => {
        const first = fold(b.name).charAt(0).toUpperCase();
        return /[A-Z]/.test(first)
          ? { key: first, label: first, order: first }
          : { key: "#", label: "#", order: LAST };
      });
    case "city":
      return groupBy(items, (b) => {
        const city = b.city.trim();
        return city
          ? { key: fold(city), label: city, order: city }
          : { key: "", label: "Città non nota", order: LAST };
      });
    case "category":
      return groupBy(items, (b) => {
        const cat = b.categoryId ? ctx.categoriesById[b.categoryId] : undefined;
        if (!cat) return { key: "", label: "Senza categoria", order: LAST };
        const macro = cat.macroId ? ctx.macros.find((m) => m.id === cat.macroId) : undefined;
        const catLabel = `${cat.emoji ? `${cat.emoji} ` : ""}${cat.name}`;
        return macro
          ? {
              key: cat.id,
              label: `${macro.emoji ? `${macro.emoji} ` : ""}${macro.name} / ${catLabel}`,
              order: `${macro.name}\u0001${cat.name}`,
            }
          : { key: cat.id, label: catLabel, order: `\ufffe${cat.name}` };
      });
    case "priority": {
      const sorted = [...items].sort((a, b) => b.priority - a.priority || byName(a, b));
      return groupBy(sorted, (b) => {
        const band = priorityBand(b.priority);
        return { key: band.key, label: band.label, order: band.order };
      });
    }
    case "updated": {
      const sorted = [...items].sort((a, b) => b.updatedAt - a.updatedAt || byName(a, b));
      return groupBy(sorted, (b) => {
        const d = new Date(b.updatedAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const label = d.toLocaleDateString("it", { month: "long", year: "numeric" });
        return { key, label, order: -(d.getFullYear() * 12 + d.getMonth()) };
      });
    }
  }
}
