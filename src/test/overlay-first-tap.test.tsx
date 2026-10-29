// Fase 1 — il pannello deve rispondere al primo gesto, anche se compare
// mentre un dito/tasto è ancora premuto (pressione prolungata sulla mappa).
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Overlay } from "@/components/overlay/Overlay";
import { __resetGestureGuard } from "@/lib/gesture-guard";

function gesture(type: string) {
  return new Event(type, { bubbles: true, cancelable: true });
}

afterEach(() => {
  cleanup();
  __resetGestureGuard();
  window.dispatchEvent(gesture("pointerup"));
});

describe("primo gesto nei pannelli", () => {
  it("pannello aperto durante un gesto: il click di apertura non attiva nulla, il primo gesto nuovo sì", () => {
    window.dispatchEvent(gesture("pointerdown")); // dito/tasto ancora premuto
    const onControllo = vi.fn();
    render(
      <Overlay onClose={() => undefined}>
        <button type="button" onClick={onControllo}>
          controllo
        </button>
      </Overlay>,
    );
    window.dispatchEvent(gesture("pointerup")); // rilascio del gesto di apertura

    // il "click fantasma" generato dal rilascio del gesto di apertura: fermato
    fireEvent.click(screen.getByRole("button", { name: "controllo" }));
    expect(onControllo).not.toHaveBeenCalled();

    // primo gesto nuovo dell'utente: il pointerdown toglie la protezione
    window.dispatchEvent(gesture("pointerdown"));
    window.dispatchEvent(gesture("pointerup"));
    fireEvent.click(screen.getByRole("button", { name: "controllo" }));
    expect(onControllo).toHaveBeenCalledTimes(1);
  });

  it("pannello aperto con un click normale: nessuna protezione attiva", () => {
    const onControllo = vi.fn();
    render(
      <Overlay onClose={() => undefined}>
        <button type="button" onClick={onControllo}>
          controllo
        </button>
      </Overlay>,
    );
    fireEvent.click(screen.getByRole("button", { name: "controllo" }));
    expect(onControllo).toHaveBeenCalledTimes(1);
  });
});
