import type { IncomingBackup } from "./merge";

/** Limiti di lettura locali; non modificano il formato di backup. */
export const IMPORT_LIMITS = {
  fileBytes: 50 * 1024 * 1024,
  imageBytes: 10 * 1024 * 1024,
  totalImageBytes: 100 * 1024 * 1024,
  images: 1000,
} as const;

export function assertImportSize(size: number, limit: number, label: string) {
  if (size > limit)
    throw new Error(
      `${label} supera il limite di ${limit / 1024 / 1024} MB. Riduci le dimensioni e riprova.`,
    );
}

export function assertUniqueTaxonomyIds(items: readonly { id: string }[], label: string) {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id))
      throw new Error(
        `Il file contiene identificatori duplicati nelle ${label}. Correggi gli ID prima di importare.`,
      );
    ids.add(item.id);
  }
}

/** Una sostituzione non può scartare righe invalide o foto illeggibili in silenzio. */
export function assertReplacementBackup(incoming: IncomingBackup) {
  if (incoming.summary.errors.length || incoming.summary.photosMissing) {
    throw new Error(
      "Sostituzione non eseguita: il file contiene righe non valide o foto illeggibili. Correggi il file oppure usa Aggiungi per importare solo i dati validi. I dati attuali sono intatti.",
    );
  }
}
