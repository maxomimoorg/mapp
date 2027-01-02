import type ExcelJS from "exceljs";
import {
  APP_VERSION,
  BOOKMARK_HEADERS,
  LEGEND_HEADERS,
  PHOTO_PX,
  PHOTO_ROW_PT,
  SHEET_BOOKMARKS,
  SHEET_LEGEND,
  SHEET_SETTINGS,
  SHEET_TAGS,
  TAG_HEADERS,
  TAG_SCOPE_CELLS,
  XLSX_FORMAT_VERSION,
  notesHtmlToText,
} from "./xlsx-common";
import { encodePlusCode } from "./parse-location";
import { browserJpegNormalizer } from "./photo-format";
import type { AppData, Category } from "./types";

export type Progress = (done: number, total: number, label: string) => void;

export interface ExportProgress {
  phase: "preparing" | "photos" | "packaging" | "complete";
  done: number;
  total: number;
}

export interface XlsxExportOptions {
  getPhoto: (id: string) => Promise<Blob | undefined>;
  /** Converte una foto nel JPG standard 500×500 (iniettabile nei test). */
  toJpeg?: (blob: Blob) => Promise<Uint8Array>;
  onProgress?: Progress;
  onExportProgress?: (progress: ExportProgress) => void;
  now?: Date;
}

// Lascia al browser un turno per disegnare l'avanzamento, anche con foto già JPG.
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Foto standard dell'app (500×500, center-crop): quelle già conformi non vengono ricompresse. */
async function standardJpeg(blob: Blob): Promise<Uint8Array> {
  const out = await browserJpegNormalizer(blob);
  if (!out) throw new Error("Conversione JPG non riuscita");
  return new Uint8Array(await out.arrayBuffer());
}

async function loadExcel(): Promise<typeof ExcelJS> {
  const mod = (await import("exceljs")) as unknown as {
    default?: typeof ExcelJS;
  } & typeof ExcelJS;
  return mod.default ?? mod;
}

/** Ordine: macro (in ordine) con le loro categorie consecutive, poi le categorie senza macro. */
export function legendRows(data: AppData) {
  const rows: Array<{ macroId: string | null; cat: Category | null }> = [];
  const known = new Set(data.macros.map((m) => m.id));
  for (const m of data.macros) {
    const cats = data.categories.filter((c) => c.macroId === m.id);
    if (cats.length === 0) rows.push({ macroId: m.id, cat: null });
    for (const c of cats) rows.push({ macroId: m.id, cat: c });
  }
  for (const c of data.categories)
    if (!c.macroId || !known.has(c.macroId)) rows.push({ macroId: null, cat: c });
  return rows;
}

function jpegDataUri(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

/** Cella «Appunti tag»: oggetto JSON nome tag → appunto, nell'ordine dei tag della scheda. */
export function tagNotesCell(
  tagIds: readonly string[],
  notes: Record<string, string> | undefined,
  tagById: ReadonlyMap<string, { name: string }>,
): string {
  const out: Record<string, string> = {};
  for (const id of tagIds) {
    const name = tagById.get(id)?.name;
    const note = notes?.[id]?.trim();
    if (name && note) out[name] = note;
  }
  return Object.keys(out).length ? JSON.stringify(out) : "";
}

const fmtCoord = (n: number) => n.toFixed(6);

export async function buildXlsxWorkbook(
  data: AppData,
  opts: XlsxExportOptions,
): Promise<ExcelJS.Workbook> {
  const photoTotal = data.bookmarks.filter((b) => b.photoId).length;
  opts.onExportProgress?.({ phase: "preparing", done: 0, total: photoTotal });
  if (opts.onExportProgress) await yieldToBrowser();
  const Excel = await loadExcel();
  const wb = new Excel.Workbook();
  wb.creator = "PoliMapP";
  wb.created = opts.now ?? new Date();
  const toJpeg = opts.toJpeg ?? standardJpeg;
  const catById = new Map(data.categories.map((c) => [c.id, c]));
  const macroById = new Map(data.macros.map((m) => [m.id, m]));
  const tagById = new Map(data.tags.map((t) => [t.id, t]));
  const legend = legendRows(data);

  // 1. Segnalibri
  const ws = wb.addWorksheet(SHEET_BOOKMARKS, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = BOOKMARK_HEADERS.map((h, i) => ({
    header: h,
    key: `c${i}`,
    width: [38, 15, 28, 20, 18, 10, 24, 13, 13, 16, 28, 48, 22, 22, 20, 48][i] ?? 14,
  }));
  ws.getRow(1).font = { bold: true };
  ws.autoFilter = { from: "A1", to: "P1" };
  const total = data.bookmarks.length;
  let i = 0;
  let photosDone = 0;
  let lastYield = performance.now();
  if (photoTotal > 0) {
    opts.onExportProgress?.({ phase: "photos", done: 0, total: photoTotal });
  }
  for (const b of data.bookmarks) {
    const cat = b.categoryId ? catById.get(b.categoryId) : undefined;
    const macro = cat?.macroId ? macroById.get(cat.macroId) : undefined;
    const row = ws.addRow([
      b.id,
      null,
      b.name,
      cat?.name ?? "",
      macro?.name ?? "",
      b.priority,
      `${fmtCoord(b.lat)}, ${fmtCoord(b.lng)}`,
      b.lat,
      b.lng,
      encodePlusCode(b.lat, b.lng),
      b.tags
        .map((t) => tagById.get(t)?.name)
        .filter(Boolean)
        .join(", "),
      notesHtmlToText(b.notes),
      new Date(b.updatedAt).toISOString(),
      new Date(b.createdAt).toISOString(),
      b.city ?? "",
      tagNotesCell(b.tags, b.tagNotes, tagById),
    ]);
    row.alignment = { vertical: "middle" };
    row.getCell(12).alignment = { wrapText: true, vertical: "top" };
    row.getCell(16).alignment = { wrapText: true, vertical: "top" };
    row.getCell(8).numFmt = "0.000000";
    row.getCell(9).numFmt = "0.000000";
    if (b.photoId) {
      try {
        const blob = await opts.getPhoto(b.photoId);
        if (blob) {
          const jpg = await toJpeg(blob);
          const imageId = wb.addImage({ base64: jpegDataUri(jpg), extension: "jpeg" });
          // B = indice colonna 1; ExcelJS numera righe e colonne da 0 nelle ancore.
          ws.addImage(imageId, {
            tl: { col: 1, row: row.number - 1 },
            ext: { width: PHOTO_PX, height: PHOTO_PX },
            editAs: "oneCell",
          });
          row.height = PHOTO_ROW_PT;
        }
      } catch {
        /* foto illeggibile: la riga resta senza immagine */
      }
      photosDone++;
      opts.onExportProgress?.({ phase: "photos", done: photosDone, total: photoTotal });
      if (opts.onExportProgress && performance.now() - lastYield >= 32) {
        await yieldToBrowser();
        lastYield = performance.now();
      }
    }
    i++;
    opts.onProgress?.(i, total, "Foto e segnalibri");
  }

  // Elenco a discesa delle categorie (anche per righe aggiunte a mano) e scala colori priorità
  const lastRow = Math.max(ws.rowCount, 1) + 500;
  const catNames = legend.filter((r) => r.cat).length;
  if (catNames > 0) {
    const ref = `'${SHEET_LEGEND}'!$E$2:$E$${legend.length + 1}`;
    for (let r = 2; r <= lastRow; r++) {
      ws.getCell(r, 4).dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: false,
        formulae: [ref],
      };
    }
  }
  ws.addConditionalFormatting({
    ref: `F2:F${lastRow}`,
    rules: [
      {
        type: "colorScale",
        priority: 1,
        cfvo: [
          { type: "num", value: 0 },
          { type: "num", value: 50 },
          { type: "num", value: 100 },
        ],
        color: [{ argb: "FFF8F9FA" }, { argb: "FFFFE08A" }, { argb: "FFF4845F" }],
      },
    ],
  });

  // 2. Categorie e Macro
  const lg = wb.addWorksheet(SHEET_LEGEND, { views: [{ state: "frozen", ySplit: 1 }] });
  lg.columns = LEGEND_HEADERS.map((h, idx) => ({
    header: h,
    key: `l${idx}`,
    width: [38, 24, 12, 38, 26, 12, 15][idx] ?? 14,
  }));
  lg.getRow(1).font = { bold: true };
  for (const { macroId, cat } of legend) {
    const m = macroId ? macroById.get(macroId) : undefined;
    const row = lg.addRow([
      m?.id ?? "",
      m?.name ?? "",
      m?.emoji ?? "",
      cat?.id ?? "",
      cat?.name ?? "",
      cat?.color ?? "",
      cat?.emoji ?? "",
    ]);
    if (cat && /^#[0-9a-f]{6}$/i.test(cat.color)) {
      row.getCell(6).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: `FF${cat.color.slice(1).toUpperCase()}` },
      };
    }
  }

  // 3. Tag
  const tg = wb.addWorksheet(SHEET_TAGS, { views: [{ state: "frozen", ySplit: 1 }] });
  tg.columns = TAG_HEADERS.map((h, idx) => ({
    header: h,
    key: `t${idx}`,
    width: [30, 10, 12, 12, 28, 10][idx] ?? 14,
  }));
  tg.getRow(1).font = { bold: true };
  for (const t of [...data.tags].sort((a, b) => a.name.localeCompare(b.name, "it"))) {
    // Il riferimento è il nome (leggibile e modificabile a mano), come per le categorie.
    const ref =
      t.scope === "macro"
        ? macroById.get(t.scopeId ?? "")?.name
        : t.scope === "category"
          ? catById.get(t.scopeId ?? "")?.name
          : "";
    const scope = ref ? t.scope : "global";
    const row = tg.addRow([
      t.name,
      t.emoji,
      t.color,
      TAG_SCOPE_CELLS[scope],
      ref ?? "",
      t.type,
    ]);
    if (/^#[0-9a-f]{6}$/i.test(t.color)) {
      row.getCell(3).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: `FF${t.color.slice(1).toUpperCase()}` },
      };
    }
  }

  // Metadati del formato (scheda nascosta, non serve modificarla)
  const st = wb.addWorksheet(SHEET_SETTINGS, { state: "hidden" });
  st.columns = [
    { header: "Chiave", key: "k", width: 22 },
    { header: "Valore", key: "v", width: 30 },
  ];
  st.addRow(["Versione formato", XLSX_FORMAT_VERSION]);
  st.addRow(["Data esportazione", (opts.now ?? new Date()).toISOString()]);
  st.addRow(["Versione app", APP_VERSION]);
  return wb;
}

export async function exportXlsx(data: AppData, opts: XlsxExportOptions): Promise<Blob> {
  const bytes = await exportXlsxBytes(data, opts);
  return new Blob([bytes as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/** Pacchetto XLSX con le foto come immagini DrawingML standard ancorate alla cella Foto. */
export async function exportXlsxBytes(data: AppData, opts: XlsxExportOptions): Promise<Uint8Array> {
  const wb = await buildXlsxWorkbook(data, opts);
  const total = data.bookmarks.filter((b) => b.photoId).length;
  opts.onExportProgress?.({ phase: "packaging", done: total, total });
  if (opts.onExportProgress) await yieldToBrowser();
  const bytes = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  opts.onExportProgress?.({ phase: "complete", done: total, total });
  return bytes;
}
