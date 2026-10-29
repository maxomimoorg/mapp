import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OptionsPanel } from "@/components/overlay/OptionsPanel";
import type { BookmarkStore } from "@/lib/bookmarks/store";

const { exportMock } = vi.hoisted(() => ({ exportMock: vi.fn() }));
vi.mock("@/lib/bookmarks/xlsx-export", () => ({ exportXlsx: exportMock }));
const store = {
  data: { bookmarks: [], categories: [], tags: [], macros: [] },
} as unknown as BookmarkStore;

describe("esportazione nelle opzioni", () => {
  beforeEach(() => {
    exportMock.mockReset();
  });

  it("impedisce altre importazioni durante l’esportazione e consente di riprovare dopo un errore", async () => {
    let fail: ((reason: Error) => void) | undefined;
    exportMock.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
    );
    render(<OptionsPanel store={store} onClose={() => undefined} />);
    const exportButton = screen.getByRole("button", { name: "Esporta XLSX" });
    fireEvent.click(exportButton);
    expect(exportButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Importa file…" })).toBeDisabled();
    await act(async () => fail?.(new Error("quota")));
    await waitFor(() => expect(exportButton).toBeEnabled());
    expect(screen.getByRole("button", { name: "Importa file…" })).toBeEnabled();
    fireEvent.click(exportButton);
    expect(exportMock).toHaveBeenCalledTimes(2);
    await act(async () => fail?.(new Error("quota")));
  });
});
