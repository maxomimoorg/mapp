import type { Bookmark, Category, Macro, Tag, TagScope } from "./types";

type CategoryIndex = Record<string, Category | undefined>;

/** Macro della categoria scelta (null se la scheda non ha categoria o la categoria non ha macro). */
export function macroIdOf(categoryId: string | null, categoriesById: CategoryIndex): string | null {
  return categoryId ? (categoriesById[categoryId]?.macroId ?? null) : null;
}

/** Un tag è assegnabile se è globale oppure appartiene alla macro o alla categoria della scheda. */
export function isTagAvailable(
  tag: Tag,
  categoryId: string | null,
  categoriesById: CategoryIndex,
): boolean {
  if (tag.scope === "global" || !tag.scopeId) return true;
  if (tag.scope === "category") return tag.scopeId === categoryId;
  return tag.scopeId === macroIdOf(categoryId, categoriesById);
}

export function availableTags(
  tags: readonly Tag[],
  categoryId: string | null,
  categoriesById: CategoryIndex,
): Tag[] {
  return tags.filter((t) => isTagAvailable(t, categoryId, categoriesById));
}

/** Tag già sulla scheda che la nuova categoria non prevede: vanno confermati, mai tolti in silenzio. */
export function orphanedTags(
  bookmark: Pick<Bookmark, "tags">,
  tags: readonly Tag[],
  nextCategoryId: string | null,
  categoriesById: CategoryIndex,
): Tag[] {
  return bookmark.tags
    .map((id) => tags.find((t) => t.id === id))
    .filter((t): t is Tag => !!t && !isTagAvailable(t, nextCategoryId, categoriesById));
}

/** Toglie i tag indicati dalla scheda insieme ai loro appunti. */
export function withoutTags<T extends Pick<Bookmark, "tags" | "tagNotes">>(
  bookmark: T,
  ids: readonly string[],
): T {
  const drop = new Set(ids);
  return {
    ...bookmark,
    tags: bookmark.tags.filter((id) => !drop.has(id)),
    tagNotes: Object.fromEntries(Object.entries(bookmark.tagNotes).filter(([id]) => !drop.has(id))),
  };
}

export const TAG_SCOPE_LABELS: Record<TagScope, string> = {
  global: "Globale",
  macro: "Macro",
  category: "Categoria",
};

/** Descrizione leggibile del livello: «Globale», «Macro: Cibo», «Categoria: Pizzerie». */
export function tagScopeLabel(
  tag: Tag,
  macros: readonly Macro[],
  categories: readonly Category[],
): string {
  if (tag.scope === "global" || !tag.scopeId) return TAG_SCOPE_LABELS.global;
  const list = tag.scope === "macro" ? macros : categories;
  const name = list.find((x) => x.id === tag.scopeId)?.name;
  return `${TAG_SCOPE_LABELS[tag.scope]}: ${name ?? "non più presente"}`;
}

/** Appunti della scheda nell'ordine dei tag, solo per i tag che ne hanno uno. */
export function tagNoteEntries(
  bookmark: Pick<Bookmark, "tags" | "tagNotes">,
  tags: readonly Tag[],
): Array<{ tag: Tag; note: string }> {
  const out: Array<{ tag: Tag; note: string }> = [];
  for (const id of bookmark.tags) {
    const tag = tags.find((t) => t.id === id);
    const note = bookmark.tagNotes[id]?.trim();
    if (tag && note) out.push({ tag, note });
  }
  return out;
}
