import { describe, expect, it, vi } from "vitest";
import { unzipSync } from "fflate";
import { exportXlsxBytes, type ExportProgress } from "@/lib/bookmarks/xlsx-export";
import { migrateBookmark, type AppData } from "@/lib/bookmarks/types";

const data: AppData = {
  macros: [],
  categories: [],
  tags: [],
  bookmarks: [
    migrateBookmark({ id: "one", name: "Uno", lat: 1, lng: 1, photoId: "p1" }),
    migrateBookmark({ id: "two", name: "Due", lat: 2, lng: 2 }),
    migrateBookmark({ id: "three", name: "Tre", lat: 3, lng: 3, photoId: "p3" }),
  ],
};

describe("avanzamento esportazione XLSX", () => {
  it("conta solo le due foto e completa dopo aver prodotto il pacchetto", async () => {
    const updates: ExportProgress[] = [];
    const bytes = await exportXlsxBytes(data, {
      getPhoto: async () => new Blob(["photo"]),
      toJpeg: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      onExportProgress: (progress) => updates.push(progress),
    });
    expect(updates).toEqual([
      { phase: "preparing", done: 0, total: 2 },
      { phase: "photos", done: 0, total: 2 },
      { phase: "photos", done: 1, total: 2 },
      { phase: "photos", done: 2, total: 2 },
      { phase: "packaging", done: 2, total: 2 },
      { phase: "complete", done: 2, total: 2 },
    ]);
    expect(
      Object.keys(unzipSync(bytes)).filter((path) => /^xl\/media\/image\d+\.jpeg$/.test(path)),
    ).toHaveLength(2);
  });

  it("senza foto passa dalla preparazione al pacchetto senza dividere per zero", async () => {
    const updates: ExportProgress[] = [];
    const getPhoto = vi.fn();
    await exportXlsxBytes(
      { ...data, bookmarks: [] },
      {
        getPhoto,
        onExportProgress: (progress) => updates.push(progress),
      },
    );
    expect(getPhoto).not.toHaveBeenCalled();
    expect(updates).toEqual([
      { phase: "preparing", done: 0, total: 0 },
      { phase: "packaging", done: 0, total: 0 },
      { phase: "complete", done: 0, total: 0 },
    ]);
  });

  it("foto mancanti o illeggibili sono elaborate senza bloccare il conteggio", async () => {
    const updates: ExportProgress[] = [];
    await exportXlsxBytes(data, {
      getPhoto: async (id) => {
        if (id === "p1") throw new Error("illeggibile");
        return undefined;
      },
      onExportProgress: (progress) => updates.push(progress),
    });
    expect(updates.filter((p) => p.phase === "photos").map((p) => p.done)).toEqual([0, 1, 2]);
    expect(updates.at(-1)).toEqual({ phase: "complete", done: 2, total: 2 });
  });
});
