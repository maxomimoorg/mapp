import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OptionsPanel } from "@/components/overlay/OptionsPanel";
import type { BookmarkStore } from "@/lib/bookmarks/store";

function Panel() {
  const [theme, setTheme] = useState<"dark" | "bright">("dark");
  return (
    <OptionsPanel
      store={{} as BookmarkStore}
      onClose={() => undefined}
      mapTheme={theme}
      onMapThemeChange={setTheme}
    />
  );
}

describe("scelte da tastiera nelle opzioni", () => {
  it("le frecce cambiano il tema e spostano il focus alla scelta selezionata", () => {
    render(<Panel />);
    const dark = screen.getByRole("radio", { name: "Scura" });
    const bright = screen.getByRole("radio", { name: "Chiara" });
    dark.focus();
    fireEvent.keyDown(dark, { key: "ArrowRight" });
    expect(bright).toHaveFocus();
    expect(bright).toHaveAttribute("aria-checked", "true");
    expect(bright.tabIndex).toBe(0);
    expect(dark.tabIndex).toBe(-1);
    fireEvent.keyDown(bright, { key: "Home" });
    expect(dark).toHaveFocus();
    expect(dark).toHaveAttribute("aria-checked", "true");
  });
  it("Fine e freccia avanti selezionano e ciclano le modalità di importazione senza cancellare dati", () => {
    render(<Panel />);
    const add = screen.getByRole("radio", { name: "Aggiungi" });
    const replace = screen.getByRole("radio", { name: "Sostituisci" });
    add.focus();
    fireEvent.keyDown(add, { key: "End" });
    expect(replace).toHaveFocus();
    expect(replace).toHaveAttribute("aria-checked", "true");
    fireEvent.keyDown(replace, { key: "ArrowDown" });
    expect(add).toHaveFocus();
    expect(add).toHaveAttribute("aria-checked", "true");
  });
});
