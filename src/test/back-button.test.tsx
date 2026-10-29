// Test del tasto Indietro: simuliamo la cronologia del browser con jsdom.
import { act, render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SubDialog } from "@/components/bookmark/SubDialog";
import { __resetBackStack, layerCount, useBackLayer } from "@/lib/back-stack";

/** Aspetta che microtask e popstate asincroni siano stati elaborati. */
async function settle() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

/** Preme Indietro e attende il popstate. */
async function pressBack() {
  window.history.back();
  await settle();
}

/** Pannello genitore con un dialogo annidato, come editor + popup Note. */
function Parent() {
  const [open, setOpen] = useState(true);
  const [child, setChild] = useState(false);
  useBackLayer(open, () => setOpen(false));
  if (!open) return <p>chiuso</p>;
  return (
    <div>
      <p>genitore</p>
      <button onClick={() => setChild(true)}>apri figlio</button>
      <button onClick={() => setOpen(false)}>chiudi genitore</button>
      {child ? (
        <SubDialog onClose={() => setChild(false)}>
          <p>figlio</p>
          <button onClick={() => setChild(false)}>chiudi figlio</button>
        </SubDialog>
      ) : null}
    </div>
  );
}

describe("tasto Indietro", () => {
  let startLength = 0;
  beforeEach(() => {
    __resetBackStack();
    // Ogni test parte da una voce "pulita", come la mappa appena aperta.
    window.history.replaceState(null, "");
    startLength = window.history.length;
  });
  afterEach(() => __resetBackStack());

  it("con un popup: Indietro chiude quel popup", async () => {
    render(<Parent />);
    await settle();
    expect(window.history.length).toBe(startLength + 1);
    await pressBack();
    expect(screen.getByText("chiuso")).toBeInTheDocument();
    expect(layerCount()).toBe(0);
  });

  it("dialogo annidato: chiude solo il più recente e lascia il genitore", async () => {
    render(<Parent />);
    await settle();
    fireEvent.click(screen.getByText("apri figlio"));
    await settle();
    expect(screen.getByText("figlio")).toBeInTheDocument();
    await pressBack();
    expect(screen.queryByText("figlio")).toBeNull();
    expect(screen.getByText("genitore")).toBeInTheDocument();
    expect(layerCount()).toBe(1);
  });

  it("chiusura da UI e poi Indietro: nessuna voce vecchia, nessuna doppia chiusura", async () => {
    render(<Parent />);
    await settle();
    fireEvent.click(screen.getByText("apri figlio"));
    await settle();
    fireEvent.click(screen.getByText("chiudi figlio")); // chiusura con il pulsante
    await settle();
    expect(screen.getByText("genitore")).toBeInTheDocument();
    expect(window.history.state?.__pmDepth).toBe(1); // la voce del figlio è stata tolta
    await pressBack(); // deve chiudere il genitore, non "consumare" la voce del figlio
    expect(screen.getByText("chiuso")).toBeInTheDocument();
    expect(layerCount()).toBe(0);
  });

  it("sulla mappa senza popup non resta nessuna voce extra (comportamento nativo)", async () => {
    render(<Parent />);
    await settle();
    fireEvent.click(screen.getByText("chiudi genitore"));
    await settle();
    expect(layerCount()).toBe(0);
    // Siamo tornati sulla voce di partenza: nessuna "sentinella" che blocchi Indietro.
    expect(window.history.state?.__pmDepth ?? 0).toBe(0);
  });
});
