import ExcelJS from "exceljs";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { safeColor, migrateCategory } from "@/lib/bookmarks/types";
import { sanitizeNotes } from "@/lib/bookmarks/rich-text";
import { NotesDialog } from "@/components/bookmark/NotesDialog";
import { parseXlsxBackup } from "@/lib/bookmarks/xlsx-import";
import {
  assertReplacementBackup,
  assertImportSize,
  IMPORT_LIMITS,
} from "@/lib/bookmarks/import-validation";
import { __resetBackStack } from "@/lib/back-stack";

const unsafe =
  '<p><b>Nota valida</b><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">pericoloso</a><a href="https://example.com" onclick="alert(1)" style="color:red" data-test="x">sicuro</a></p>';
async function sample(note = unsafe, color = 'red" onmouseover="alert(1)') {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Segnalibri");
  sheet.addRow(["ID", "Nome", "Latitudine", "Longitudine", "Categoria", "Note"]);
  sheet.addRow(["aaaaaaaaaa01", "Prova sicurezza", 45, 9, "Arte", note]);
  const legend = workbook.addWorksheet("Categorie e Macro");
  legend.addRow(["ID Categoria", "Nome Categoria", "Colore HEX"]);
  legend.addRow(["aaaaaaaaaa02", "Arte", color]);
  return workbook;
}
async function blobOf(workbook: ExcelJS.Workbook) {
  return new Blob([(await workbook.xlsx.writeBuffer()) as BlobPart]);
}
afterEach(() => {
  cleanup();
  __resetBackStack();
});

describe("Colori ammessi", () => {
  it.each(["#ABC", "#AAbbCC"])("conserva il colore HEX %s", (color) => {
    expect(safeColor(color)).toBe(color.toLowerCase());
  });
  it.each([undefined, "", "red", "url(https://example.com)", '#fff" onclick="alert(1)', "#abcd"])(
    "usa il grigio per %s",
    (color) => {
      expect(safeColor(color)).toBe("#9ca3af");
      expect(migrateCategory(color === undefined ? { id: "c" } : { id: "c", color }).color).toBe(
        "#9ca3af",
      );
    },
  );
  it("legge HEX corto e rifiuta attributi iniettati in un XLSX", async () => {
    const valid = await parseXlsxBackup(await blobOf(await sample("", "#ABC")));
    expect(valid.categories[0]?.color).toBe("#abc");
    const invalid = await parseXlsxBackup(await blobOf(await sample()));
    expect(invalid.categories[0]?.color).toBe("#9ca3af");
    expect(invalid.summary.warnings).toHaveLength(1);
  });
});

describe("Note sicure a ogni passaggio", () => {
  it("elimina elementi e attributi estranei alla lista ammessa", () => {
    const root = document.createElement("div");
    root.innerHTML = sanitizeNotes(unsafe);
    expect(root.querySelector("script,img,[onclick],[style],[data-test]")).toBeNull();
    expect(root.querySelector("b")?.textContent).toBe("Nota valida");
    expect(root.querySelector("a")?.hasAttribute("href")).toBe(false);
    const link = root.querySelector('a[href="https://example.com"]');
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
  });
  it.each(["https://example.com", "http://example.com", "mailto:a@example.com", "tel:+390123"])(
    "mantiene il link %s",
    (href) => {
      expect(sanitizeNotes(`<a href="${href}">link</a>`)).toContain(`href="${href}"`);
    },
  );
  it.each(["javascript:alert(1)", "data:text/html,test", "//example.com", "/pagina"])(
    "rimuove il link %s",
    (href) => {
      expect(sanitizeNotes(`<a href="${href}">link</a>`)).not.toContain("href=");
    },
  );
  it("sanifica già il contenuto letto dal file XLSX", async () => {
    const incoming = await parseXlsxBackup(await blobOf(await sample()));
    expect(incoming.bookmarks[0]?.notes).toBe(sanitizeNotes(unsafe));
  });
  it("protegge lettura, ingresso nell'editor e salvataggio delle note", () => {
    const save = vi.fn();
    const view = render(<NotesDialog value={unsafe} onSave={save} onClose={() => undefined} />);
    expect(view.container.querySelector("script,img,[onclick],[data-test]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Modifica note" }));
    const editor = screen.getByRole("textbox", { name: "Testo delle note" });
    expect(editor.innerHTML).toBe(sanitizeNotes(unsafe));
    editor.innerHTML = unsafe;
    fireEvent.click(screen.getByRole("button", { name: "Salva note" }));
    expect(save).toHaveBeenCalledWith(sanitizeNotes(unsafe));
  });
});

describe("Validazione prima della sostituzione", () => {
  it("rifiuta un file con righe non valide anche se altre sono importabili", async () => {
    const workbook = await sample();
    workbook.getWorksheet("Segnalibri")?.addRow(["aaaaaaaaaa03", "Errato", 91, 9]);
    const incoming = await parseXlsxBackup(await blobOf(workbook));
    expect(incoming.bookmarks).toHaveLength(1);
    expect(incoming.summary.errors).toHaveLength(1);
    expect(() => assertReplacementBackup(incoming)).toThrow("Sostituzione non eseguita");
  });
  it("rifiuta il ripristino con foto illeggibile", async () => {
    const incoming = await parseXlsxBackup(await blobOf(await sample()));
    incoming.summary.photosMissing = 1;
    expect(() => assertReplacementBackup(incoming)).toThrow("foto illeggibili");
  });
  it("rifiuta ID categoria duplicati, senza associare alla categoria sbagliata", async () => {
    const workbook = await sample();
    workbook.getWorksheet("Categorie e Macro")?.addRow(["aaaaaaaaaa02", "Musei", "#fff"]);
    await expect(parseXlsxBackup(await blobOf(workbook))).rejects.toThrow(
      "identificatori duplicati",
    );
  });
  it("accetta la soglia e rifiuta un file oltre 50 MB prima di leggerlo", async () => {
    expect(IMPORT_LIMITS.fileBytes).toBe(50 * 1024 * 1024);
    expect(() => assertImportSize(50 * 1024 * 1024, IMPORT_LIMITS.fileBytes, "File")).not.toThrow();
    const arrayBuffer = vi.fn();
    await expect(
      parseXlsxBackup({ size: 50 * 1024 * 1024 + 1, arrayBuffer } as unknown as Blob),
    ).rejects.toThrow("50 MB");
    expect(arrayBuffer).not.toHaveBeenCalled();
  });
  it("rifiuta una singola immagine oltre 10 MB", async () => {
    const workbook = await sample();
    const image = workbook.addImage({
      base64: btoa("x".repeat(10 * 1024 * 1024 + 1)),
      extension: "jpeg",
    });
    workbook
      .getWorksheet("Segnalibri")
      ?.addImage(image, { tl: { col: 0, row: 1 }, ext: { width: 10, height: 10 } });
    await expect(parseXlsxBackup(await blobOf(workbook))).rejects.toThrow("10 MB");
  });

  it("rifiuta più di 1000 immagini ancorate", async () => {
    const workbook = await sample();
    const id = workbook.addImage({ base64: btoa("foto"), extension: "jpeg" });
    const sheet = workbook.getWorksheet("Segnalibri");
    if (!sheet) throw new Error("Foglio assente");
    for (let i = 0; i < 1001; i++)
      sheet.addImage(id, { tl: { col: 0, row: i + 1 }, ext: { width: 10, height: 10 } });
    await expect(parseXlsxBackup(await blobOf(workbook))).rejects.toThrow("massimo 1000");
  });

  it("limita a 100 MB il totale delle immagini decodificate", () => {
    expect(IMPORT_LIMITS.totalImageBytes).toBe(100 * 1024 * 1024);
    expect(() =>
      assertImportSize(100 * 1024 * 1024, IMPORT_LIMITS.totalImageBytes, "Foto"),
    ).not.toThrow();
    expect(() =>
      assertImportSize(100 * 1024 * 1024 + 1, IMPORT_LIMITS.totalImageBytes, "Foto"),
    ).toThrow("100 MB");
  });
});
