import { describe, expect, it } from "vitest";
import { getBuildTarget } from "../../config/build-target";

describe("destinazioni della configurazione condivisa", () => {
  it("mantiene Lovable come destinazione normale", () => {
    expect(getBuildTarget("production")).toEqual({ target: "lovable", base: "/" });
    expect(getBuildTarget("development")).toEqual({ target: "lovable", base: "/" });
  });
  it("seleziona la modalità statica solo quando richiesta", () => {
    expect(getBuildTarget("static")).toEqual({ target: "static", base: "/" });
    expect(getBuildTarget("production", "static", "/polimapp/")).toEqual({
      target: "static",
      base: "/polimapp/",
    });
  });
  it("seleziona Cloudflare senza cambiare il sorgente", () => {
    expect(getBuildTarget("cloudflare")).toEqual({ target: "cloudflare", base: "/" });
  });
  it("rifiuta destinazioni e percorsi ambigui invece di generare link rotti", () => {
    expect(() => getBuildTarget("production", "unknown")).toThrow();
    for (const base of ["polimapp", "/polimapp", "//host/", "/a/../", "/a/?x/"]) {
      expect(() => getBuildTarget("static", undefined, base)).toThrow();
    }
    expect(() => getBuildTarget("production", undefined, "/polimapp/")).toThrow();
  });
});
