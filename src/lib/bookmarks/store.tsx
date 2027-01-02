import { browserJpegNormalizer } from "./photo-format";
import { toast } from "sonner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as db from "./db";
import {
  uid,
  safeColor,
  migrateTag,
  type AppData,
  type Bookmark,
  type Category,
  type Macro,
  type Tag,
} from "./types";
import { sanitizeCity, sanitizeNotes, sanitizeTagNotes } from "./rich-text";

const EMPTY: AppData = { bookmarks: [], categories: [], tags: [], macros: [] };
const HISTORY_LIMIT = 50;

/** Messaggio unico per ogni scrittura non riuscita (quota piena, database bloccato…). */
export function saveErrorMessage(err: unknown): string {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  if (name === "QuotaExceededError")
    return "Spazio di archiviazione esaurito: modifica non salvata. Libera spazio e riprova.";
  return "Modifica non salvata: il database del dispositivo non ha risposto. Riprova.";
}
function reportSaveError(err: unknown) {
  console.error(err);
  toast.error(saveErrorMessage(err));
}

export function useBookmarkStore() {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [past, setPast] = useState<AppData[]>([]);
  const [future, setFuture] = useState<AppData[]>([]);
  const urlsRef = useRef<Record<string, string>>({});
  const dataRef = useRef<AppData>(EMPTY);
  const pastRef = useRef<AppData[]>([]);
  const futureRef = useRef<AppData[]>([]);
  // Foto appena caricate nell'editor ma non ancora legate a un segnalibro salvato:
  // il "netturbino" (garbage collector) non deve cancellarle.
  const pendingPhotosRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  /**
   * GARBAGE COLLECTOR FOTO
   * Una foto si tiene se è usata dallo stato attuale O dalla cronologia
   * annulla/ripeti (così "Annulla" può riportare una foto cancellata).
   * Tutte le altre vengono eliminate dal database e il loro Object URL
   * viene liberato con URL.revokeObjectURL (altrimenti resta in memoria).
   */
  const collectPhotos = useCallback(async (dbIds?: string[]) => {
    const keep = new Set<string>(pendingPhotosRef.current);
    for (const state of [dataRef.current, ...pastRef.current, ...futureRef.current])
      for (const b of state.bookmarks) if (b.photoId) keep.add(b.photoId);
    const candidates = new Set([...(dbIds ?? []), ...Object.keys(urlsRef.current)]);
    const garbage = [...candidates].filter((id) => !keep.has(id));
    if (garbage.length === 0) return;
    await db.deletePhotos(garbage);
    const nextUrls = { ...urlsRef.current };
    for (const id of garbage) {
      if (nextUrls[id]) URL.revokeObjectURL(nextUrls[id]);
      delete nextUrls[id];
    }
    urlsRef.current = nextUrls;
    if (mountedRef.current) setPhotoUrls(nextUrls);
  }, []);

  const syncPhotos = useCallback(async (bookmarks: Bookmark[]) => {
    const next = { ...urlsRef.current };
    let changed = false;
    for (const b of bookmarks) {
      if (b.photoId && !next[b.photoId]) {
        const blob = await db.getPhoto(b.photoId);
        if (blob && mountedRef.current) {
          next[b.photoId] = URL.createObjectURL(blob);
          changed = true;
        }
      }
    }
    if (changed) {
      urlsRef.current = next;
      if (mountedRef.current) setPhotoUrls(next);
    }
  }, []);

  const setAll = useCallback((next: AppData) => {
    dataRef.current = next;
    if (mountedRef.current) setData(next);
  }, []);

  const resetHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    setPast([]);
    setFuture([]);
  }, []);

  /**
   * Coda delle scritture: un'operazione alla volta, così ogni modifica parte
   * dai dati realmente salvati e due salvataggi ravvicinati non si accavallano.
   */
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(job, job);
    queueRef.current = run.catch(() => undefined);
    return run;
  }, []);

  /**
   * Applica una nuova versione dei dati registrandola nella cronologia.
   * Lo schermo si aggiorna SOLO dopo che IndexedDB ha confermato la scrittura:
   * se il salvataggio fallisce, lo stato visibile resta quello persistito,
   * compare un messaggio d'errore e la promessa viene rifiutata.
   */
  const commit = useCallback(
    (update: (d: AppData) => AppData, photos: Array<{ id: string; blob: Blob }> = []) =>
      enqueue(async () => {
        const prev = dataRef.current;
        const next = update(prev);
        try {
          await db.applyDiff(prev, next, photos);
        } catch (err) {
          reportSaveError(err);
          throw err;
        }
        pastRef.current = [...pastRef.current, prev].slice(-HISTORY_LIMIT);
        futureRef.current = [];
        setPast(pastRef.current);
        setFuture([]);
        setAll(next);
        await syncPhotos(next.bookmarks).catch(() => undefined);
        // Le foto uscite anche dalla cronologia (oltre 50 passi) vengono pulite.
        await collectPhotos().catch(() => undefined);
        return next;
      }),
    [enqueue, setAll, collectPhotos, syncPhotos],
  );

  useEffect(() => {
    let alive = true;
    mountedRef.current = true;
    void enqueue(async () => {
      const loaded = await db.loadAll();
      if (!alive) return;
      setAll(loaded);
      setReady(true);
      await syncPhotos(loaded.bookmarks);
      // VACUUM all'avvio: elimina le foto rimaste senza segnalibro
      // (es. editor chiuso senza salvare in una sessione precedente).
      const ids = await db.getPhotoIds();
      if (alive) await collectPhotos(ids);
    }).catch(reportSaveError);
    return () => {
      alive = false;
      mountedRef.current = false;
      for (const url of Object.values(urlsRef.current)) URL.revokeObjectURL(url);
      urlsRef.current = {};
    };
  }, [enqueue, setAll, collectPhotos, syncPhotos]);

  const undo = useCallback(
    () =>
      enqueue(async () => {
        const prev = pastRef.current[pastRef.current.length - 1];
        if (!prev) return;
        const current = dataRef.current;
        try {
          await db.applyDiff(current, prev);
        } catch (err) {
          reportSaveError(err);
          return; // cronologia invariata: si può riprovare
        }
        pastRef.current = pastRef.current.slice(0, -1);
        futureRef.current = [current, ...futureRef.current].slice(0, HISTORY_LIMIT);
        setPast(pastRef.current);
        setFuture(futureRef.current);
        setAll(prev);
        await syncPhotos(prev.bookmarks).catch(() => undefined);
      }),
    [enqueue, setAll, syncPhotos],
  );

  const redo = useCallback(
    () =>
      enqueue(async () => {
        const next = futureRef.current[0];
        if (!next) return;
        const current = dataRef.current;
        try {
          await db.applyDiff(current, next);
        } catch (err) {
          reportSaveError(err);
          return;
        }
        futureRef.current = futureRef.current.slice(1);
        pastRef.current = [...pastRef.current, current].slice(-HISTORY_LIMIT);
        setPast(pastRef.current);
        setFuture(futureRef.current);
        setAll(next);
        await syncPhotos(next.bookmarks).catch(() => undefined);
      }),
    [enqueue, setAll, syncPhotos],
  );

  const saveBookmark = useCallback(
    async (b: Bookmark) => {
      const next: Bookmark = {
        ...b,
        notes: sanitizeNotes(b.notes),
        city: sanitizeCity(b.city),
        // Gli appunti esistono solo per i tag ancora presenti sulla scheda.
        tagNotes: sanitizeTagNotes(b.tagNotes, b.tags),
        updatedAt: Date.now(),
      };
      await commit((d) => ({
        ...d,
        bookmarks: d.bookmarks.some((x) => x.id === next.id)
          ? d.bookmarks.map((x) => (x.id === next.id ? next : x))
          : [...d.bookmarks, next],
      }));
      // Ora la foto è legata a un segnalibro: non è più "in attesa".
      if (next.photoId) pendingPhotosRef.current.delete(next.photoId);
      return next;
    },
    [commit],
  );

  const removeBookmark = useCallback(
    async (id: string) => {
      await commit((d) => ({ ...d, bookmarks: d.bookmarks.filter((b) => b.id !== id) }));
    },
    [commit],
  );

  const addCategory = useCallback(
    async (name: string, color: string, emoji = "", macroId: string | null = null) => {
      const c: Category = { id: uid(), name, color: safeColor(color), emoji, macroId };
      await commit((d) => ({ ...d, categories: [...d.categories, c] }));
      return c;
    },
    [commit],
  );

  const addMacro = useCallback(
    async (name: string, emoji: string) => {
      const m: Macro = { id: uid(), name, emoji };
      await commit((d) => ({ ...d, macros: [...d.macros, m] }));
      return m;
    },
    [commit],
  );

  const updateMacro = useCallback(
    async (m: Macro) => {
      await commit((d) => ({ ...d, macros: d.macros.map((x) => (x.id === m.id ? m : x)) }));
      return m;
    },
    [commit],
  );

  /** Elimina la macro; le sue categorie restano senza macro e i suoi tag diventano globali. */
  const removeMacro = useCallback(
    async (id: string) => {
      await commit((d) => ({
        ...d,
        macros: d.macros.filter((m) => m.id !== id),
        categories: d.categories.map((c) => (c.macroId === id ? { ...c, macroId: null } : c)),
        tags: d.tags.map((t) =>
          t.scope === "macro" && t.scopeId === id ? { ...t, scope: "global", scopeId: null } : t,
        ),
      }));
    },
    [commit],
  );

  /** Importazione additiva: foto e dati in un'unica transazione (annullabile). */
  const applyImport = useCallback(
    async (next: AppData, photos: Array<{ id: string; blob: Blob }>) => {
      await commit(() => next, photos);
    },
    [commit],
  );

  /** Sostituzione completa: da usare solo dopo conferma esplicita. */
  const replaceEverything = useCallback(
    async (next: AppData, photos: Array<{ id: string; blob: Blob }>) => {
      await enqueue(async () => {
        await db.replaceAll(next, photos);
        pendingPhotosRef.current.clear();
        for (const u of Object.values(urlsRef.current)) URL.revokeObjectURL(u);
        urlsRef.current = {};
        setPhotoUrls({});
        setAll(next);
        resetHistory();
        await syncPhotos(next.bookmarks).catch(() => undefined);
      }).catch((err) => {
        reportSaveError(err);
        throw err;
      });
    },
    [enqueue, setAll, resetHistory, syncPhotos],
  );

  const addTag = useCallback(
    async (name: string, extra: Partial<Omit<Tag, "id" | "name">> = {}) => {
      const t: Tag = migrateTag({ ...extra, id: uid(), name });
      await commit((d) => ({ ...d, tags: [...d.tags, t] }));
      return t;
    },
    [commit],
  );

  const updateCategory = useCallback(
    async (c: Category) => {
      const next = { ...c, color: safeColor(c.color) };
      await commit((d) => ({
        ...d,
        categories: d.categories.map((x) => (x.id === c.id ? next : x)),
      }));
      return next;
    },
    [commit],
  );

  const updateTag = useCallback(
    async (t: Tag) => {
      const next = migrateTag(t);
      await commit((d) => ({ ...d, tags: d.tags.map((x) => (x.id === t.id ? next : x)) }));
      return next;
    },
    [commit],
  );

  const removeCategory = useCallback(
    async (id: string) => {
      await commit((d) => ({
        ...d,
        categories: d.categories.filter((c) => c.id !== id),
        bookmarks: d.bookmarks.map((b) => (b.categoryId === id ? { ...b, categoryId: null } : b)),
        // I tag della categoria eliminata restano assegnabili: diventano globali.
        tags: d.tags.map((t) =>
          t.scope === "category" && t.scopeId === id ? { ...t, scope: "global", scopeId: null } : t,
        ),
      }));
    },
    [commit],
  );

  const removeTag = useCallback(
    async (id: string) => {
      await commit((d) => ({
        ...d,
        tags: d.tags.filter((t) => t.id !== id),
        bookmarks: d.bookmarks.map((b) =>
          b.tags.includes(id) || id in b.tagNotes
            ? {
                ...b,
                tags: b.tags.filter((x) => x !== id),
                tagNotes: Object.fromEntries(Object.entries(b.tagNotes).filter(([k]) => k !== id)),
              }
            : b,
        ),
      }));
    },
    [commit],
  );

  const savePhoto = useCallback(
    async (input: Blob) => {
      // sempre JPG standard (nessun WebP salvato)
      const blob = await browserJpegNormalizer(input);
      if (!blob) throw new Error("Foto illeggibile");
      const id = uid();
      return enqueue(async () => {
        try {
          await db.putPhoto(id, blob);
        } catch (err) {
          reportSaveError(err);
          throw err;
        }
        pendingPhotosRef.current.add(id);
        if (mountedRef.current) {
          const url = URL.createObjectURL(blob);
          urlsRef.current = { ...urlsRef.current, [id]: url };
          setPhotoUrls(urlsRef.current);
        }
        return id;
      });
    },
    [enqueue],
  );

  /** L'editor rilascia una foto sostituita o abbandonata; la cronologia resta protetta. */
  const releasePendingPhoto = useCallback(
    (id: string) => {
      void enqueue(async () => {
        if (!pendingPhotosRef.current.delete(id)) return;
        await collectPhotos([id]);
      }).catch(() => undefined);
    },
    [enqueue, collectPhotos],
  );

  const wipe = useCallback(async () => {
    await enqueue(async () => {
      await db.clearAll();
      for (const u of Object.values(urlsRef.current)) URL.revokeObjectURL(u);
      urlsRef.current = {};
      setPhotoUrls({});
      pendingPhotosRef.current.clear();
      setAll(EMPTY);
      resetHistory();
    }).catch((err) => {
      reportSaveError(err);
      throw err;
    });
  }, [enqueue, setAll, resetHistory]);

  const reload = useCallback(async () => {
    await enqueue(async () => {
      const loaded = await db.loadAll();
      setAll(loaded);
      resetHistory();
      await syncPhotos(loaded.bookmarks).catch(() => undefined);
      await collectPhotos(await db.getPhotoIds());
    }).catch(reportSaveError);
  }, [enqueue, setAll, resetHistory, syncPhotos, collectPhotos]);

  const categoriesById = useMemo(
    () => Object.fromEntries(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );

  return {
    data,
    ready,
    photoUrls,
    categoriesById,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    saveBookmark,
    removeBookmark,
    addCategory,
    addMacro,
    updateMacro,
    removeMacro,
    applyImport,
    replaceEverything,
    addTag,
    updateCategory,
    updateTag,
    removeCategory,
    removeTag,
    savePhoto,
    releasePendingPhoto,
    wipe,
    reload,
  };
}

export type BookmarkStore = ReturnType<typeof useBookmarkStore>;
