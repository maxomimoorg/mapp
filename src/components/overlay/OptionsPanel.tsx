import { useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import type { BookmarkStore } from "@/lib/bookmarks/store";
import {
  planMerge,
  resolveConflicts,
  EMPTY_DATA,
  type ImportSummary,
  type MergePlan,
} from "@/lib/bookmarks/merge";
import { getPhoto } from "@/lib/bookmarks/db";
import { BACKUP_ACCEPT, readBackupFile } from "@/lib/bookmarks/backup-file";
import { exportXlsx, type ExportProgress } from "@/lib/bookmarks/xlsx-export";
import { Button } from "@/components/ui/button";
import { assertReplacementBackup } from "@/lib/bookmarks/import-validation";
import { exportJsonBackup } from "@/lib/bookmarks/json-backup";
import type { MapTheme } from "@/components/map/layers/BasemapLayer";

type Mode = "add" | "replace";

function radioKeys(event: KeyboardEvent<HTMLDivElement>) {
  const radios = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const index = radios.findIndex((radio) => radio === document.activeElement);
  if (index < 0) return;
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? radios.length - 1
        : event.key === "ArrowRight" || event.key === "ArrowDown"
          ? (index + 1) % radios.length
          : event.key === "ArrowLeft" || event.key === "ArrowUp"
            ? (index + radios.length - 1) % radios.length
            : null;
  if (next === null) return;
  event.preventDefault();
  radios[next]?.focus();
  radios[next]?.click();
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // revoca differita: il download deve prima partire
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const errMsg = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

function Summary({ s }: { s: ImportSummary }) {
  const rows: Array<[string, number]> = [
    ["Importati", s.imported],
    ["Duplicati nel file", s.duplicatesInFile],
    ["Conflitti", s.conflicts],
    ["· mantenuti", s.conflictsKept],
    ["· sovrascritti", s.conflictsOverwritten],
    ["· copiati con nuovo ID", s.conflictsDuplicated],
    ["Righe parziali", s.partialRows],
    ["Foto ripristinate", s.photosRestored],
    ["Foto mancanti", s.photosMissing],
    ["Nuove categorie", s.newCategories],
    ["Nuovi tag", s.newTags],
    ["Nuove macro", s.newMacros],
  ];
  return (
    <div className="space-y-1 rounded-md border border-white/20 p-2 text-xs">
      <p className="font-semibold">Riepilogo importazione</p>
      {rows.map(([l, v]) => (
        <div key={l} className="flex justify-between">
          <span className="text-white/70">{l}</span>
          <span>{v}</span>
        </div>
      ))}
      {[...s.errors.map((e) => `Errore: ${e}`), ...s.warnings].length ? (
        <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-4 text-white/70">
          {s.errors.map((e, i) => (
            <li key={`e${i}`}>Errore: {e}</li>
          ))}
          {s.warnings.map((w, i) => (
            <li key={`w${i}`}>{w}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function OptionsPanel({
  store,
  onClose: _onClose,
  mapTheme = "dark",
  onMapThemeChange,
}: {
  store: BookmarkStore;
  onClose: () => void;
  mapTheme?: MapTheme;
  onMapThemeChange?: (theme: MapTheme) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [mode, setMode] = useState<Mode>("add");
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<MergePlan | null>(null);
  const [replacePlan, setReplacePlan] = useState<MergePlan | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);

  const today = () => new Date().toISOString().slice(0, 10);

  const finish = async (plan: MergePlan) => {
    setBusy("Salvataggio…");
    try {
      await store.applyImport(plan.data, plan.photos);
      setSummary(plan.summary);
      toast.success(`Importati ${plan.summary.imported} segnalibri`);
    } catch (err) {
      toast.error(
        `Importazione non salvata: ${errMsg(err, "errore del database")}. I dati precedenti sono intatti.`,
      );
    } finally {
      setBusy(null);
      setPending(null);
    }
  };

  const onFile = async (f: File) => {
    setSummary(null);
    setBusy("Lettura file…");
    try {
      const incoming = await readBackupFile(f, setBusy);
      if (mode === "replace") {
        assertReplacementBackup(incoming);
        // Il file è già stato letto e validato: solo ora, previa conferma, si cancella.
        setReplacePlan(planMerge(EMPTY_DATA, incoming));
        return;
      }
      const plan = planMerge(store.data, incoming);
      if (plan.conflicts.length > 0) setPending(plan);
      else await finish(plan);
    } catch (err) {
      toast.error(errMsg(err, "Importazione non riuscita"));
    } finally {
      setBusy((b) => (b === "Salvataggio…" ? b : null));
    }
  };

  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold tracking-wide">Opzioni</h2>
      <div className="space-y-2">
        <p className="text-[11px] uppercase tracking-wide text-white/50">Tema mappa online</p>
        <div
          className="flex gap-2"
          role="radiogroup"
          aria-label="Tema mappa online"
          onKeyDown={radioKeys}
        >
          {(
            [
              ["dark", "Scura"],
              ["bright", "Chiara"],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={mapTheme === t}
              tabIndex={mapTheme === t ? 0 : -1}
              className={mapTheme === t ? "panel-btn flex-1" : "panel-btn-ghost flex-1"}
              onClick={() => onMapThemeChange?.(t)}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="pt-2 text-[11px] uppercase tracking-wide text-white/50">
          Backup (file Excel XLSX)
        </p>
        <Button
          type="button"
          variant="ghost"
          className="panel-btn w-full"
          disabled={!!busy}
          onClick={async () => {
            setBusy("Preparazione XLSX…");
            setExportProgress({ phase: "preparing", done: 0, total: 0 });
            try {
              const blob = await exportXlsx(store.data, {
                getPhoto,
                onExportProgress: (progress) => {
                  setExportProgress(progress);
                  setBusy(
                    progress.phase === "photos"
                      ? `Elaborazione foto ${progress.done}/${progress.total}`
                      : progress.phase === "packaging"
                        ? "Preparazione del file XLSX…"
                        : "Preparazione XLSX…",
                  );
                },
              });
              download(blob, `polimapp-${today()}.xlsx`);
            } catch (err) {
              toast.error(errMsg(err, "Esportazione non riuscita"));
            } finally {
              setBusy(null);
              setExportProgress(null);
            }
          }}
        >
          Esporta XLSX
        </Button>
        <button type="button" className="panel-btn-ghost w-full" disabled={!!busy} onClick={async () => {
          setBusy("Preparazione JSON…");
          try { download(await exportJsonBackup(store.data), `mapp-${today()}.json`); }
          catch (err) { toast.error(errMsg(err, "Esportazione JSON non riuscita")); }
          finally { setBusy(null); }
        }}>Esporta JSON con foto</button>
        {exportProgress ? (
          <div className="space-y-1 py-1" aria-busy="true">
            <p role="status" className="text-xs">
              {busy}
            </p>
            <progress
              aria-label="Avanzamento esportazione XLSX"
              className="h-2 w-full overflow-hidden rounded-sm accent-destructive [&::-moz-progress-bar]:bg-destructive [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-destructive"
              max={exportProgress.total || 1}
              value={exportProgress.phase === "photos" ? exportProgress.done : undefined}
            />
          </div>
        ) : null}

        <p className="pt-2 text-[11px] uppercase tracking-wide text-white/50">
          Importa backup XLSX / JSON / ZIP storico
        </p>
        <div
          className="flex gap-2"
          role="radiogroup"
          aria-label="Modalità importazione"
          onKeyDown={radioKeys}
        >
          <button
            type="button"
            role="radio"
            aria-checked={mode === "add"}
            tabIndex={mode === "add" ? 0 : -1}
            className={mode === "add" ? "panel-btn flex-1" : "panel-btn-ghost flex-1"}
            onClick={() => setMode("add")}
          >
            Aggiungi
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "replace"}
            tabIndex={mode === "replace" ? 0 : -1}
            className={mode === "replace" ? "panel-btn-danger flex-1" : "panel-btn-ghost flex-1"}
            onClick={() => setMode("replace")}
          >
            Sostituisci
          </button>
        </div>
        <p className="text-[11px] text-white/50">
          {mode === "add"
            ? "Aggiunge i segnalibri del file a quelli presenti, senza cancellare nulla."
            : "Cancella tutti i dati attuali e li sostituisce con il file (chiede conferma)."}
        </p>
        <button
          type="button"
          className="panel-btn w-full"
          disabled={!!busy}
          onClick={() => fileRef.current?.click()}
        >
          Importa file…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={BACKUP_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void onFile(f);
          }}
        />

        {busy && !exportProgress ? (
          <p role="status" className="animate-pulse text-xs text-white/80">
            {busy}
          </p>
        ) : null}

        {pending ? (
          <div className="space-y-2 rounded-md border border-white/20 p-2">
            <p className="text-xs text-white/80">
              {pending.conflicts.length} segnalibri del file hanno lo stesso ID di segnalibri già
              presenti. Come procedere?
            </p>
            <button
              type="button"
              className="panel-btn w-full"
              onClick={() => finish(resolveConflicts(pending, "keep"))}
            >
              Mantieni quelli esistenti
            </button>
            <button
              type="button"
              className="panel-btn-ghost w-full"
              onClick={() => finish(resolveConflicts(pending, "duplicate"))}
            >
              Importa come copie (nuovo ID)
            </button>
            <button
              type="button"
              className="panel-btn-danger w-full"
              onClick={() => finish(resolveConflicts(pending, "overwrite"))}
            >
              Sovrascrivi con quelli del file
            </button>
            <button
              type="button"
              className="panel-btn-ghost w-full"
              onClick={() => setPending(null)}
            >
              Annulla importazione
            </button>
          </div>
        ) : null}

        {replacePlan ? (
          <div className="space-y-2 rounded-md border border-white/20 p-2">
            <p className="text-xs text-white/80">
              File valido: {replacePlan.data.bookmarks.length} segnalibri. Cancellare tutti i dati
              attuali e sostituirli?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="panel-btn-danger flex-1"
                onClick={async () => {
                  const p = replacePlan;
                  setReplacePlan(null);
                  setBusy("Sostituzione…");
                  try {
                    await store.replaceEverything(p.data, p.photos);
                    setSummary(p.summary);
                    toast.success(`Ripristinati ${p.data.bookmarks.length} segnalibri`);
                  } catch (err) {
                    toast.error(
                      `Sostituzione non riuscita: ${errMsg(err, "errore del database")}. I dati precedenti sono intatti.`,
                    );
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                Sostituisci tutto
              </button>
              <button
                type="button"
                className="panel-btn-ghost flex-1"
                onClick={() => setReplacePlan(null)}
              >
                Annulla
              </button>
            </div>
          </div>
        ) : null}

        {summary ? <Summary s={summary} /> : null}

        {confirming ? (
          <div className="space-y-2 rounded-md border border-white/20 p-2">
            <p className="text-xs text-white/80">Eliminare tutti i segnalibri, categorie e foto?</p>
            <div className="flex gap-2">
              <button
                type="button"
                className="panel-btn-danger flex-1"
                onClick={async () => {
                  try {
                    await store.wipe();
                    toast.success("Dati eliminati");
                  } catch (err) {
                    toast.error(`Eliminazione non riuscita: ${errMsg(err, "errore del database")}`);
                  } finally {
                    setConfirming(false);
                  }
                }}
              >
                Elimina tutto
              </button>
              <button
                type="button"
                className="panel-btn-ghost flex-1"
                onClick={() => setConfirming(false)}
              >
                Annulla
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="panel-btn-danger mt-4 w-full"
            onClick={() => setConfirming(true)}
          >
            Elimina tutti i dati
          </button>
        )}
        <p className="pt-2 text-[11px] text-white/50">
          Segnalibri, categorie, note e foto sono conservati nel browser. La mappa online contatta
          OpenFreeMap. Il testo digitato nella ricerca, anche un nome di segnalibro, viene inviato a
          Photon e, se necessario, Nominatim; questi servizi ricevono anche i normali dati della
          richiesta, come l&apos;indirizzo IP. Coordinate e Plus Code completi sono interpretati
          localmente; i Plus Code brevi con località richiedono una ricerca online.
        </p>
      </div>
    </div>
  );
}
