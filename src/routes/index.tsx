import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { Suspense, lazy } from "react";

// MapApp racchiude tutta l'applicazione (stato dei segnalibri, dialog e MapView)
const MapApp = lazy(() => import("@/components/MapApp"));

const title = "MapP — mappa offline dei tuoi luoghi";
const description =
  "MapP: app installabile per salvare segnalibri sulla mappa: foto, categorie, tag, priorità e backup. Tutti i dati restano sul tuo dispositivo.";

type Panel = "search" | "filter" | "options";
const PANELS: Panel[] = ["search", "filter", "options"];

/** Parametri URL dei pannelli: ?panel=filter oppure ?edit=ID-segnalibro. */
export interface MapSearch {
  panel?: Panel | undefined;
  edit?: string | undefined;
}

export const Route = createFileRoute("/")({
  // Accettiamo solo valori noti: un URL sbagliato non apre nulla.
  validateSearch: (raw: Record<string, unknown>): MapSearch => {
    const panel = raw["panel"];
    const edit = raw["edit"];
    return {
      panel: PANELS.includes(panel as Panel) ? (panel as Panel) : undefined,
      edit: typeof edit === "string" && edit ? edit : undefined,
    };
  },
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "manifest", href: `${import.meta.env.BASE_URL}manifest.webmanifest` }],
  }),
  component: Index,
});

function Index() {
  // La route fa da caricatore per MapApp.
  // La gestione del trascinamento (onMove) va collegata all'interno di src/components/MapApp.tsx
  // dove viene renderizzato il componente <MapView />.
  return (
    <ClientOnly
      fallback={
        <div className="grid h-dvh w-screen place-items-center bg-black text-white/60">
          Caricamento…
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="grid h-dvh w-screen place-items-center bg-black text-white/60">
            Caricamento…
          </div>
        }
      >
        <MapApp />
      </Suspense>
    </ClientOnly>
  );
}
