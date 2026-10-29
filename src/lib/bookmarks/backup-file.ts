import { parseXlsxBackup } from "./xlsx-import";
import type { IncomingBackup } from "./merge";

/** Unico formato di backup dell'app: XLSX. */
export const BACKUP_ACCEPT =
  ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const ZIP_NOT_SUPPORTED =
  "Il backup ZIP non è più supportato: importa un file .xlsx esportato da PoliMapP.";

/** Controlla il nome del file prima di leggerlo; lancia un errore comprensibile. */
export function assertBackupFileName(name: string) {
  if (/\.zip$/i.test(name)) throw new Error(ZIP_NOT_SUPPORTED);
  if (!/\.xlsx$/i.test(name)) throw new Error("Formato non supportato: scegli un file .xlsx.");
}

/** Legge un backup senza toccare i dati salvati. */
export async function readBackupFile(
  f: File,
  onProgress: (label: string) => void = () => undefined,
): Promise<IncomingBackup> {
  assertBackupFileName(f.name);
  return parseXlsxBackup(f, { onProgress: (d, t, l) => onProgress(`${l} ${d}/${t}`) });
}
