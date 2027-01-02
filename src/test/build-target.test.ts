import { describe, expect, it } from "vitest";
import { getBuildTarget } from "../../config/build-target";

describe("destinazioni della configurazione condivisa", () => {
  it("mantiene Lovable come destinazione normale", () => {
    expect(getBuildTarget("production")).toEqual({ target: "lovable", base: "/" });
    expect(getBuildTarget("development")).toEqual({ target: "lovable", base: "/" });
  });
  it("seleziona la modalità statica solo quando richiesta", () => {
    expect(getBuildTarget("static")).toEqual({ target: "static", base: "/" });
    expect(getBuildTarget("production", "static", "/mapp/")).toEqual({
      target: "static",
      base: "/mapp/",
    });
  });
  it("seleziona Cloudflare senza cambiare il sorgente", () => {
    expect(getBuildTarget("cloudflare")).toEqual({ target: "cloudflare", base: "/" });
  });
  it("GITHUB_PAGES=1 seleziona la build statica sotto /mapp/", () => {
    expect(getBuildTarget("production", undefined, undefined, "1")).toEqual({
      target: "static",
      base: "/mapp/",
    });
    expect(getBuildTarget("static", undefined, "/", "1").base).toBe("/mapp/");
  });
  it("senza il flag GitHub la build Cloudflare Pages rimane alla radice", () => {
    expect(getBuildTarget("static", undefined, undefined, "0")).toEqual({
      target: "static",
      base: "/",
    });
  });
  it("rifiuta destinazioni e percorsi ambigui invece di generare link rotti", () => {
    expect(() => getBuildTarget("production", "unknown")).toThrow();
    for (const base of ["mapp", "/mapp", "//host/", "/a/../", "/a/?x/"]) {
      expect(() => getBuildTarget("static", undefined, base)).toThrow();
    }
    expect(() => getBuildTarget("production", undefined, "/mapp/")).toThrow();
  });
});
