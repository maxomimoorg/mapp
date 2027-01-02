import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, SlidersHorizontal, Settings, Undo2, Redo2, BookOpen } from "lucide-react";
import { Toaster } from "sonner";
import { useBookmarkStore } from "@/lib/bookmarks/store";
import {
  defaultFilter,
  loadFilter,
  matchesFilter,
  saveFilter,
  type FilterState,
} from "@/lib/bookmarks/filter";
import { DEFAULT_COLOR, safeColor, uid, type Bookmark } from "@/lib/bookmarks/types";

import { bookmarkAvatar } from "@/lib/bookmarks/avatar";
import {
  DIRECTORY_SORTS,
  loadDirectorySort,
  saveDirectorySort,
  type DirectorySort,
} from "@/lib/bookmarks/directory";
import { MoveMode } from "@/components/map/MoveMode";
import { DirectoryPanel } from "@/components/overlay/DirectoryPanel";
import { BookmarkEditor } from "@/components/bookmark/BookmarkEditor";
import { SearchPanel } from "@/components/overlay/SearchPanel";
import { FilterPanel } from "@/components/overlay/FilterPanel";
import { OptionsPanel } from "@/components/overlay/OptionsPanel";
import { Overlay, SearchOverlay } from "@/components/overlay/Overlay";
import type { MapApi } from "@/components/map/MapView";
import type { MapTheme } from "@/components/map/layers/BasemapLayer";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";

const MapView = lazy(() => import("@/components/map/MapView"));

const MAP_THEME_KEY = "polimapp:map_theme";

type PanelKind = "search" | "filter" | "options" | "directory" | null;

/** Suggerimento in basso a destra: sbiadisce dopo 8 s, torna visibile al tocco o al passaggio del mouse. */
function HintTip() {
  const [faded, setFaded] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arm = useCallback(() => {
    setFaded(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setFaded(true), 8000);
  }, []);

  useEffect(() => {
    arm();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [arm]);

  return (
    <p
      className={`absolute bottom-3 right-3 z-[1200] hidden max-w-[16rem] rounded-md bg-black/60 px-2 py-1 text-right text-[11px] leading-tight text-white/80 transition-opacity duration-700 sm:block ${
        faded ? "opacity-10" : "opacity-100"
      }`}
      onPointerEnter={() => setFaded(false)}
      onPointerLeave={arm}
      onPointerDown={arm}
    >
      Clic destro o pressione prolungata su uno spazio libero: nuovo segnalibro. Tocca un marker per
      modificarlo.
    </p>
  );
}

export default function MapApp() {
  const store = useBookmarkStore();
  const [filter, setFilter] = useState<FilterState>(defaultFilter);
  // Passo 6.2 — I pannelli principali vivono nell'URL (?panel=filter, ?edit=ID).
  // Aprire un pannello = una sola voce in cronologia; Indietro la toglie e il
  // router chiude il pannello da solo, senza pushState "artigianali".
  const search = useSearch({ from: "/" });
  const navigate = useNavigate();
  const router = useRouter();
  const panel: PanelKind = search.panel ?? null;
  const [moving, setMoving] = useState<{
    bookmark: Bookmark;
    apply: (lat: number, lng: number) => void;
  } | null>(null);
  const [autoMoveId, setAutoMoveId] = useState<string | null>(null);
  const [preferredSort, setPreferredSort] = useState<DirectorySort>("alpha");
  const directorySort = DIRECTORY_SORTS.includes(search.sort as DirectorySort)
    ? (search.sort as DirectorySort)
    : preferredSort;
  const changeDirectory = useCallback(
    (next: { q?: string; sort?: string }) => {
      void navigate({ to: "/", search: (prev) => ({ ...prev, ...next }), replace: true });
    },
    [navigate],
  );
  // Bozza del segnalibro aperto (serve per quelli nuovi, che non sono ancora salvati).
  const [draft, setDraft] = useState<Bookmark | null>(null);
  const editing: Bookmark | null = search.edit
    ? draft?.id === search.edit
      ? draft
      : (store.data.bookmarks.find((b) => b.id === search.edit) ?? null)
    : null;

  /** Imposta il livello attivo: nessuno, un pannello oppure l'editor. */
  const setLayer = useCallback(
    (next: { panel?: Exclude<PanelKind, null>; edit?: string }) => {
      const empty = !next.panel && !next.edit;
      // pmLayer = questa voce di cronologia l'abbiamo creata noi aprendo un pannello.
      const ours = Boolean((router.state.location.state as { pmLayer?: boolean }).pmLayer);
      const hasLayer = Boolean(
        router.state.location.search.panel || router.state.location.search.edit,
      );
      if (empty) {
        if (!hasLayer) return;
        // Chiudere = tornare indietro, così non restano voci fantasma.
        if (ours) window.history.back();
        else void navigate({ to: "/", search: {}, replace: true });
        return;
      }
      // Da un pannello a un altro: sostituiamo la voce invece di accumularne.
      void navigate({
        to: "/",
        search: next,
        replace:
          hasLayer &&
          !(router.state.location.search.panel === "directory" && next.panel === "filter"),
        state: (s) => ({ ...s, pmLayer: hasLayer ? ours : true }),
      });
    },
    [navigate, router],
  );
  const setPanel = useCallback(
    (u: PanelKind | ((p: PanelKind) => PanelKind)) => {
      const v = typeof u === "function" ? u(panel) : u;
      setLayer(v ? { panel: v } : {});
    },
    [panel, setLayer],
  );
  const setEditing = useCallback(
    (b: Bookmark | null) => {
      setDraft(b);
      setLayer(b ? { edit: b.id } : {});
    },
    [setLayer],
  );
  const apiRef = useRef<MapApi | null>(null);
  const [mapApi, setMapApi] = useState<MapApi | null>(null);
  const [mapTheme, setMapTheme] = useState<MapTheme>("dark");

  // filtro persistente: caricato dopo l'idratazione, salvato a ogni modifica
  useEffect(() => {
    setFilter(loadFilter());
    setPreferredSort(loadDirectorySort());
    try {
      const t = localStorage.getItem(MAP_THEME_KEY);
      if (t === "dark" || t === "bright") setMapTheme(t);
    } catch {
      /* storage non disponibile */
    }
  }, []);

  useEffect(() => {
    saveFilter(filter);
  }, [filter]);

  const changeMapTheme = useCallback((t: MapTheme) => {
    setMapTheme(t);
    try {
      localStorage.setItem(MAP_THEME_KEY, t);
    } catch {
      /* storage non disponibile */
    }
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const isPreview = !import.meta.env.PROD || window.self !== window.top;
      const base = import.meta.env.BASE_URL;
      if (isPreview) {
        // nell'anteprima nessun service worker: evita versioni vecchie in cache
        void navigator.serviceWorker.getRegistrations().then((regs) => {
          for (const r of regs) if (r.active?.scriptURL.endsWith("/sw.js")) void r.unregister();
        });
      } else {
        navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => undefined);
      }
    }
  }, []);

  const visible = useMemo(
    () =>
      store.data.bookmarks.filter(
        (b) => b.id !== moving?.bookmark.id && matchesFilter(b, filter, store.categoriesById),
      ),
    [store.data.bookmarks, filter, store.categoriesById, moving],
  );

  const colorOf = useCallback(
    (b: Bookmark) =>
      b.categoryId ? safeColor(store.categoriesById[b.categoryId]?.color) : DEFAULT_COLOR,
    [store.categoriesById],
  );

  // il nuovo segnalibro esiste solo nel popup: senza "Salva" non viene creato
  const handleCreate = useCallback(
    (lat: number, lng: number) => {
      setEditing({
        id: uid(),
        name: "",
        lat,
        lng,
        categoryId: null,
        notes: "",
        priority: 50,
        tags: [],
        photoId: null,
        address: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        city: "",
        tagNotes: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    },
    [setEditing],
  );

  const requestMove = useCallback(
    (bookmark: Bookmark, apply: (lat: number, lng: number) => void) => {
      if (!apiRef.current) return;
      apiRef.current.clearPin();
      apiRef.current.ensureVisible(bookmark.lat, bookmark.lng);
      setAutoMoveId(null);
      setMoving({ bookmark, apply });
    },
    [],
  );

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-black">
      <h1 className="sr-only">MapP</h1>
      <Suspense
        fallback={
          <div className="absolute inset-0 grid place-items-center text-white/60">
            Caricamento mappa…
          </div>
        }
      >
        <MapView
          mapTheme={mapTheme}
          bookmarks={visible}
          categoryOrder={store.data.categories.map((category) => category.id)}
          photoUrls={store.photoUrls}
          categoriesById={store.categoriesById}
          colorOf={colorOf}
          onCreate={(lat, lng) => {
            if (!moving) handleCreate(lat, lng);
          }}
          onOpen={(id) => {
            if (moving) return;
            const b = store.data.bookmarks.find((x) => x.id === id);
            if (b) {
              setEditing(b);
            }
          }}
          onReady={(api) => {
            apiRef.current = api;
            setMapApi(api);
          }}
        />
      </Suspense>

      <div className="pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-[1200] flex flex-col gap-3">
        <div className="custom-dark-bar flex-col pointer-events-auto">
          {(
            [
              ["directory", BookOpen, "Rubrica"],
              ["search", Search, "Cerca"],
              ["filter", SlidersHorizontal, "Filtro"],
              ["options", Settings, "Opzioni"],
            ] as const
          ).map(([kind, Icon, label]) => (
            <button
              key={kind}
              type="button"
              aria-label={label}
              disabled={!!moving}
              className="float-btn pointer-events-auto"
              onClick={() => {
                if (kind === "filter" || kind === "options") {
                  apiRef.current?.clearPin();
                }
                setPanel((p) => (p === kind ? null : kind));
              }}
            >
              <Icon className="h-5 w-5" />
            </button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-[1200] flex gap-3">
        <div className="custom-dark-bar flex-row pointer-events-auto">
          <button
            type="button"
            aria-label="Annulla"
            disabled={!!moving || !store.canUndo}
            className="float-btn-sm pointer-events-auto"
            onClick={() => void store.undo()}
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Ripeti"
            disabled={!!moving || !store.canRedo}
            className="float-btn-sm pointer-events-auto"
            onClick={() => void store.redo()}
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {panel === "directory" ? (
        <Overlay onClose={() => setPanel(null)} width="42rem" label="Rubrica">
          <DirectoryPanel
            store={store}
            filter={filter}
            query={search.q ?? ""}
            sort={directorySort}
            onQuery={(q) => changeDirectory({ q })}
            onSort={(sort) => {
              setPreferredSort(sort);
              saveDirectorySort(sort);
              changeDirectory({ sort });
            }}
            onResetFilter={setFilter}
            onFilters={() => setPanel("filter")}
            onCreate={() => {
              const center = apiRef.current?.getCenter();
              if (center) handleCreate(center.lat, center.lng);
            }}
            onGoTo={(b) => {
              apiRef.current?.flyTo(b.lat, b.lng);
              setPanel(null);
            }}
            onEdit={setEditing}
            onMove={(b) => {
              setAutoMoveId(b.id);
              setEditing(b);
            }}
            onClose={() => setPanel(null)}
          />
        </Overlay>
      ) : panel === "search" ? (
        <SearchOverlay onClose={() => setPanel(null)} width="26rem">
          <SearchPanel
            store={store}
            onGoTo={(lat, lng) => {
              apiRef.current?.flyTo(lat, lng);
              apiRef.current?.showPin(lat, lng);
              setPanel(null);
            }}
          />
        </SearchOverlay>
      ) : panel ? (
        <Overlay
          onClose={() => setPanel(null)}
          width="26rem"
          label={panel === "filter" ? "Filtro" : "Opzioni"}
        >
          {panel === "filter" ? (
            <FilterPanel store={store} filter={filter} setFilter={setFilter} />
          ) : (
            <OptionsPanel
              store={store}
              onClose={() => setPanel(null)}
              mapTheme={mapTheme}
              onMapThemeChange={changeMapTheme}
            />
          )}
        </Overlay>
      ) : null}

      {editing ? (
        <Overlay
          hidden={!!moving}
          onClose={() => setEditing(null)}
          align="center"
          width="34rem"
          framed={false}
          label="Modifica segnalibro"
        >
          <BookmarkEditor
            key={editing.id}
            onRequestMove={requestMove}
            autoMove={autoMoveId === editing.id && !!mapApi}
            bookmark={editing}
            isNew={!store.data.bookmarks.some((b) => b.id === editing.id)}
            store={store}
            onClose={() => setEditing(null)}
          />
        </Overlay>
      ) : null}

      {moving && mapApi ? (
        <MoveMode
          api={mapApi}
          lat={moving.bookmark.lat}
          lng={moving.bookmark.lng}
          avatar={bookmarkAvatar(moving.bookmark, store.categoriesById, store.photoUrls)}
          color={colorOf(moving.bookmark)}
          onCommit={(lat, lng) => {
            moving.apply(lat, lng);
            setMoving(null);
          }}
          onCancel={() => setMoving(null)}
        />
      ) : null}
      <HintTip />
      <Toaster position="top-center" theme="dark" />
    </main>
  );
}
