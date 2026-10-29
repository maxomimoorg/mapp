export const XLSX_FORMAT_VERSION = "2.0";
export const APP_VERSION = "2.1.0";

/** Foglio «Segnalibri»: ordine delle colonne del formato 2.0 (A…N). */
export const BOOKMARK_HEADERS = [
  "ID",
  "Foto",
  "Nome",
  "Categoria",
  "Macro",
  "Priorità",
  "Coordinate",
  "Latitudine",
  "Longitudine",
  "Indirizzo plus-code",
  "Tag",
  "Note",
  "Data Modifica",
  "Data Creazione",
] as const;

/** Foglio «Categorie e Macro»: una riga per categoria (o per macro senza categorie). */
export const LEGEND_HEADERS = [
  "ID Macro",
  "Nome Macro",
  "Emoji Macro",
  "ID Categoria",
  "Nome Categoria",
  "Colore HEX",
  "Emoji Categoria",
] as const;

export const SHEET_BOOKMARKS = "Segnalibri";
export const SHEET_LEGEND = "Categorie e Macro";
/** Nome del foglio legenda nei file del formato 1.x (ancora importabili). */
export const SHEET_LEGEND_LEGACY = "Legenda";
export const SHEET_TAGS = "Tag";
export const SHEET_SETTINGS = "Impostazioni";

/** Lato in pixel con cui la foto 500×500 viene mostrata nella cella. */
export const PHOTO_PX = 100;
/** Altezza in punti delle righe con foto (100 px ≈ 75 pt, più un piccolo margine). */
export const PHOTO_ROW_PT = 78;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  nbsp: " ",
};

/** Note dell'app (HTML semplice) → testo leggibile in un foglio di calcolo. */
export function notesHtmlToText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, text: string) =>
      text.replace(/<[^>]*>/g, "").trim() === href ? href : `${text} (${href})`,
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_m, e: string) => ENTITIES[e] ?? _m)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Testo del foglio → note HTML dell'app (a capo preservati). */
export function notesTextToHtml(text: string): string {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r\n?/g, "\n")
    .replace(/\n/g, "<br>");
}
