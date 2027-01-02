// Passo 6.1 — Sicurezza delle note.
// Prima usavamo un sanificatore "fatto in casa" basato su innerHTML: è esposto
// alla Mutation XSS (mXSS), cioè HTML che il browser "ricostruisce" in modo
// diverso da come l'abbiamo controllato. DOMPurify è una libreria collaudata
// che conosce questi trucchi: le diamo una lista bianca di tag e attributi.
import DOMPurify from "dompurify";

const ALLOWED_TAGS = [
  "b",
  "i",
  "u",
  "strong",
  "em",
  "ul",
  "ol",
  "li",
  "p",
  "br",
  "a",
  "div",
  "span",
];
const ALLOWED_ATTR = ["href", "target", "rel"];
/** Solo link web, email e telefono: niente `javascript:` o `data:`. */
const SAFE_URL = /^(https?:|mailto:|tel:)/i;

let hooked = false;
function installHooks() {
  if (hooked) return;
  hooked = true;
  // Dopo la pulizia di ogni elemento: i link aprono sempre una nuova scheda
  // isolata (noopener) e quelli con indirizzo non sicuro perdono l'href.
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName !== "A") return;
    const href = node.getAttribute("href")?.trim() ?? "";
    if (!SAFE_URL.test(href)) node.removeAttribute("href");
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  });
}

/** Ripulisce l'HTML delle note tenendo solo formattazione di base e link sicuri. */
export function sanitizeNotes(html: string): string {
  // Sul server (SSR) non c'è un DOM: togliamo semplicemente tutti i tag.
  if (typeof window === "undefined") return html.replace(/<[^>]*>/g, "");
  installHooks();
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

/**
 * Estrae il testo grezzo dall'HTML delle note.
 * Converte i tag di blocco e i <br> in ritorni a capo reali (\n),
 * permettendo a `whitespace-pre-line` di preservare i paragrafi.
 */
export function notesToText(html: string): string {
  const withBreaks = sanitizeNotes(html)
    .replace(/<\/(p|div|li|ul|ol)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  const decoded =
    typeof document === "undefined"
      ? withBreaks
      : (() => {
          const el = document.createElement("textarea");
          el.innerHTML = withBreaks;
          return el.value;
        })();
  return decoded.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Anteprima delle note: rimossa la limitazione fissa a 50 caratteri
 * per consentire al CSS (line-clamp-4) di mostrare fino a 6 righe.
 */
export function notesPreview(html: string, max = 1200): string {
  const text = notesToText(html);
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

/**
 * Testo semplice (appunti dei tag, città): passa dalla stessa pulizia delle note
 * e ne tiene solo il testo, così nessun markup può arrivare ai dati salvati.
 */
export function sanitizePlainText(value: unknown, max = 4000): string {
  if (typeof value !== "string") return "";
  // Nel testo semplice «<» è un carattere, non un tag: lo proteggiamo prima della pulizia.
  const escaped = value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return notesToText(escaped.replace(/\r\n?/g, "\n").replace(/\n/g, "<br>"))
    .split("")
    .filter((ch) => ch.charCodeAt(0) >= 32 || ch === "\n" || ch === "\t")
    .join("")
    .slice(0, max);
}

/** Nome di città: una sola riga, corta. */
export function sanitizeCity(value: unknown): string {
  return sanitizePlainText(value, 120).replace(/\s+/g, " ").trim();
}

/** Appunti per tag: solo i tag indicati, testo ripulito, voci vuote scartate. */
export function sanitizeTagNotes(
  notes: Record<string, string> | undefined,
  tagIds: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of tagIds) {
    const text = sanitizePlainText(notes?.[id]);
    if (text) out[id] = text;
  }
  return out;
}
