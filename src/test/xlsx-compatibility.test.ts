import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseXlsxBackup, splitTags } from "@/lib/bookmarks/xlsx-import";
import { exportXlsxBytes } from "@/lib/bookmarks/xlsx-export";
import { EMPTY_DATA, planMerge } from "@/lib/bookmarks/merge";
import { notesHtmlToText } from "@/lib/bookmarks/xlsx-common";
import { migrateTag } from "@/lib/bookmarks/types";

// Campioni sintetici dei layout riconosciuti, non file originali di vecchie release.
async function fileOf(workbook: ExcelJS.Workbook) {
  return new Blob([(await workbook.xlsx.writeBuffer()) as BlobPart]);
}

function legacyWorkbook() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Segnalibri");
  sheet.addRow([
    "#ID",
    "Nome",
    "Latitudine",
    "Longitudine",
    "TagList",
    "Note",
    "Priorita",
    "Categoria",
    "Plus Code",
    "Data Creazione",
    "Data Modifica",
    "Foto",
    "Blocco",
  ]);
  sheet.addRow([
    "aaaaaaaaaa01",
    "Porto, vecchio",
    "45,4642",
    "9,1905",
    "arte, cultura",
    "Prima riga\nSeconda riga",
    72,
    "Musei",
    "",
    "28.10.2026 17:21",
    "29.10.2026 18:22",
    "",
    true,
  ]);
  const legend = workbook.addWorksheet("Legenda");
  legend.addRow(["Macro", "Emoji Macro", "Categoria", "Emoji Categoria", "Colore"]);
  legend.addRow(["Cultura", "🏛️", "Musei", "🎨", "#ab12cd"]);
  return workbook;
}

describe("Tag XLSX: delimitatori e nomi storici", () => {
  it("conserva un singolo tag con virgola nella colonna TagList senza dizionario", async () => {
    const incoming = await parseXlsxBackup(await fileOf(legacyWorkbook()));
    expect(incoming.tags.map((tag) => tag.name)).toEqual(["arte, cultura"]);
    expect(incoming.bookmarks[0]?.tags).toEqual([incoming.tags[0]?.id]);
  });

  it("conserva virgole e punti e virgola in ogni riga storica", () => {
    expect(splitTags("arte, cultura\nbar; caffè", [], true)).toEqual([
      "arte, cultura",
      "bar; caffè",
    ]);
  });

  it("riconosce il nome completo noto nel formato corrente", () => {
    expect(splitTags("vista, ARTE, CULTURA; provato", ["arte, cultura"])).toEqual([
      "vista",
      "ARTE, CULTURA",
      "provato",
    ]);
  });

  it("preferisce il nome noto più lungo con separatori", () => {
    expect(
      splitTags("arte, cultura, storia, vista", ["arte, cultura", "arte, cultura, storia"]),
    ).toEqual(["arte, cultura, storia", "vista"]);
  });

  it("non scambia un prefisso per un tag completo", () => {
    expect(splitTags("arte, culturale", ["arte, cultura"])).toEqual(["arte", "culturale"]);
  });

  it("mantiene i separatori correnti senza dizionario", () => {
    expect(splitTags("vista, provato; aperto")).toEqual(["vista", "provato", "aperto"]);
  });
});

describe("Compatibilità dei layout XLSX", () => {
  it("legge intestazioni storiche, date, note, coordinate e tassonomia", async () => {
    const incoming = await parseXlsxBackup(await fileOf(legacyWorkbook()));
    expect(incoming.bookmarks[0]).toMatchObject({
      id: "aaaaaaaaaa01",
      name: "Porto, vecchio",
      lat: 45.4642,
      lng: 9.1905,
      priority: 72,
      notes: "Prima riga<br>Seconda riga",
      createdAt: new Date(2026, 9, 28, 17, 21).getTime(),
      updatedAt: new Date(2026, 9, 29, 18, 22).getTime(),
      categoryId: incoming.categories[0]?.id,
    });
    expect(incoming.categories[0]).toMatchObject({
      name: "Musei",
      color: "#ab12cd",
      emoji: "🎨",
      macroId: incoming.macros[0]?.id,
    });
    expect(incoming.macros[0]).toMatchObject({ name: "Cultura", emoji: "🏛️" });
    expect(incoming.summary.errors).toEqual([]);
  });

  it("preserva i campi comuni dal layout storico al formato corrente", async () => {
    const first = await parseXlsxBackup(await fileOf(legacyWorkbook()));
    const plan = planMerge(EMPTY_DATA, first);
    const bytes = await exportXlsxBytes(plan.data, { getPhoto: async () => undefined });
    const second = await parseXlsxBackup(new Blob([bytes as BlobPart]));
    expect(second.bookmarks[0]).toEqual({
      ...first.bookmarks[0],
      categoryId: plan.data.bookmarks[0]?.categoryId,
    });
    expect(second.tags).toEqual(first.tags);
    expect(second.categories).toEqual(plan.data.categories);
    expect(second.macros).toEqual(plan.data.macros);
  });

  it("associa una foto standard alla riga storica corretta", async () => {
    const workbook = legacyWorkbook();
    const sheet = workbook.getWorksheet("Segnalibri");
    if (!sheet) throw new Error("Campione senza Segnalibri");
    const id = workbook.addImage({ base64: btoa("foto-storica"), extension: "jpeg" });
    sheet.addImage(id, { tl: { col: 11, row: 1 }, ext: { width: 100, height: 100 } });
    sheet.addRow(["aaaaaaaaaa02", "Senza foto", 46, 10]);
    const incoming = await parseXlsxBackup(await fileOf(workbook), {
      toJpeg: async (blob) => new Blob([blob], { type: "image/jpeg" }),
    });
    expect(await incoming.bookmarks[0]?.photo?.text()).toBe("foto-storica");
    expect(incoming.bookmarks[1]?.photo).toBeNull();
  });

  it("legge colonne riordinate e celle formula, hyperlink e rich text", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Segnalibri");
    sheet.addRow(["Note", "Longitudine", "Nome", "Latitudine", "Priorità", "Tag"]);
    sheet.addRow([
      { richText: [{ text: "Nota " }, { text: "completa" }] },
      { formula: "9+1", result: 10 },
      { text: "Luogo modificato", hyperlink: "https://example.com" },
      { formula: "45+1", result: 46 },
      25,
      "vista; provato",
    ]);
    const incoming = await parseXlsxBackup(await fileOf(workbook));
    expect(incoming.bookmarks[0]).toMatchObject({
      name: "Luogo modificato",
      lat: 46,
      lng: 10,
      notes: "Nota completa",
      priority: 25,
    });
    expect(incoming.tags.map((tag) => tag.name)).toEqual(["vista", "provato"]);
  });

  it("ignora righe vuote e non inventa coordinate per quelle incomplete", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Segnalibri");
    sheet.addRow(["Nome", "Latitudine", "Longitudine"]);
    sheet.addRow([]);
    sheet.addRow(["Incompleto", 45]);
    sheet.addRow(["Fuori intervallo", 91, 10]);
    sheet.addRow(["Valido", 45, 9]);
    const incoming = await parseXlsxBackup(await fileOf(workbook));
    expect(incoming.bookmarks.map((bookmark) => bookmark.name)).toEqual(["Valido"]);
    expect(incoming.summary.errors).toHaveLength(2);
    expect(incoming.bookmarks[0]).toMatchObject({ priority: 50, categoryId: null, notes: "" });
    expect(incoming.bookmarks[0]?.updatedAt).toBe(incoming.bookmarks[0]?.createdAt);
  });

  it("segnala un XLSX danneggiato", async () => {
    await expect(parseXlsxBackup(new Blob(["non è XLSX"]))).rejects.toThrow(
      "non è un foglio XLSX valido",
    );
  });

  it("segnala le colonne coordinate mancanti", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Segnalibri").addRow(["Nome", "Tag"]);
    await expect(parseXlsxBackup(await fileOf(workbook))).rejects.toThrow("mancano le colonne");
  });

  it("preserva tag con virgola e note nel round-trip corrente", async () => {
    const first = await parseXlsxBackup(await fileOf(legacyWorkbook()));
    first.tags.push(migrateTag({ id: "x-tag-2", name: "vista" }));
    const bookmark = first.bookmarks[0];
    if (!bookmark) throw new Error("Campione senza segnalibro");
    bookmark.tags.push("x-tag-2");
    const data = planMerge(EMPTY_DATA, first).data;
    const bytes = await exportXlsxBytes(data, { getPhoto: async () => undefined });
    const incoming = await parseXlsxBackup(new Blob([bytes as BlobPart]));
    const tagNames = incoming.bookmarks[0]?.tags.map(
      (id) => incoming.tags.find((tag) => tag.id === id)?.name,
    );
    expect(tagNames).toEqual(["arte, cultura", "vista"]);
    expect(notesHtmlToText(incoming.bookmarks[0]?.notes ?? "")).toBe("Prima riga\nSeconda riga");
  });
});
