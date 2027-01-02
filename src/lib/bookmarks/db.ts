import { openDB, type IDBPDatabase } from "idb";
import {
  migrateBookmark,
  migrateCategory,
  migrateMacro,
  migrateTag,
  type AppData,
  type Bookmark,
  type Category,
  type Macro,
  type Tag,
} from "./types";

const DB_NAME = "mappa-segnalibri";
const VERSION = 2;

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains("bookmarks"))
          d.createObjectStore("bookmarks", { keyPath: "id" });
        if (!d.objectStoreNames.contains("categories"))
          d.createObjectStore("categories", { keyPath: "id" });
        if (!d.objectStoreNames.contains("tags")) d.createObjectStore("tags", { keyPath: "id" });
        if (!d.objectStoreNames.contains("photos")) d.createObjectStore("photos");
        if (!d.objectStoreNames.contains("macros"))
          d.createObjectStore("macros", { keyPath: "id" });
      },
    });
  }
  return dbPromise;
}

export async function loadAll(): Promise<AppData> {
  const d = await db();
  const tx = d.transaction(["bookmarks", "categories", "tags", "macros"], "readonly");
  const [bookmarks, categories, tags, macros] = await Promise.all([
    tx.objectStore("bookmarks").getAll(),
    tx.objectStore("categories").getAll(),
    tx.objectStore("tags").getAll(),
    tx.objectStore("macros").getAll(),
  ]);
  await tx.done;
  return {
    bookmarks: (bookmarks as Array<Partial<Bookmark> & { id: string }>).map(migrateBookmark),
    categories: (categories as Array<Partial<Category> & { id: string }>).map(migrateCategory),
    tags: (tags as Array<Partial<Tag> & { id: string }>).map(migrateTag),
    macros: (macros as Array<Partial<Macro> & { id: string }>).map(migrateMacro),
  };
}

// ---------------------------------------------------------------------------
// SALVATAGGI GRANULARI
// Ogni funzione tocca UN solo record: se la pagina si chiude a metà,
// gli altri dati restano intatti (prima si cancellava e riscriveva tutto).
// ---------------------------------------------------------------------------

export async function putBookmark(b: Bookmark) {
  await (await db()).put("bookmarks", b);
}
export async function deleteBookmark(id: string) {
  await (await db()).delete("bookmarks", id);
}
export async function putCategory(c: Category) {
  await (await db()).put("categories", c);
}
export async function deleteCategory(id: string) {
  await (await db()).delete("categories", id);
}
export async function putTag(t: Tag) {
  await (await db()).put("tags", t);
}
export async function deleteTag(id: string) {
  await (await db()).delete("tags", id);
}
export async function putMacro(m: Macro) {
  await (await db()).put("macros", m);
}
export async function deleteMacro(id: string) {
  await (await db()).delete("macros", id);
}

export async function putPhoto(id: string, blob: Blob) {
  await (await db()).put("photos", blob, id);
}

export async function getPhoto(id: string): Promise<Blob | undefined> {
  return (await db()).get("photos", id) as Promise<Blob | undefined>;
}

export async function getAllPhotos(): Promise<Array<{ id: string; blob: Blob }>> {
  const d = await db();
  const keys = await d.getAllKeys("photos");
  const out: Array<{ id: string; blob: Blob }> = [];
  for (const k of keys) {
    const blob = (await d.get("photos", k)) as Blob | undefined;
    if (blob) out.push({ id: String(k), blob });
  }
  return out;
}

/** Elenco degli ID di tutte le foto salvate (senza caricare i file: è veloce). */
export async function getPhotoIds(): Promise<string[]> {
  return (await (await db()).getAllKeys("photos")).map(String);
}

export async function deletePhoto(id: string) {
  await (await db()).delete("photos", id);
}

/** Elimina più foto in un'unica transazione. */
export async function deletePhotos(ids: string[]) {
  if (ids.length === 0) return;
  const tx = (await db()).transaction("photos", "readwrite");
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

// ---------------------------------------------------------------------------
// TRANSAZIONI ATOMICHE
// Una transazione IndexedDB è "tutto o niente": o tutte le scritture
// riescono, o il browser le annulla tutte. Così il database non resta
// mai a metà di un'operazione.
// ---------------------------------------------------------------------------

type StoreName = "bookmarks" | "categories" | "tags" | "macros";
const DATA_STORES: StoreName[] = ["bookmarks", "categories", "tags", "macros"];

/**
 * Confronta la versione vecchia e quella nuova dei dati e scrive SOLO
 * i record cambiati (aggiunti, modificati o eliminati), tutto in una
 * singola transazione. Funziona per ogni operazione, anche annulla/ripeti.
 * Se una scrittura fallisce, il browser annulla l'intera transazione e la
 * promessa viene rifiutata.
 */
export async function applyDiff(
  prev: AppData,
  next: AppData,
  photos: Array<{ id: string; blob: Blob }> = [],
) {
  const names = photos.length ? ([...DATA_STORES, "photos"] as const) : DATA_STORES;
  const tx = (await db()).transaction(names, "readwrite");
  const ops: Promise<unknown>[] = [];
  try {
    // Foto e record nella STESSA transazione: un import non resta mai a metà.
    for (const p of photos) ops.push(tx.objectStore("photos").put(p.blob, p.id));
    for (const name of DATA_STORES) {
      const store = tx.objectStore(name);
      const before = new Map(prev[name].map((r) => [r.id, r]));
      const afterIds = new Set<string>();
      for (const r of next[name]) {
        afterIds.add(r.id);
        // Stesso oggetto in memoria = record non toccato: nessuna scrittura.
        if (before.get(r.id) !== r) ops.push(store.put(r));
      }
      for (const id of before.keys()) if (!afterIds.has(id)) ops.push(store.delete(id));
    }
    await Promise.all([...ops, tx.done]);
  } catch (error) {
    // Un put può fallire sincronicamente (es. DataCloneError) senza abort automatico.
    // Annulliamo anche le richieste già accodate, evitando import parziali.
    try {
      tx.abort();
    } catch {
      /* transazione già terminata */
    }
    await Promise.allSettled([...ops, tx.done]);
    throw error;
  }
}

export async function clearAll() {
  const names = [...DATA_STORES, "photos"] as const;
  const tx = (await db()).transaction(names, "readwrite");
  await Promise.all([...names.map((n) => tx.objectStore(n).clear()), tx.done]);
}

/** Sostituzione completa (es. ripristino backup), atomica. */
export async function replaceAll(data: AppData, photos: Array<{ id: string; blob: Blob }>) {
  const names = [...DATA_STORES, "photos"] as const;
  const tx = (await db()).transaction(names, "readwrite");
  const ops: Promise<unknown>[] = [];
  try {
    for (const n of names) ops.push(tx.objectStore(n).clear());
    for (const n of DATA_STORES) for (const r of data[n]) ops.push(tx.objectStore(n).put(r));
    for (const p of photos) ops.push(tx.objectStore("photos").put(p.blob, p.id));
    await Promise.all([...ops, tx.done]);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* transazione già terminata */
    }
    await Promise.allSettled([...ops, tx.done]);
    throw error;
  }
}
