export interface Macro {
  id: string;
  name: string;
  emoji: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  emoji: string;
  macroId: string | null;
}

/** Tipo di tag: enum pensato per estensioni future; per ora esiste solo il tag semplice. */
export const TAG_TYPES = ["simple"] as const;
export type TagType = (typeof TAG_TYPES)[number];

/** Livello di appartenenza: un tag vale ovunque, per una macro o per una categoria. */
export const TAG_SCOPES = ["global", "macro", "category"] as const;
export type TagScope = (typeof TAG_SCOPES)[number];

export interface Tag {
  id: string;
  name: string;
  emoji: string;
  color: string;
  type: TagType;
  scope: TagScope;
  /** ID della macro o della categoria a cui il tag appartiene; null se globale. */
  scopeId: string | null;
}

export interface Bookmark {
  id: string;
  name: string;
  lat: number;
  lng: number;
  categoryId: string | null;
  notes: string;
  priority: number; // 0..100
  tags: string[];
  photoId: string | null;
  address: string;
  /** Ultima città calcolata dalle coordinate (vuota = non ancora nota). */
  city: string;
  /** Appunti specifici di questa scheda, uno per tag (chiave = ID del tag). */
  tagNotes: Record<string, string>;
  createdAt: number;
  updatedAt: number;
}

export interface AppData {
  bookmarks: Bookmark[];
  categories: Category[];
  tags: Tag[];
  macros: Macro[];
}

export function migrateBookmark(
  raw: Partial<Bookmark> & {
    id: string;
    photoFile?: string | null;
    locked?: unknown;
  },
): Bookmark {
  // il campo legacy `locked` dei vecchi backup viene ignorato
  const fromFile = raw.photoFile ? raw.photoFile.replace(/\.[a-z0-9]+$/i, "") : null;
  const createdAt = raw.createdAt ?? Date.now();
  return {
    id: raw.id,
    name: raw.name ?? "",
    lat: Number(raw.lat ?? 0),
    lng: Number(raw.lng ?? 0),
    categoryId: raw.categoryId ?? null,
    notes: raw.notes ?? "",
    priority: typeof raw.priority === "number" ? raw.priority : 50,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    photoId: raw.photoId ?? fromFile,
    address: raw.address ?? "",
    city: typeof raw.city === "string" ? raw.city : "",
    tagNotes: migrateTagNotes(raw.tagNotes),
    createdAt,
    updatedAt: raw.updatedAt ?? createdAt,
  };
}

/** Tiene solo le coppie ID → testo non vuoto; qualunque altro valore viene scartato. */
export function migrateTagNotes(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [id, note] of Object.entries(raw as Record<string, unknown>))
    if (typeof note === "string" && note.trim()) out[id] = note;
  return out;
}

export const DEFAULT_COLOR = "#9ca3af";
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Accetta solo colori HEX (#rgb o #rrggbb); tutto il resto diventa il grigio predefinito. */
export function safeColor(value: unknown): string {
  return typeof value === "string" && HEX_COLOR.test(value.trim())
    ? value.trim().toLowerCase()
    : DEFAULT_COLOR;
}

export function migrateCategory(raw: Partial<Category> & { id: string }): Category {
  return {
    id: raw.id,
    name: raw.name ?? "",
    color: safeColor(raw.color),
    emoji: typeof raw.emoji === "string" ? raw.emoji : "",
    macroId: raw.macroId ?? null,
  };
}

/**
 * Tag dei vecchi backup (solo id + nome): riceve valori predefiniti sicuri.
 * Un livello sconosciuto o senza riferimento torna globale, così il tag resta sempre assegnabile.
 */
export function migrateTag(raw: Partial<Tag> & { id: string }): Tag {
  const scope: TagScope = TAG_SCOPES.includes(raw.scope as TagScope)
    ? (raw.scope as TagScope)
    : "global";
  const scopeId =
    scope !== "global" && typeof raw.scopeId === "string" && raw.scopeId ? raw.scopeId : null;
  return {
    id: raw.id,
    name: raw.name ?? "",
    emoji: typeof raw.emoji === "string" ? raw.emoji : "",
    color: safeColor(raw.color),
    type: TAG_TYPES.includes(raw.type as TagType) ? (raw.type as TagType) : "simple",
    scope: scopeId ? scope : "global",
    scopeId,
  };
}

export function migrateMacro(raw: Partial<Macro> & { id: string }): Macro {
  return {
    id: raw.id,
    name: raw.name ?? "",
    emoji: typeof raw.emoji === "string" ? raw.emoji : "",
  };
}

/** Nuovi ID: UUID v4 crittograficamente sicuri. Gli ID legacy esistenti non vengono mai rigenerati. */
export function uid() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Formato degli ID generati dalle versioni precedenti di MapP (base36, senza trattini). */
const LEGACY_ID_RE = /^[0-9a-z]{10,24}$/;

export function isRecognizedId(id: string): boolean {
  return UUID_RE.test(id) || LEGACY_ID_RE.test(id);
}
