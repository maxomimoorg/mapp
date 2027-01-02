import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { exportXlsxBytes } from "@/lib/bookmarks/xlsx-export";
import { parseXlsxBackup } from "@/lib/bookmarks/xlsx-import";
import { migrateBookmark, type AppData } from "@/lib/bookmarks/types";

/** Finto JPG riconoscibile: header JPEG + etichetta. */
const fakeJpg = (label: string) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...strToU8(`--${label}--`), 0xff, 0xd9]);
const labelOf = async (b: Blob | null) => {
  if (!b) return null;
  const s = strFromU8(new Uint8Array(await b.arrayBuffer()));
  return s.match(/--(.+?)--/)?.[1] ?? null;
};
const identity = async (b: Blob) => new Blob([b], { type: "image/jpeg" });

const data: AppData = {
  macros: [],
  categories: [{ id: "c1", name: "Cibo", color: "#ff0000", emoji: "🍕", macroId: null }],
  tags: [],
  bookmarks: [
    migrateBookmark({
      id: "aaaaaaaaaa01",
      name: "Uno",
      lat: 1,
      lng: 1,
      categoryId: "c1",
      photoId: "p1",
    }),
    migrateBookmark({
      id: "aaaaaaaaaa02",
      name: "Due",
      lat: 2,
      lng: 2,
      categoryId: "c1",
      photoId: null,
    }),
    migrateBookmark({
      id: "aaaaaaaaaa03",
      name: "Tre",
      lat: 3,
      lng: 3,
      categoryId: "c1",
      photoId: "p3",
    }),
  ],
};

async function exportSample() {
  return exportXlsxBytes(data, {
    getPhoto: async (id) => new Blob([id]),
    toJpeg: async (blob) => fakeJpg(await blob.text()),
  });
}

describe("XLSX: foto ancorate alle righe", () => {
  it("esporta le foto come immagini standard nel disegno del foglio", async () => {
    const files = unzipSync(await exportSample());
    const names = Object.keys(files);

    const drawingPaths = names.filter((name) => /^xl\/drawings\/drawing\d+\.xml$/.test(name));
    const mediaPaths = names.filter((name) => /^xl\/media\/image\d+\.(jpeg|jpg)$/.test(name));

    expect(drawingPaths.length).toBeGreaterThan(0);
    expect(mediaPaths.length).toBeGreaterThan(0);
    expect(names.some((name) => name.startsWith("xl/richData/"))).toBe(false);

    const drawings = drawingPaths.map((path) => strFromU8(files[path]!)).join("\n");

    expect(drawings).toContain("oneCellAnchor");

    const worksheetXml = names
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
      .map((path) => strFromU8(files[path]!))
      .join("\n");

    expect(worksheetXml).not.toContain("#VALUE!");
  });

  it("reimporta ogni foto associandola al segnalibro corretto", async () => {
    const bytes = await exportSample();
    const imported = await parseXlsxBackup(new Blob([bytes as BlobPart]), { toJpeg: identity });

    const byName = Object.fromEntries(
      imported.bookmarks.map((bookmark) => [bookmark.name, bookmark]),
    );

    expect(await labelOf(byName["Uno"]!.photo)).toBe("p1");
    expect(await labelOf(byName["Tre"]!.photo)).toBe("p3");
    expect(byName["Due"]!.photo).toBeNull();
    expect(imported.summary.errors).toEqual([]);
  });
});

describe("Legenda con nomi duplicati", () => {
  it("non associa alla prima categoria omonima: segnalibro senza categoria e avviso", async () => {
    const dup: AppData = {
      ...data,
      categories: [
        { id: "c1", name: "Cibo", color: "#ff0000", emoji: "🍕", macroId: null },
        { id: "c2", name: "cibo", color: "#00ff00", emoji: "🍔", macroId: null },
        { id: "c3", name: "Arte", color: "#0000ff", emoji: "🎨", macroId: null },
      ],
      bookmarks: [
        migrateBookmark({ id: "aaaaaaaaaa01", name: "Uno", lat: 1, lng: 1, categoryId: "c1" }),
        migrateBookmark({ id: "aaaaaaaaaa02", name: "Due", lat: 2, lng: 2, categoryId: "c3" }),
      ],
    };
    const bytes = await exportXlsxBytes(dup, { getPhoto: async () => undefined });
    const inc = await parseXlsxBackup(new Blob([bytes as BlobPart]), { toJpeg: identity });
    const uno = inc.bookmarks.find((b) => b.name === "Uno")!;
    const due = inc.bookmarks.find((b) => b.name === "Due")!;
    expect(uno.categoryId).toBeNull();
    expect(inc.categories.find((c) => c.id === due.categoryId)?.name).toBe("Arte");
    expect(inc.categories.some((c) => c.name.toLowerCase() === "cibo")).toBe(false);
    expect(inc.summary.warnings.join(" ")).toMatch(/ambigu/);
  });
});

describe("XLSX 2.0: round-trip dopo modifica manuale", () => {
  it("coordinate con virgola italiana, punto e separatori diversi", async () => {
    const { parseCoordinates } = await import("@/lib/bookmarks/xlsx-import");
    expect(parseCoordinates("45,4642; 9,1905")).toEqual({ lat: 45.4642, lng: 9.1905 });
    expect(parseCoordinates("45.464200, 9.190500")).toEqual({ lat: 45.4642, lng: 9.1905 });
    expect(parseCoordinates("45,4642 9,1905")).toEqual({ lat: 45.4642, lng: 9.1905 });
    expect(parseCoordinates("45.46,9.19")).toEqual({ lat: 45.46, lng: 9.19 });
  });

  it("tag separati da virgola, ripuliti dagli spazi", async () => {
    const { splitTags } = await import("@/lib/bookmarks/xlsx-import");
    expect(splitTags("ristorante, vista ,provato")).toEqual(["ristorante", "vista", "provato"]);
  });

  it("riga nuova senza ID: nuovo UUID v4 e nessuna foto", async () => {
    const { planMerge } = await import("@/lib/bookmarks/merge");
    const bytes = await exportSample();
    const inc = await parseXlsxBackup(new Blob([bytes as BlobPart]), { toJpeg: identity });
    inc.bookmarks.push({
      ...inc.bookmarks[1]!,
      id: "",
      name: "Nuovo",
      label: "Riga 9",
      photo: null,
    });
    const plan = planMerge({ ...data, bookmarks: [] }, inc);
    const nuovo = plan.data.bookmarks.find((b) => b.name === "Nuovo")!;
    expect(nuovo.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(nuovo.photoId).toBeNull();
  });

  it("ID esistente senza foto nel file: la foto salvata resta intatta", async () => {
    const { planMerge, resolveConflicts } = await import("@/lib/bookmarks/merge");
    const bytes = await exportXlsxBytes(data, { getPhoto: async () => undefined });
    const inc = await parseXlsxBackup(new Blob([bytes as BlobPart]), { toJpeg: identity });
    const plan = resolveConflicts(planMerge(data, inc), "overwrite");
    expect(plan.data.bookmarks.find((b) => b.id === "aaaaaaaaaa01")!.photoId).toBe("p1");
  });

  it("esporta le tre schede e reimporta macro, colore HEX e tag non usati", async () => {
    const full: AppData = {
      macros: [{ id: "m1", name: "Svago", emoji: "🎉" }],
      categories: [{ id: "c1", name: "Cibo", color: "#ff0000", emoji: "🍕", macroId: "m1" }],
      tags: [
        migrateTag({ id: "t1", name: "vista" }),
        migrateTag({ id: "t2", name: "orfano" }),
      ],
      bookmarks: [
        migrateBookmark({
          id: "aaaaaaaaaa01",
          name: "Uno",
          lat: 1,
          lng: 1,
          categoryId: "c1",
          tags: ["t1"],
        }),
      ],
    };
    const bytes = await exportXlsxBytes(full, { getPhoto: async () => undefined });
    const inc = await parseXlsxBackup(new Blob([bytes as BlobPart]), { toJpeg: identity });
    expect(inc.macros.map((m) => m.name)).toEqual(["Svago"]);
    expect(inc.categories[0]).toMatchObject({
      name: "Cibo",
      color: "#ff0000",
      macroId: inc.macros[0]!.id,
    });
    expect(inc.tags.map((t) => t.name).sort()).toEqual(["orfano", "vista"]);
    expect(inc.bookmarks[0]!.lat).toBe(1);
  });
});
