import "fake-indexeddb/auto";
import { IDBObjectStore } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@/lib/bookmarks/db";
import { migrateBookmark, type AppData } from "@/lib/bookmarks/types";

const original: AppData = {
  bookmarks: [
    migrateBookmark({ id: "original", name: "Roma", lat: 41.9, lng: 12.5, photoId: "old" }),
  ],
  categories: [],
  tags: [],
  macros: [],
};
const replacement: AppData = {
  ...original,
  bookmarks: [
    migrateBookmark({ id: "new", name: "Milano", lat: 45.4, lng: 9.2, photoId: "new-photo" }),
  ],
};

describe("Transazioni locali: dati e foto", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.replaceAll(original, [{ id: "old", blob: new Blob(["original-photo"]) }]);
  });

  it("conferma e rilegge dati e foto dell'import riuscito", async () => {
    await db.applyDiff(original, replacement, [{ id: "new-photo", blob: new Blob(["new-photo"]) }]);
    expect(await db.loadAll()).toEqual(replacement);
    expect(await db.getPhotoIds()).toEqual(["new-photo", "old"]);
  });

  it("annulla anche la foto già accodata se un put di record fallisce sincronicamente", async () => {
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (this.name === "bookmarks") throw new DOMException("Full", "QuotaExceededError");
      return put.call(this, value, key);
    });
    await expect(
      db.applyDiff(original, replacement, [{ id: "new-photo", blob: new Blob(["new"]) }]),
    ).rejects.toMatchObject({ name: "QuotaExceededError" });
    expect(await db.loadAll()).toEqual(original);
    expect(await db.getPhotoIds()).toEqual(["old"]);
  });

  it("un ripristino fallito non cancella dati e foto precedenti", async () => {
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (this.name === "photos") throw new DOMException("Cannot clone", "DataCloneError");
      return put.call(this, value, key);
    });
    await expect(
      db.replaceAll(replacement, [{ id: "new-photo", blob: new Blob(["new"]) }]),
    ).rejects.toMatchObject({ name: "DataCloneError" });
    expect(await db.loadAll()).toEqual(original);
    expect(await db.getPhotoIds()).toEqual(["old"]);
  });

  it("annulla una transazione per errore asincrono di richiesta", async () => {
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      // add invece di put produce ConstraintError asincrono su una chiave esistente.
      return this.name === "bookmarks" ? this.add(value, key) : put.call(this, value, key);
    });
    const invalid = {
      ...original,
      bookmarks: [{ ...original.bookmarks[0], name: "Modificato" }],
    } as AppData;
    await expect(
      db.applyDiff(original, invalid, [{ id: "new-photo", blob: new Blob(["new"]) }]),
    ).rejects.toBeDefined();
    expect(await db.loadAll()).toEqual(original);
    expect(await db.getPhotoIds()).toEqual(["old"]);
  });
});
