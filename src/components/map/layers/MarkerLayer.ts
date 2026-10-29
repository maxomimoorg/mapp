// Livello dei marker dei segnalibri.
// Si occupa SOLO di disegnare i marker Leaflet, aggiornarli quando cambiano
// (confrontando una "firma" testuale, così non ricrea icone inutilmente)
// e raggrupparli con la griglia quando si sovrappongono.
import type * as LType from "leaflet";
import { safeColor, type Bookmark, type Category } from "@/lib/bookmarks/types";
import { avatarKey, bookmarkAvatar } from "@/lib/bookmarks/avatar";
import { markerDiameter, priorityStyle } from "@/lib/bookmarks/priority";
import { gridCluster } from "../clustering/grid-cluster";

/** Dati di disegno che possono cambiare a ogni render di React. */
export interface MarkerRenderInput {
  bookmarks: Bookmark[];
  categoryOrder: string[];
  colorOf: (b: Bookmark) => string;
  photoUrls: Record<string, string>;
  categoriesById: Record<string, Category | undefined>;
}

export interface MarkerLayerHandlers {
  /** Tocco breve su un marker (già filtrato dai drag appena finiti). */
  onTap: (id: string) => void;
  /** true se il click va ignorato perché arriva subito dopo un trascinamento. */
  consumeClick: () => boolean;
}

export interface MarkerLayer {
  /** Aggiorna i dati e ridisegna (al prossimo frame). */
  update: (input: MarkerRenderInput) => void;
  /** Ricalcola i gruppi visibili (dopo pan/zoom). */
  scheduleLayout: () => void;
  /** Dato un elemento DOM toccato, trova l'id del segnalibro. */
  idFromTarget: (target: EventTarget | null) => string | null;
  getBookmark: (id: string) => Bookmark | undefined;
  /** Sposta visivamente un marker (durante il drag). */
  moveTo: (id: string, lat: number, lng: number) => void;
  /** Riporta il marker alla posizione salvata (drag annullato). */
  restore: (id: string) => void;
  getLatLng: (id: string) => { lat: number; lng: number } | null;
  setDragging: (id: string, on: boolean) => void;
  allPoints: () => [number, number][];
  dispose: () => void;
}

export function createMarkerLayer(
  L: typeof LType,
  map: LType.Map,
  handlers: MarkerLayerHandlers,
): MarkerLayer {
  let input: MarkerRenderInput = {
    bookmarks: [],
    categoryOrder: [],
    colorOf: () => "#ffffff",
    photoUrls: {},
    categoriesById: {},
  };
  const markers = new Map<string, LType.Marker>();
  const signatures = new Map<string, string>();
  const appliedRanks = new Map<string, number>();
  const shown = new Set<string>();
  let hiddenByLeader = new Map<string, string[]>();
  let stackingRank = new Map<string, number>();
  let raf: number | null = null;

  const rankOfCategory = (b: Bookmark, ranks: Map<string, number>) =>
    b.categoryId ? (ranks.get(b.categoryId) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;

  // HTML del marker: cerchio con bordo colorato e, se raggruppato, badge "+N".
  function iconHtml(b: Bookmark, hiddenCount: number) {
    const { opacity, scale } = priorityStyle(b.priority);
    const d = markerDiameter(b.priority);
    const avatar = bookmarkAvatar(b, input.categoriesById, input.photoUrls);
    const border = Math.max(2, Math.round(3 * Math.min(scale, 1.6)));
    const circle = document.createElement("div");
    circle.className = "bm-marker";
    circle.style.width = `${d}px`;
    circle.style.height = `${d}px`;
    circle.style.opacity = String(opacity);
    circle.style.border = `${border}px solid ${safeColor(input.colorOf(b))}`;
    if (avatar.kind === "photo") {
      const image = document.createElement("img");
      image.src = avatar.url;
      image.alt = "";
      image.draggable = false;
      circle.append(image);
    } else {
      const content = document.createElement("span");
      content.className = avatar.kind === "emoji" ? "bm-emoji" : "bm-placeholder";
      content.setAttribute("aria-hidden", "true");
      if (avatar.kind === "emoji") content.textContent = avatar.emoji;
      circle.append(content);
    }
    if (hiddenCount === 0) return circle;
    const cluster = document.createElement("div");
    cluster.className = "bm-marker-cluster";
    cluster.style.width = `${d}px`;
    cluster.style.height = `${d}px`;
    const badge = document.createElement("span");
    badge.className = "bm-cluster-badge";
    badge.setAttribute("aria-label", `${hiddenCount} segnalibri nascosti`);
    badge.textContent = `+${hiddenCount}`;
    cluster.append(circle, badge);
    return cluster;
  }

  // La firma riassume tutto ciò che cambia l'aspetto: se è uguale, l'icona non si ricrea.
  function signature(b: Bookmark, hiddenCount: number) {
    const avatar = bookmarkAvatar(b, input.categoriesById, input.photoUrls);
    return [b.priority, safeColor(input.colorOf(b)), avatarKey(avatar), hiddenCount].join("|");
  }

  function makeIcon(b: Bookmark, hiddenCount: number) {
    const d = markerDiameter(b.priority);
    return L.divIcon({
      className: "bm-marker-wrap",
      html: iconHtml(b, hiddenCount),
      iconSize: [d, d],
      iconAnchor: [d / 2, d / 2],
    });
  }

  // Tocco su un capo-gruppo: zooma sul gruppo invece di aprire l'editor.
  function zoomToGroup(id: string): boolean {
    const hidden = hiddenByLeader.get(id);
    const leader = getBookmark(id);
    if (!leader || !hidden || hidden.length === 0) return false;
    const pts = [leader, ...hidden.map(getBookmark).filter((b): b is Bookmark => !!b)].map(
      (b) => [b.lat, b.lng] as [number, number],
    );
    map.fitBounds(L.latLngBounds(pts), { padding: [15, 15], maxZoom: 25 });
    return true;
  }

  function createMarker(b: Bookmark) {
    const marker = L.marker([b.lat, b.lng], { icon: makeIcon(b, 0), riseOnHover: false });
    signatures.set(b.id, signature(b, 0));
    marker.on("click", (event: LType.LeafletMouseEvent) => {
      if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
      if (handlers.consumeClick()) return;
      if (zoomToGroup(b.id)) return;
      handlers.onTap(b.id);
    });
    markers.set(b.id, marker);
    return marker;
  }

  function getBookmark(id: string) {
    return input.bookmarks.find((b) => b.id === id);
  }

  function layout() {
    const byId = new Map(input.bookmarks.map((b) => [b.id, b]));

    // 1) Elimina i marker dei segnalibri non più presenti.
    for (const [id, marker] of markers) {
      if (byId.has(id)) continue;
      marker.remove();
      markers.delete(id);
      signatures.delete(id);
      appliedRanks.delete(id);
      shown.delete(id);
    }

    // 2) Punti visibili, ordinati dal più importante: priorità, poi più recente, poi ordine categoria.
    const ranks = new Map(input.categoryOrder.map((id, i) => [id, i]));
    const bounds = map.getBounds();
    const visible = input.bookmarks
      .filter((b) => bounds.contains([b.lat, b.lng]))
      .sort(
        (a, b) =>
          b.priority - a.priority ||
          b.createdAt - a.createdAt ||
          rankOfCategory(a, ranks) - rankOfCategory(b, ranks),
      )
      .map((b) => {
        const p = map.latLngToContainerPoint([b.lat, b.lng]);
        return { id: b.id, x: p.x, y: p.y };
      });

    // 3) Raggruppa a griglia.
    hiddenByLeader = gridCluster(visible);

    // 4) Nascondi chi non è più capo.
    for (const id of [...shown]) {
      if (hiddenByLeader.has(id)) continue;
      markers.get(id)?.remove();
      shown.delete(id);
    }

    // 5) Mostra/aggiorna i capi.
    for (const [id, hidden] of hiddenByLeader) {
      const b = byId.get(id);
      if (!b) continue;
      const marker = markers.get(id) ?? createMarker(b);
      const position = marker.getLatLng();
      if (position.lat !== b.lat || position.lng !== b.lng) {
        marker.setLatLng([b.lat, b.lng]);
      }
      const rank = stackingRank.get(id) ?? 0;
      if (appliedRanks.get(id) !== rank) {
        marker.setZIndexOffset(rank);
        appliedRanks.set(id, rank);
      }
      const sig = signature(b, hidden.length);
      if (signatures.get(id) !== sig) {
        marker.setIcon(makeIcon(b, hidden.length));
        signatures.set(id, sig);
      }
      if (!map.hasLayer(marker)) marker.addTo(map);
      shown.add(id);
    }
  }

  function scheduleLayout() {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = null;
      layout();
    });
  }

  return {
    update(next) {
      input = next;
      // Ordine di sovrapposizione: i più importanti stanno sopra.
      const ranks = new Map(next.categoryOrder.map((id, i) => [id, i]));
      const order = [...next.bookmarks].sort(
        (a, b) =>
          a.priority - b.priority ||
          a.createdAt - b.createdAt ||
          rankOfCategory(b, ranks) - rankOfCategory(a, ranks),
      );
      stackingRank = new Map(order.map((b, i) => [b.id, i]));
      scheduleLayout();
    },
    scheduleLayout,
    idFromTarget(target) {
      if (!(target instanceof Element)) return null;
      const wrap = target.closest(".leaflet-marker-icon");
      if (!wrap) return null;
      for (const [id, marker] of markers) if (marker.getElement() === wrap) return id;
      return null;
    },
    getBookmark,
    moveTo(id, lat, lng) {
      markers.get(id)?.setLatLng([lat, lng]);
    },
    restore(id) {
      const b = getBookmark(id);
      if (b) markers.get(id)?.setLatLng([b.lat, b.lng]);
    },
    getLatLng(id) {
      const ll = markers.get(id)?.getLatLng();
      return ll ? { lat: ll.lat, lng: ll.lng } : null;
    },
    setDragging(id, on) {
      markers.get(id)?.getElement()?.classList.toggle("bm-dragging", on);
    },
    allPoints: () => input.bookmarks.map((b) => [b.lat, b.lng] as [number, number]),
    dispose() {
      if (raf !== null) cancelAnimationFrame(raf);
      for (const m of markers.values()) m.remove();
      markers.clear();
      signatures.clear();
      appliedRanks.clear();
      shown.clear();
    },
  };
}
