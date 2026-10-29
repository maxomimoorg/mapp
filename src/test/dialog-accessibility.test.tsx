import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Overlay } from "@/components/overlay/Overlay";
import { SubDialog } from "@/components/bookmark/SubDialog";
import { __resetBackStack } from "@/lib/back-stack";

function Example() {
  const [open, setOpen] = useState(false);
  const [child, setChild] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Apri pannello</button>
      {open ? (
        <Overlay label="Genitore" onClose={() => setOpen(false)}>
          <button onClick={() => setChild(true)}>Apri dettagli</button>
          <button onClick={() => setOpen(false)}>Chiudi pannello</button>
          {child ? (
            <SubDialog title="Figlio" onClose={() => setChild(false)}>
              <button onClick={() => setChild(false)}>Chiudi dettagli</button>
            </SubDialog>
          ) : null}
        </Overlay>
      ) : null}
    </>
  );
}

afterEach(() => {
  cleanup();
  __resetBackStack();
});

describe("tastiera nei dialoghi", () => {
  it("Tab e Maiusc+Tab restano nel pannello e la chiusura restituisce il focus", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Apri pannello" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Genitore" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Tab" });
    const first = screen.getByRole("button", { name: "Apri dettagli" });
    const last = screen.getByRole("button", { name: "Chiudi pannello" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("Esc chiude solo il popup superiore e ripristina il focus nel genitore", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Apri pannello" }));
    const trigger = screen.getByRole("button", { name: "Apri dettagli" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Figlio" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Chiudi dettagli" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Figlio" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Genitore" })).toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("il focus esterno viene riportato nel dialogo aperto", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Apri pannello" });
    fireEvent.click(trigger);
    trigger.focus();
    expect(screen.getByRole("dialog", { name: "Genitore" })).toHaveFocus();
  });
});
