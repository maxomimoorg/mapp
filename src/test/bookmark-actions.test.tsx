import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookmarkEditor } from "@/components/bookmark/BookmarkEditor";
import { useBookmarkStore } from "@/lib/bookmarks/store";
import type { Bookmark } from "@/lib/bookmarks/types";
import { __resetBackStack } from "@/lib/back-stack";

const storage = vi.hoisted(() => ({
  loadAll: vi.fn(),
  applyDiff: vi.fn(),
  getPhotoIds: vi.fn(async () => []),
  deletePhotos: vi.fn(),
  getPhoto: vi.fn(),
}));
vi.mock("@/lib/bookmarks/db", () => storage);
const bookmark: Bookmark = {
  id: "bookmark-test",
  name: "Roma",
  lat: 41.9,
  lng: 12.5,
  categoryId: null,
  notes: "",
  priority: 50,
  tags: [],
  photoId: null,
  address: "Roma",
  city: "Roma",
  tagNotes: {},
  createdAt: 1,
  updatedAt: 1,
};
const close = vi.fn();
function Editor({ isNew = false }: { isNew?: boolean }) {
  const store = useBookmarkStore();
  if (!store.ready) return null;
  return <BookmarkEditor bookmark={bookmark} store={store} onClose={close} isNew={isNew} />;
}

describe("bookmark action behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetBackStack();
    storage.loadAll.mockResolvedValue({
      bookmarks: [bookmark],
      categories: [],
      tags: [],
      macros: [],
    });
    storage.applyDiff.mockResolvedValue(undefined);
  });
  afterEach(() => {
    cleanup();
    __resetBackStack();
  });

  it("saves the edited draft before closing", async () => {
    render(<Editor />);
    fireEvent.click(await screen.findByRole("button", { name: "Roma" }));
    fireEvent.change(screen.getByPlaceholderText("Nome del luogo"), {
      target: { value: "Milano" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(storage.applyDiff.mock.calls[0]![1].bookmarks[0]).toMatchObject({
      id: "bookmark-test",
      name: "Milano",
    });
  });

  it("discards a new draft without writing or deleting saved data", async () => {
    render(<Editor isNew />);
    fireEvent.click(await screen.findByRole("button", { name: "Annulla" }));
    expect(close).toHaveBeenCalledOnce();
    expect(storage.applyDiff).not.toHaveBeenCalled();
  });

  it("keeps the edited draft open after a failed save and allows retry", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    storage.applyDiff.mockRejectedValueOnce(new DOMException("Full", "QuotaExceededError"));
    render(<Editor />);
    fireEvent.click(await screen.findByRole("button", { name: "Roma" }));
    fireEvent.change(screen.getByPlaceholderText("Nome del luogo"), {
      target: { value: "Milano" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(storage.applyDiff).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole("button", { name: "Salva" })).toBeEnabled());
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("Nome del luogo")).toHaveValue("Milano");
    fireEvent.click(screen.getByRole("button", { name: "Salva" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    logged.mockRestore();
  });

  it("deletes an existing bookmark only after confirmation", async () => {
    render(<Editor />);
    fireEvent.click(await screen.findByRole("button", { name: "Elimina" }));
    expect(storage.applyDiff).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(storage.applyDiff).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Elimina" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Elimina" })[1]!);
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(storage.applyDiff.mock.calls[0]![1].bookmarks).toEqual([]);
  });
});
