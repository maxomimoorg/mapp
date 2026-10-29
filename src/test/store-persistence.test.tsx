import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBookmarkStore } from "@/lib/bookmarks/store";
import { migrateBookmark, type AppData } from "@/lib/bookmarks/types";

const storage = vi.hoisted(() => ({
  loadAll: vi.fn(),
  applyDiff: vi.fn(),
  replaceAll: vi.fn(),
  clearAll: vi.fn(),
  getPhotoIds: vi.fn(),
  getPhoto: vi.fn(),
  deletePhotos: vi.fn(),
  putPhoto: vi.fn(),
}));
const notification = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("@/lib/bookmarks/db", () => storage);
vi.mock("sonner", () => ({ toast: notification }));
vi.mock("@/lib/bookmarks/photo-format", () => ({
  browserJpegNormalizer: async (blob: Blob) => blob,
}));
const bookmark = migrateBookmark({
  id: "test",
  name: "Roma",
  lat: 41.9,
  lng: 12.5,
  photoId: "old",
});
const base: AppData = { bookmarks: [bookmark], categories: [], tags: [], macros: [] };
let persisted: AppData;
let photos: Map<string, Blob>;

async function openStore() {
  const hook = renderHook(() => useBookmarkStore());
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  return hook;
}

describe("Salvataggi, cronologia e foto", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    persisted = base;
    photos = new Map([["old", new Blob(["old-photo"])]]);
    storage.loadAll.mockImplementation(async () => persisted);
    storage.getPhotoIds.mockImplementation(async () => [...photos.keys()]);
    storage.getPhoto.mockImplementation(async (id: string) => photos.get(id));
    storage.putPhoto.mockImplementation(async (id: string, blob: Blob) => {
      photos.set(id, blob);
    });
    storage.deletePhotos.mockImplementation(async (ids: string[]) => {
      ids.forEach((id) => photos.delete(id));
    });
    storage.applyDiff.mockImplementation(
      async (_before: AppData, next: AppData, imported: Array<{ id: string; blob: Blob }> = []) => {
        persisted = next;
        imported.forEach((photo) => photos.set(photo.id, photo.blob));
      },
    );
    storage.replaceAll.mockImplementation(async (next: AppData) => {
      persisted = next;
      photos.clear();
    });
    storage.clearAll.mockImplementation(async () => {
      persisted = { bookmarks: [], categories: [], tags: [], macros: [] };
      photos.clear();
    });
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: vi.fn(() => `blob:test-${Math.random()}`),
        revokeObjectURL: vi.fn(),
      }),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("aggiorna dati e cronologia solo dopo conferma della scrittura", async () => {
    const hook = await openStore();
    let finish: (() => void) | undefined;
    storage.applyDiff.mockImplementationOnce(
      (_prev, next) =>
        new Promise<void>((resolve) => {
          finish = () => {
            persisted = next;
            resolve();
          };
        }),
    );
    let saved: Promise<unknown> | undefined;
    act(() => {
      saved = hook.result.current.saveBookmark({ ...bookmark, name: "Milano" });
    });
    await waitFor(() => expect(storage.applyDiff).toHaveBeenCalledOnce());
    expect(hook.result.current.data.bookmarks[0]?.name).toBe("Roma");
    expect(hook.result.current.canUndo).toBe(false);
    await act(async () => {
      finish?.();
      await saved;
    });
    expect(hook.result.current.data.bookmarks[0]?.name).toBe("Milano");
    expect(hook.result.current.canUndo).toBe(true);
  });

  it("quota esaurita: stato e cronologia restano intatti anche alla riapertura", async () => {
    const hook = await openStore();
    storage.applyDiff.mockRejectedValueOnce(new DOMException("Full", "QuotaExceededError"));
    await act(async () => {
      await expect(
        hook.result.current.saveBookmark({ ...bookmark, name: "Milano" }),
      ).rejects.toMatchObject({ name: "QuotaExceededError" });
    });
    expect(hook.result.current.data).toEqual(base);
    expect(hook.result.current.canUndo).toBe(false);
    expect(notification.error).toHaveBeenCalledOnce();
    hook.unmount();
    const reopened = await openStore();
    expect(reopened.result.current.data).toEqual(base);
  });

  it("mantiene il salvataggio alla riapertura senza cronologia persistente", async () => {
    const hook = await openStore();
    await act(async () => {
      await hook.result.current.saveBookmark({ ...bookmark, name: "Milano" });
    });
    hook.unmount();
    const reopened = await openStore();
    expect(reopened.result.current.data.bookmarks[0]?.name).toBe("Milano");
    expect(reopened.result.current.canUndo).toBe(false);
  });

  it("serializza due modifiche e riparte dopo un errore", async () => {
    const hook = await openStore();
    storage.applyDiff.mockRejectedValueOnce(new Error("Failed"));
    await act(async () => {
      const first = hook.result.current.addTag("fallito").catch(() => undefined);
      const second = hook.result.current.addTag("uno");
      const third = hook.result.current.addTag("due");
      await Promise.all([first, second, third]);
    });
    expect(persisted.tags.map((tag) => tag.name)).toEqual(["uno", "due"]);
    expect(hook.result.current.data).toEqual(persisted);
  });

  it("Annulla e Ripeti falliti conservano dati e possibilità di riprovare", async () => {
    const hook = await openStore();
    await act(async () => {
      await hook.result.current.saveBookmark({ ...bookmark, name: "Milano" });
    });
    storage.applyDiff.mockRejectedValueOnce(new Error("Failed undo"));
    await act(async () => {
      await hook.result.current.undo();
    });
    expect(hook.result.current.data.bookmarks[0]?.name).toBe("Milano");
    expect(hook.result.current.canUndo).toBe(true);
    expect(hook.result.current.canRedo).toBe(false);
    await act(async () => {
      await hook.result.current.undo();
    });
    storage.applyDiff.mockRejectedValueOnce(new Error("Failed redo"));
    await act(async () => {
      await hook.result.current.redo();
    });
    expect(hook.result.current.data.bookmarks[0]?.name).toBe("Roma");
    expect(hook.result.current.canRedo).toBe(true);
    await act(async () => {
      await hook.result.current.redo();
    });
    expect(hook.result.current.data.bookmarks[0]?.name).toBe("Milano");
  });

  it("import fallito con foto non cambia dati, foto o cronologia", async () => {
    const hook = await openStore();
    storage.applyDiff.mockRejectedValueOnce(new Error("Failed import"));
    await act(async () => {
      await expect(
        hook.result.current.applyImport({ ...base, bookmarks: [] }, [
          { id: "new", blob: new Blob(["new"]) },
        ]),
      ).rejects.toThrow("Failed import");
    });
    expect(hook.result.current.data).toEqual(base);
    expect([...photos.keys()]).toEqual(["old"]);
    expect(hook.result.current.canUndo).toBe(false);
  });

  it("foto aggiunta, sostituita e rimossa resta disponibile in Annulla/Ripeti", async () => {
    const hook = await openStore();
    let id = "";
    await act(async () => {
      id = await hook.result.current.savePhoto(new Blob(["new"]));
    });
    await act(async () => {
      await hook.result.current.saveBookmark({ ...bookmark, photoId: id });
    });
    await act(async () => {
      await hook.result.current.saveBookmark({ ...bookmark, photoId: null });
    });
    expect(photos.has("old")).toBe(true);
    expect(photos.has(id)).toBe(true);
    await act(async () => {
      await hook.result.current.undo();
    });
    expect(hook.result.current.data.bookmarks[0]?.photoId).toBe(id);
    await act(async () => {
      await hook.result.current.undo();
    });
    expect(hook.result.current.data.bookmarks[0]?.photoId).toBe("old");
    await act(async () => {
      await hook.result.current.redo();
    });
    expect(hook.result.current.data.bookmarks[0]?.photoId).toBe(id);
    expect(hook.result.current.photoUrls[id]).toBeDefined();
  });

  it("conserva foto in attesa e pulisce solo quelle abbandonate", async () => {
    const hook = await openStore();
    let id = "";
    await act(async () => {
      id = await hook.result.current.savePhoto(new Blob(["pending"]));
    });
    await act(async () => {
      await hook.result.current.addTag("trigger");
    });
    expect(photos.has(id)).toBe(true);
    await act(async () => {
      hook.result.current.releasePendingPhoto(id);
      await hook.result.current.addTag("flush");
    });
    expect(photos.has(id)).toBe(false);
    expect(photos.has("old")).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("una sostituzione seguita da modifica usa il nuovo stato e non il vecchio", async () => {
    const hook = await openStore();
    const next: AppData = {
      ...base,
      bookmarks: [migrateBookmark({ id: "new", name: "Torino", lat: 45, lng: 7 })],
    };
    await act(async () => {
      await Promise.all([
        hook.result.current.replaceEverything(next, []),
        hook.result.current.addTag("dopo"),
      ]);
    });
    expect(hook.result.current.data.bookmarks[0]?.name).toBe("Torino");
    expect(hook.result.current.data.tags.map((tag) => tag.name)).toEqual(["dopo"]);
    expect(hook.result.current.data).toEqual(persisted);
  });

  it("elimina una foto solo quando esce anche dagli ultimi 50 stati di cronologia", async () => {
    const hook = await openStore();
    await act(async () => {
      await hook.result.current.saveBookmark({ ...bookmark, photoId: null });
      for (let i = 0; i < 49; i++) await hook.result.current.addTag(`tag-${i}`);
    });
    expect(photos.has("old")).toBe(true);
    await act(async () => {
      await hook.result.current.addTag("limite");
    });
    expect(photos.has("old")).toBe(false);
    expect(hook.result.current.photoUrls["old"]).toBeUndefined();
  });

  it("libera gli URL alla chiusura senza eliminare le foto salvate", async () => {
    const hook = await openStore();
    await waitFor(() => expect(hook.result.current.photoUrls["old"]).toBeDefined());
    hook.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(photos.has("old")).toBe(true);
  });

  it("salva solo note sanificate e colori HEX normalizzati", async () => {
    const hook = await openStore();
    await act(async () => {
      await hook.result.current.saveBookmark({
        ...bookmark,
        notes: '<b>Valida</b><img src=x onerror="alert(1)">',
      });
      await hook.result.current.addCategory("Arte", "red");
    });
    expect(persisted.bookmarks[0]?.notes).toBe("<b>Valida</b>");
    expect(persisted.categories[0]?.color).toBe("#9ca3af");
    const category = persisted.categories[0];
    if (!category) throw new Error("Categoria assente");
    await act(async () => {
      await hook.result.current.updateCategory({ ...category, color: "#ABC" });
    });
    expect(persisted.categories[0]?.color).toBe("#abc");
  });
});
