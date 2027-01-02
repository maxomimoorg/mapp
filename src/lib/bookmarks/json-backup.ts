import { unzipSync, strFromU8 } from "fflate";
import { getPhoto } from "./db";
import { emptySummary, type IncomingBackup } from "./merge";
import { assertImportSize, assertUniqueTaxonomyIds, IMPORT_LIMITS } from "./import-validation";
import { migrateBookmark, migrateCategory, migrateMacro, migrateTag, type AppData } from "./types";
import { sanitizeNotes, sanitizeCity, sanitizeTagNotes } from "./rich-text";
import { browserJpegNormalizer, mimeForExtension, type JpegNormalizer } from "./photo-format";

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/** JSON storico data.json e JSON 2.0 con foto base64. Nessuna scrittura durante la lettura. */
export async function parseJsonBackup(file: Blob, photos = new Map<string, Blob>(), toJpeg: JpegNormalizer = browserJpegNormalizer): Promise<IncomingBackup> {
  assertImportSize(file.size, IMPORT_LIMITS.fileBytes, "File");
  let raw: unknown;
  try { raw = JSON.parse(await file.text()); } catch { throw new Error("Il backup JSON non è valido."); }
  if (!record(raw) || !Array.isArray(raw["bookmarks"])) throw new Error("Il backup JSON deve contenere l’elenco dei segnalibri.");
  const summary = emptySummary();
  let photoBytes = 0;
  if (record(raw["photos"])) {
    const entries = Object.entries(raw["photos"]);
    if (entries.length > IMPORT_LIMITS.images) throw new Error("Il backup contiene più di 1000 foto.");
    for (const [id, encoded] of entries) {
      if (!record(encoded) || typeof encoded["data"] !== "string") { summary.errors.push(`Foto ${id}: formato non valido.`); continue; }
      try {
        const binary = atob(encoded["data"]);
        assertImportSize(binary.length, IMPORT_LIMITS.imageBytes, "Foto");
        photoBytes += binary.length;
        assertImportSize(photoBytes, IMPORT_LIMITS.totalImageBytes, "Foto totali");
        photos.set(id, new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))], { type: typeof encoded["type"] === "string" ? encoded["type"] : "image/jpeg" }));
      } catch { summary.errors.push(`Foto ${id}: dati non leggibili o troppo grandi.`); }
    }
  }
  const taxonomy = <T,>(key: string, migrate: (raw: { id: string; name?: string }) => T): T[] => {
    const value = raw[key];
    if (value !== undefined && !Array.isArray(value)) throw new Error(`Elenco ${key} non valido.`);
    return (Array.isArray(value) ? value : []).flatMap((item: unknown, i: number) => {
      if (!record(item) || typeof item["id"] !== "string" || !item["id"] || typeof item["name"] !== "string") {
        summary.errors.push(`${key}, elemento ${i + 1}: dati non validi.`); return [];
      }
      return [migrate({ ...item, id: item["id"], name: item["name"] })];
    });
  };
  const categories = taxonomy("categories", migrateCategory);
  const tags = taxonomy("tags", migrateTag);
  const macros = taxonomy("macros", migrateMacro);
  assertUniqueTaxonomyIds(categories, "categorie"); assertUniqueTaxonomyIds(tags, "tag"); assertUniqueTaxonomyIds(macros, "macro");
  const bookmarks: IncomingBackup["bookmarks"] = [];
  for (const [index, item] of raw["bookmarks"].entries()) {
    const label = `Segnalibro ${index + 1}`;
    if (!record(item) || item["lat"] == null || item["lng"] == null) { summary.errors.push(`${label}: coordinate mancanti.`); continue; }
    const lat = Number(item["lat"]); const lng = Number(item["lng"]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { summary.errors.push(`${label}: coordinate non valide.`); continue; }
    const b = migrateBookmark({ ...item, id: typeof item["id"] === "string" ? item["id"] : "", lat, lng });
    let photo: Blob | null = null;
    if (b.photoId) {
      const source = photos.get(b.photoId);
      photo = source ? await toJpeg(source).catch(() => null) : null;
      if (!photo) { summary.photosMissing++; summary.warnings.push(`${label}: foto mancante o illeggibile. In Aggiungi la foto già salvata viene conservata.`); }
    }
    const { photoId: _photoId, ...rest } = b;
    bookmarks.push({ ...rest, notes: sanitizeNotes(b.notes), city: sanitizeCity(b.city), tagNotes: sanitizeTagNotes(b.tagNotes, b.tags), tagNotesProvided: Object.hasOwn(item, "tagNotes"), label, photo });
  }
  return { bookmarks, categories, tags, macros, summary };
}

/** Mantiene la lettura dei vecchi ZIP contenenti data.json e photos/<id>.jpg/webp. */
export async function parseLegacyZip(file: Blob, toJpeg: JpegNormalizer = browserJpegNormalizer): Promise<IncomingBackup> {
  assertImportSize(file.size, IMPORT_LIMITS.fileBytes, "File");
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (entry) => {
    if (entry.name !== "data.json" && !/^photos\/[^/]+\.(jpg|jpeg|png|webp)$/i.test(entry.name)) return false;
    assertImportSize(entry.originalSize, entry.name === "data.json" ? IMPORT_LIMITS.fileBytes : IMPORT_LIMITS.imageBytes, "File decompresso");
    total += entry.originalSize; assertImportSize(total, IMPORT_LIMITS.totalImageBytes, "Archivio decompresso"); return true;
  } });
  const data = files["data.json"];
  if (!data) throw new Error("Il backup ZIP non contiene data.json.");
  const photos = new Map<string, Blob>();
  for (const [path, bytes] of Object.entries(files)) if (path.startsWith("photos/")) {
    const id = path.slice(7).replace(/\.[^.]+$/, "");
    photos.set(id, new Blob([bytes as BlobPart], { type: mimeForExtension(path) ?? "image/jpeg" }));
  }
  if (photos.size > IMPORT_LIMITS.images) throw new Error("Il backup contiene più di 1000 foto.");
  return parseJsonBackup(new Blob([strFromU8(data)]), photos, toJpeg);
}

/** Alternativa locale completa: JSON con le foto incluse, senza cambiare gli originali. */
export async function exportJsonBackup(data: AppData, photoReader = getPhoto): Promise<Blob> {
  const photos: Record<string, { type: string; data: string }> = {};
  for (const id of new Set(data.bookmarks.flatMap((b) => b.photoId ? [b.photoId] : []))) {
    const blob = await photoReader(id);
    if (!blob) throw new Error(`Foto ${id} mancante: backup non creato per evitare perdita di dati.`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const parts: string[] = [];
    for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    photos[id] = { type: blob.type, data: btoa(parts.join("")) };
  }
  return new Blob([JSON.stringify({ version: 2, ...data, photos }, null, 2)], { type: "application/json" });
}