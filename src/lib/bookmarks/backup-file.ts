import { parseXlsxBackup } from "./xlsx-import";
import type { IncomingBackup } from "./merge";
import { parseJsonBackup, parseLegacyZip } from "./json-backup";

/** XLSX primario, JSON completo e ZIP storici mantenuti per retrocompatibilità. */
export const BACKUP_ACCEPT =
  ".xlsx,.json,.zip,application/json,application/zip,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const ZIP_NOT_SUPPORTED =
  "Il backup ZIP non è più supportato: importa un file .xlsx esportato da PoliMapP.";

/** Controlla il nome del file prima di leggerlo; lancia un errore comprensibile. */
export function assertBackupFileName(name: string) {
  if (!/\.(xlsx|json|zip)$/i.test(name)) throw new Error("Formato non supportato: scegli un file .xlsx, .json o un backup .zip storico.");
}

/** Legge un backup senza toccare i dati salvati. */
export async function readBackupFile(
  f: File,
  onProgress: (label: string) => void = () => undefined,
): Promise<IncomingBackup> {
  assertBackupFileName(f.name);
  if (/\.json$/i.test(f.name)) return parseJsonBackup(f);
  if (/\.zip$/i.test(f.name)) return parseLegacyZip(f);
  return parseXlsxBackup(f, { onProgress: (d, t, l) => onProgress(`${l} ${d}/${t}`) });
}
