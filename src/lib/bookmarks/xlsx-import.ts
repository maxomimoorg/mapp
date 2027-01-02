import type ExcelJS from "exceljs";
import { emptySummary, normName, type IncomingBackup, type IncomingBookmark } from "./merge";
import { browserJpegNormalizer, type JpegNormalizer } from "./photo-format";
import {
  DEFAULT_COLOR,
  migrateTag,
  safeColor,
  type Category,
  type Macro,
  type Tag,
  type TagScope,
} from "./types";
import { sanitizeCity, sanitizeNotes, sanitizePlainText } from "./rich-text";
import { IMPORT_LIMITS, assertImportSize, assertUniqueTaxonomyIds } from "./import-validation";
import {
  SHEET_BOOKMARKS,
  SHEET_LEGEND,
  SHEET_LEGEND_LEGACY,
  SHEET_TAGS,
  notesTextToHtml,
} from "./xlsx-common";
import type { Progress } from "./xlsx-export";
import { decodePlusCode } from "./parse-location";

type Cell = ExcelJS.CellValue | undefined;

/** Valore testuale di una cella, qualunque sia il suo tipo (rich text, link, formula…). */
export function cellText(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as unknown as Record<string, unknown>;
    if (Array.isArray(o["richText"]))
      return (o["richText"] as Array<{ text: string }>).map((t) => t.text).join("");
    if ("result" in o) return cellText(o["result"] as Cell);
    if ("text" in o) return cellText(o["text"] as Cell);
    if ("error" in o) return "";
  }
  return "";
}

function cellPrimitive(v: Cell): unknown {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as unknown as Record<string, unknown>;
    if ("result" in o) return cellPrimitive(o["result"] as Cell);
    return cellText(v);
  }
  return v;
}

export function parseNumber(v: Cell): number | null {
  const p = cellPrimitive(v);
  if (typeof p === "number") return Number.isFinite(p) ? p : null;
  if (typeof p === "string") {
    const s = p.trim().replace(/\s/g, "");
    if (!s) return null;
    const norm = /^-?\d+,\d+$/.test(s) ? s.replace(",", ".") : s;
    const n = Number(norm);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function parseBool(v: Cell): boolean | null {
  const p = cellPrimitive(v);
  if (typeof p === "boolean") return p;
  if (typeof p === "number") return p === 1 ? true : p === 0 ? false : null;
  if (typeof p === "string") {
    const s = p.trim().toUpperCase();
    if (["TRUE", "VERO", "1", "SI", "SÌ"].includes(s)) return true;
    if (["FALSE", "FALSO", "0", "NO"].includes(s)) return false;
  }
  return null;
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

/** Date ISO 8601, seriali Excel e italiane gg.mm.aaaa (anche gg/mm/aaaa, con ora facoltativa). */
export function parseDate(v: Cell): number | null {
  const p = cellPrimitive(v);
  if (p instanceof Date) return Number.isNaN(p.getTime()) ? null : p.getTime();
  if (typeof p === "number") {
    if (p > 1 && p < 2958466) return Math.round(EXCEL_EPOCH + p * 86400000);
    return null;
  }
  if (typeof p !== "string") return null;
  const s = p.trim();
  if (!s) return null;
  const it = s.match(
    /^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ ,T]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?$/,
  );
  if (it) {
    const [, d, m, y, hh = "0", mm = "0", ss = "0"] = it;
    const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    if (dt.getMonth() !== Number(m) - 1 || dt.getDate() !== Number(d)) return null;
    return dt.getTime();
  }
  if (/^\d+(\.\d+)?$/.test(s)) return parseDate(Number(s));
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/**
 * Regola unica per i tag di una cella:
 * - colonna TagList storica: un tag per riga, anche se contiene virgole;
 * - più righe: ogni riga è UN tag, anche se contiene virgole;
 * - una sola riga (formato 2.0): separatori «,» o «;», ma un nome noto
 *   (scheda «Tag» del file) che contiene virgole viene riconosciuto intero.
 */
export function splitTags(
  s: string,
  known: readonly string[] = [],
  lineSeparated = false,
): string[] {
  const lines = s
    .split(/\r\n|\r|\n/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (lineSeparated || lines.length > 1) return lines;
  const line = lines[0] ?? "";
  const names = known
    .map((k) => k.trim())
    .filter((k) => /[,;]/.test(k))
    .sort((x, y) => y.length - x.length);
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && /[\s,;]/.test(line.charAt(i))) i++;
    if (i >= line.length) break;
    const rest = line.slice(i);
    const hit = names.find((n) => {
      if (rest.slice(0, n.length).toLocaleLowerCase("it") !== n.toLocaleLowerCase("it"))
        return false;
      const after = rest.slice(n.length).trimStart();
      return after === "" || after[0] === "," || after[0] === ";";
    });
    if (hit) {
      out.push(rest.slice(0, hit.length).trim());
      i += hit.length;
      continue;
    }
    const m = /[,;]/.exec(rest);
    const end = m ? m.index : rest.length;
    const t = rest.slice(0, end).trim();
    if (t) out.push(t);
    i += end;
  }
  return out;
}

const HEADER_KEYS: Record<string, string> = {
  "#id": "id",
  id: "id",
  nome: "name",
  foto: "photo",
  note: "notes",
  priorità: "priority",
  priorita: "priority",
  categoria: "category",
  taglist: "tags",
  tag: "tags",
  latitudine: "lat",
  longitudine: "lng",
  "plus code": "plusCode",
  "indirizzo plus-code": "plusCode",
  "indirizzo plus code": "plusCode",
  coordinate: "coords",
  macro: "macro",
  pluscode: "plusCode",
  // la vecchia colonna "Blocco" non è mappata: viene ignorata in silenzio
  "data creazione": "createdAt",
  "data modifica": "updatedAt",
  città: "city",
  citta: "city",
  "appunti tag": "tagNotes",
};

const TAG_SCOPE_BY_CELL: Record<string, TagScope> = {
  globale: "global",
  global: "global",
  macro: "macro",
  categoria: "category",
  category: "category",
};

/**
 * Cella «Appunti tag»: oggetto JSON nome tag → appunto.
 * null = contenuto non leggibile (la riga viene segnalata, gli altri dati restano).
 */
export function parseTagNotesCell(text: string): Record<string, string> | null {
  const s = text.trim();
  if (!s) return {};
  try {
    const parsed: unknown = JSON.parse(s);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, string> = {};
    for (const [name, note] of Object.entries(parsed as Record<string, unknown>)) {
      const clean = typeof note === "string" ? sanitizePlainText(note) : "";
      if (name.trim() && clean) out[name.trim()] = clean;
    }
    return out;
  } catch {
    return null;
  }
}

/** Numero con virgola italiana o punto inglese. */
function num(s: string): number | null {
  const t = s.trim().replace(/\s/g, "");
  if (!/^[-+]?\d+([.,]\d+)?$/.test(t)) return null;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Colonna «Coordinate»: "45.4642, 9.1905", "45,4642; 9,1905", "45,4642 9,1905", "45.46,9.19". */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const s = text.trim();
  if (!s) return null;
  const tries = [/\s*;\s*/, /,\s+/, /\s+/, /,/];
  for (const sep of tries) {
    const parts = s.split(sep).filter(Boolean);
    if (parts.length !== 2) continue;
    const [latText, lngText] = parts;
    if (latText === undefined || lngText === undefined) continue;
    const lat = num(latText);
    const lng = num(lngText);
    if (lat !== null && lng !== null) return { lat, lng };
  }
  return null;
}

function findSheet(wb: ExcelJS.Workbook, name: string) {
  return wb.worksheets.find((w) => normName(w.name) === normName(name));
}

export interface XlsxParseOptions {
  onProgress?: Progress;
  /** Conversione in JPG standard (iniettabile nei test). */
  toJpeg?: JpegNormalizer;
}

/** Legge un file XLSX di PoliMapP (anche modificato in Google Sheets) senza toccare i dati salvati. */
export async function parseXlsxBackup(
  file: Blob,
  opts: XlsxParseOptions = {},
): Promise<IncomingBackup> {
  assertImportSize(file.size, IMPORT_LIMITS.fileBytes, "Il file XLSX");
  const mod = (await import("exceljs")) as unknown as {
    default?: typeof ExcelJS;
  } & typeof ExcelJS;
  const Excel = mod.default ?? mod;
  const raw = new Uint8Array(await file.arrayBuffer());
  const wb = new Excel.Workbook();
  try {
    await wb.xlsx.load(
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
    );
  } catch {
    throw new Error("Il file non è un foglio XLSX valido.");
  }
  const summary = emptySummary();
  let imageBytes = 0;
  let imageCount = 0;
  for (const sheet of wb.worksheets) {
    for (const image of sheet.getImages()) {
      imageCount++;
      if (imageCount > IMPORT_LIMITS.images)
        throw new Error("Il file contiene troppe immagini (massimo 1000).");
      const media = wb.getImage(Number(image.imageId)) as unknown as {
        buffer?: ArrayBuffer | Uint8Array;
      };
      const size = media?.buffer?.byteLength ?? 0;
      assertImportSize(size, IMPORT_LIMITS.imageBytes, "Una foto");
      imageBytes += size;
      assertImportSize(imageBytes, IMPORT_LIMITS.totalImageBytes, "Le foto del file");
    }
  }
  const ws = findSheet(wb, SHEET_BOOKMARKS) ?? wb.worksheets[0];
  if (!ws) throw new Error("Il file non contiene la scheda «Segnalibri».");

  // Intestazioni (tolleranti a colonne riordinate)
  const col: Record<string, number> = {};
  let lineSeparatedTags = false;
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, n) => {
    const header = normName(cellText(cell.value));
    const key = HEADER_KEYS[header];
    if (key && !col[key]) {
      col[key] = n;
      if (key === "tags") lineSeparatedTags = header === "taglist";
    }
  });
  if (!col["coords"] && (!col["lat"] || !col["lng"])) {
    throw new Error(
      "Scheda «Segnalibri» non riconosciuta: mancano le colonne Coordinate o Latitudine e Longitudine.",
    );
  }

  // Legenda → macro e categorie del file
  const macros: Macro[] = [];
  const categories: Category[] = [];
  const catByName = new Map<string, Category>();
  /** Nomi presenti più volte in Legenda: non risolvibili, mai associati alla prima occorrenza. */
  const ambiguousCats = new Set<string>();
  const macroByName = new Map<string, Macro>();
  const lg = findSheet(wb, SHEET_LEGEND) ?? findSheet(wb, SHEET_LEGEND_LEGACY);
  if (lg) {
    const lcol: Record<string, number> = {};
    lg.getRow(1).eachCell({ includeEmpty: false }, (cell, n) => {
      const h = normName(cellText(cell.value));
      const k: string | null =
        h === "macro" || h === "nome macro"
          ? "macro"
          : h === "emoji macro"
            ? "macroEmoji"
            : h === "id macro"
              ? "macroId"
              : h === "categoria" || h === "nome categoria"
                ? "cat"
                : h === "id categoria"
                  ? "catId"
                  : h === "emoji categoria"
                    ? "catEmoji"
                    : h.startsWith("colore")
                      ? "color"
                      : null;
      if (k && !lcol[k]) lcol[k] = n;
    });
    if (lcol["cat"] || lcol["macro"]) {
      type LRow = {
        macro: string;
        macroEmoji: string;
        macroId: string;
        catId: string;
        cat: string;
        catEmoji: string;
        color: string;
      };
      const lrows: LRow[] = [];
      for (let r = 2; r <= lg.rowCount; r++) {
        const row = lg.getRow(r);
        // le celle unite restituiscono il valore della cella principale
        const get = (k: string) => (lcol[k] ? cellText(row.getCell(lcol[k]).value).trim() : "");
        const cat = get("cat");
        const macro = get("macro");
        if (!cat && !macro) continue;
        lrows.push({
          macro,
          macroEmoji: get("macroEmoji"),
          macroId: get("macroId"),
          catId: get("catId"),
          cat,
          catEmoji: get("catEmoji"),
          color: get("color"),
        });
      }
      // Celle separate (es. Google Sheets): il valore resta solo nella prima riga del gruppo.
      // Una riga vuota eredita la macro precedente solo se più avanti compare un'altra macro;
      // le righe vuote finali sono categorie senza macro (come in esportazione).
      const lastMacroIdx = lrows.reduce((acc, r, i) => (r.macro ? i : acc), -1);
      const nameCount = new Map<string, number>();
      for (const r of lrows.filter((x) => x.cat))
        nameCount.set(normName(r.cat), (nameCount.get(normName(r.cat)) ?? 0) + 1);
      for (const [k, n] of nameCount) if (n > 1) ambiguousCats.add(k);
      const warned = new Set<string>();
      let carry: { name: string; emoji: string; id: string } | null = null;
      lrows.forEach((r, i) => {
        if (r.macro) carry = { name: r.macro, emoji: r.macroEmoji, id: r.macroId };
        else if (i > lastMacroIdx) carry = null;
        let macroId: string | null = null;
        if (carry) {
          const key = normName(carry.name);
          let m = macroByName.get(key);
          if (!m) {
            m = {
              id: carry.id || `x-macro-${macros.length + 1}`,
              name: carry.name,
              emoji: carry.emoji,
            };
            macros.push(m);
            macroByName.set(key, m);
          } else if (!m.emoji && carry.emoji) m.emoji = carry.emoji;
          macroId = m.id;
        }
        if (!r.cat) return; // riga con sola macro
        const key = normName(r.cat);
        if (ambiguousCats.has(key)) {
          if (!warned.has(key)) {
            warned.add(key);
            summary.warnings.push(
              `Legenda: categoria «${r.cat}» presente più volte, nome ambiguo: i segnalibri con questa categoria sono importati senza categoria.`,
            );
          }
          return;
        }
        const color = safeColor(r.color);
        if (r.color && color !== r.color.toLowerCase())
          summary.warnings.push(
            `Categoria «${r.cat}»: colore non valido, usato il grigio predefinito.`,
          );
        const c: Category = {
          id: r.catId || `x-cat-${categories.length + 1}`,
          name: r.cat,
          color,
          emoji: r.catEmoji,
          macroId,
        };
        categories.push(c);
        catByName.set(key, c);
      });
    }
  }

  // Foto: immagini DrawingML standard ancorate alla cella della colonna Foto.
  const imgByRow = new Map<number, Uint8Array>();
  const photoColNum = col["photo"];
  if (photoColNum) {
    for (const img of ws.getImages()) {
      const tl = img.range?.tl as unknown as {
        nativeRow?: number;
        nativeCol?: number;
        row?: number;
        col?: number;
      };
      const r0 = tl?.nativeRow ?? Math.floor(tl?.row ?? -1);
      const c0 = tl?.nativeCol ?? Math.floor(tl?.col ?? -1);
      if (r0 < 0 || c0 !== photoColNum - 1 || imgByRow.has(r0 + 1)) continue;
      const media = wb.getImage(Number(img.imageId)) as unknown as {
        buffer?: ArrayBuffer | Uint8Array;
      };
      if (media?.buffer) imgByRow.set(r0 + 1, new Uint8Array(media.buffer));
    }
  }
  const toJpeg = opts.toJpeg ?? browserJpegNormalizer;

  const tags: Tag[] = [];
  const tagByName = new Map<string, Tag>();
  const addTag = (tn: string) => {
    const key = normName(tn);
    let t = tagByName.get(key);
    if (!t) {
      // Tag dei file precedenti (solo nome): valori predefiniti sicuri.
      t = migrateTag({ id: `x-tag-${tags.length + 1}`, name: tn });
      tags.push(t);
      tagByName.set(key, t);
    }
    return t;
  };
  // Scheda «Tag»: anche i tag non usati da nessun segnalibro vengono importati
  const tg = findSheet(wb, SHEET_TAGS);
  if (tg) {
    // Colonne facoltative del formato 2.1; il nome resta sempre nella prima colonna.
    const tcol: Record<string, number> = {};
    tg.getRow(1).eachCell({ includeEmpty: false }, (cell, n) => {
      const h = normName(cellText(cell.value));
      const k =
        h === "emoji"
          ? "emoji"
          : h.startsWith("colore")
            ? "color"
            : h === "livello"
              ? "scope"
              : h === "riferimento"
                ? "ref"
                : h === "tipo"
                  ? "type"
                  : null;
      if (k && n > 1 && !tcol[k]) tcol[k] = n;
    });
    for (let r = 2; r <= tg.rowCount; r++) {
      const row = tg.getRow(r);
      const tn = cellText(row.getCell(1).value).trim();
      if (!tn) continue;
      const known = tagByName.has(normName(tn));
      const t = addTag(tn);
      if (known) continue; // nome ripetuto: vale la prima riga
      const get = (k: string) => (tcol[k] ? cellText(row.getCell(tcol[k]).value).trim() : "");
      t.emoji = get("emoji");
      const colorRaw = get("color");
      t.color = colorRaw ? safeColor(colorRaw) : DEFAULT_COLOR;
      if (colorRaw && t.color !== colorRaw.toLowerCase())
        summary.warnings.push(`Tag «${tn}»: colore non valido, usato il grigio predefinito.`);
      const typeRaw = get("type").toLowerCase();
      if (typeRaw && typeRaw !== "simple" && typeRaw !== "semplice")
        summary.warnings.push(`Tag «${tn}»: tipo «${typeRaw}» non riconosciuto, usato «simple».`);
      const scopeRaw = normName(get("scope"));
      const scope = scopeRaw ? TAG_SCOPE_BY_CELL[scopeRaw] : "global";
      if (!scope) {
        summary.warnings.push(
          `Tag «${tn}»: livello «${scopeRaw}» non riconosciuto, usato globale.`,
        );
        continue;
      }
      if (scope === "global") continue;
      const ref = get("ref");
      const key = normName(ref);
      // Riferimento per nome (come esportato) oppure per ID della scheda «Categorie e Macro».
      const target =
        scope === "macro"
          ? (macroByName.get(key) ?? macros.find((m) => m.id === ref))
          : ambiguousCats.has(key)
            ? undefined
            : (catByName.get(key) ?? categories.find((c) => c.id === ref));
      if (!target) {
        summary.warnings.push(
          `Tag «${tn}»: ${scope === "macro" ? "macro" : "categoria"} «${ref}» non trovata, importato come globale.`,
        );
        continue;
      }
      t.scope = scope;
      t.scopeId = target.id;
    }
  }
  const knownTagNames = tags.map((t) => t.name);
  const bookmarks: IncomingBookmark[] = [];
  const total = Math.max(ws.rowCount - 1, 0);
  for (let r = 2; r <= ws.rowCount; r++) {
    opts.onProgress?.(r - 1, total, "Lettura righe e foto");
    const row = ws.getRow(r);
    const v = (k: string): Cell => (col[k] ? row.getCell(col[k]).value : undefined);
    const label = `Riga ${r}`;
    const id = cellText(v("id")).trim();
    const name = cellText(v("name")).trim();
    const latRaw = v("lat");
    const lngRaw = v("lng");
    if (
      !id &&
      !name &&
      cellText(latRaw) === "" &&
      cellText(lngRaw) === "" &&
      cellText(v("plusCode")) === "" &&
      cellText(v("coords")) === "" &&
      !imgByRow.has(r)
    )
      continue;

    // «Coordinate» è la colonna principale; Latitudine/Longitudine fanno da riserva
    const cc = parseCoordinates(cellText(v("coords")));
    let lat = cc?.lat ?? parseNumber(latRaw);
    let lng = cc?.lng ?? parseNumber(lngRaw);
    // coordinate assenti: si usa il Plus Code completo, se presente
    if (lat === null || lng === null) {
      const pc = decodePlusCode(cellText(v("plusCode")).trim().toUpperCase());
      if (pc) {
        lat = pc.lat;
        lng = pc.lng;
      }
    }
    if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      summary.errors.push(
        `${label}${name ? ` («${name}»)` : ""}: coordinate mancanti o non valide, riga non importata.`,
      );
      continue;
    }
    const problems: string[] = [];
    if (!name) problems.push("nome mancante");

    let priority = 50;
    const pr = parseNumber(v("priority"));
    if (cellText(v("priority")).trim() !== "") {
      if (pr === null || pr < 0 || pr > 100) problems.push("priorità non valida (usato 50)");
      else priority = Math.round(pr);
    }
    const now = Date.now();
    let createdAt = parseDate(v("createdAt"));
    if (createdAt === null) {
      if (cellText(v("createdAt")).trim()) problems.push("data creazione non valida");
      createdAt = now;
    }
    let updatedAt = parseDate(v("updatedAt"));
    if (updatedAt === null) {
      if (cellText(v("updatedAt")).trim()) problems.push("data modifica non valida");
      updatedAt = createdAt;
    }

    let categoryId: string | null = null;
    const catName = cellText(v("category")).trim();
    if (catName) {
      const key = normName(catName);
      let c = catByName.get(key);
      if (ambiguousCats.has(key)) {
        problems.push(`categoria «${catName}» ambigua in Legenda, lasciato senza categoria`);
      } else if (!c) {
        // categoria scritta a mano e assente dal foglio categorie: si usa la colonna Macro
        const macroName = cellText(v("macro")).trim();
        let macroId: string | null = null;
        if (macroName) {
          let m = macroByName.get(normName(macroName));
          if (!m) {
            m = { id: `x-macro-${macros.length + 1}`, name: macroName, emoji: "" };
            macros.push(m);
            macroByName.set(normName(macroName), m);
          }
          macroId = m.id;
        }
        c = {
          id: `x-cat-${categories.length + 1}`,
          name: catName,
          color: "#9ca3af",
          emoji: "",
          macroId,
        };
        categories.push(c);
        catByName.set(key, c);
      }
      if (c && !ambiguousCats.has(key)) categoryId = c.id;
    }
    const tagIds: string[] = [];
    for (const tn of splitTags(cellText(v("tags")), knownTagNames, lineSeparatedTags)) {
      const id = addTag(tn).id;
      if (!tagIds.includes(id)) tagIds.push(id);
    }

    let photo: Blob | null = null;
    const bytes = imgByRow.get(r);
    if (bytes) {
      photo = await toJpeg(new Blob([bytes as unknown as BlobPart])).catch(() => null);
      if (!photo) {
        summary.photosMissing++;
        problems.push("foto illeggibile");
      }
    }

    // Appunti per tag: la chiave è il nome del tag; un appunto aggiunge il tag alla scheda se manca.
    const tagNotes: Record<string, string> = {};
    const notesByName = parseTagNotesCell(cellText(v("tagNotes")));
    if (notesByName === null) {
      summary.errors.push(`${label}: Appunti tag non è un oggetto JSON valido. Correggi la cella prima di sostituire i dati.`);
      problems.push("appunti dei tag non leggibili");
    }
    else
      for (const [tn, note] of Object.entries(notesByName)) {
        const tagId = addTag(tn).id;
        if (!tagIds.includes(tagId)) tagIds.push(tagId);
        tagNotes[tagId] = note;
      }

    const notesRaw = cellText(v("notes"));
    if (problems.length) {
      summary.partialRows++;
      summary.warnings.push(`${label}${name ? ` («${name}»)` : ""}: ${problems.join(", ")}.`);
    }
    bookmarks.push({
      id,
      name,
      lat,
      lng,
      categoryId,
      notes: sanitizeNotes(
        /<\/?[a-z][^>]*>/i.test(notesRaw) ? notesRaw : notesTextToHtml(notesRaw),
      ),
      priority,
      tags: tagIds,
      address: "",
      city: sanitizeCity(cellText(v("city"))),
      tagNotes,
      tagNotesProvided: !!col["tagNotes"] && notesByName !== null,
      createdAt,
      updatedAt,
      label,
      photo,
    });
  }

  assertUniqueTaxonomyIds(categories, "categorie");
  assertUniqueTaxonomyIds(macros, "macro");
  return { bookmarks, categories, tags, macros, summary };
}
