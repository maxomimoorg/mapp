import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const worker = readFileSync("public/sw.js", "utf8");

function setup(scope: string) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const added: string[] = [];
  const deleted: string[] = [];
  const prefix = `mapp-shell-${encodeURIComponent(scope)}-`;
  const cache = {
    addAll: async (urls: string[]) => added.push(...urls),
    match: async (url: string | Request) =>
      (typeof url === "string" ? url : url.url) === scope
        ? new Response("offline shell")
        : undefined,
  };
  runInNewContext(worker, {
    URL,
    Response,
    self: {
      registration: { scope },
      location: { origin: new URL(scope).origin },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
      addEventListener: (name: string, callback: (event: unknown) => void) => {
        listeners[name] = callback;
      },
    },
    caches: {
      open: async () => cache,
      keys: async () => [prefix + "old", "unrelated-cache", "mapp-shell-other-scope-v3"],
      delete: async (name: string) => deleted.push(name),
    },
    fetch: async () => {
      throw new Error("offline");
    },
  });
  const lifetime = async (name: string) => {
    let done: Promise<unknown> | undefined;
    listeners[name]?.({ waitUntil: (promise: Promise<unknown>) => (done = promise) });
    await done;
  };
  return { listeners, lifetime, added, deleted, prefix };
}

describe("service worker scope-relative e dati locali", () => {
  for (const base of ["/", "/mapp/"]) {
    it(`precache di shell, icone e Natural Earth sotto ${base}`, async () => {
      const scope = `https://example.test${base}`;
      const state = setup(scope);
      await state.lifetime("install");
      expect(state.added).toContain(scope);
      expect(state.added).toContain(scope + "geo/ne_110m_land.geojson");
      expect(state.added).toContain(scope + "icons/icon-512.png");
      expect(state.added.every((url) => url.startsWith(scope))).toBe(true);
    });
    it(`riapre la shell offline con parametri sotto ${base}`, async () => {
      const scope = `https://example.test${base}`;
      const state = setup(scope);
      let response: Promise<Response> | undefined;
      state.listeners["fetch"]?.({
        request: { method: "GET", url: scope + "?panel=filter", mode: "navigate" },
        respondWith: (promise: Promise<Response>) => (response = promise),
      });
      expect(await (await response)?.text()).toBe("offline shell");
    });
  }
  it("ritira solo le cache della shell dello stesso scope", async () => {
    const state = setup("https://example.test/mapp/");
    await state.lifetime("activate");
    expect(state.deleted).toEqual([state.prefix + "old"]);
  });
  it("non intercetta risorse fuori scope o provider online", () => {
    const state = setup("https://example.test/mapp/");
    for (const url of ["https://example.test/other.js", "https://tiles.openfreemap.org/style"]) {
      let intercepted = false;
      state.listeners["fetch"]?.({
        request: { method: "GET", url },
        respondWith: () => (intercepted = true),
      });
      expect(intercepted).toBe(false);
    }
  });
});
