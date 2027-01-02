export type BuildTarget = "lovable" | "static" | "cloudflare";

/** Pure configuration: shared by Vite and tests, never reads the environment itself. */
export function getBuildTarget(
  mode: string,
  target?: string,
  basePath?: string,
  githubPages?: string,
) {
  const pages = githubPages === "1";
  const selected = pages
    ? "static"
    : target || (mode === "static" || mode === "cloudflare" ? mode : "lovable");
  if (selected !== "lovable" && selected !== "static" && selected !== "cloudflare") {
    throw new Error(`APP_TARGET non valido: ${selected}`);
  }
  const base = pages ? "/mapp/" : basePath || "/";
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) {
    throw new Error("APP_BASE_PATH deve essere / oppure un percorso come /mapp/.");
  }
  if (selected === "lovable" && base !== "/") {
    throw new Error("Usare APP_BASE_PATH solo per le destinazioni static e cloudflare.");
  }
  return { target: selected as BuildTarget, base };
}
