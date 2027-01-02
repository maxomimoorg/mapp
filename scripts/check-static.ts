import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { getBuildTarget } from "../config/build-target";

const { base } = getBuildTarget(
  "static",
  "static",
  process.env["APP_BASE_PATH"],
  process.env["GITHUB_PAGES"],
);
const root = resolve("dist/client");
for (const file of [
  "index.html",
  "sw.js",
  "manifest.webmanifest",
  "favicon.png",
  "favicon.ico",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "geo/ne_110m_land.geojson",
  "geo/ne_110m_lakes.geojson",
  "geo/ne_110m_admin_0_boundary_lines_land.geojson",
  "geo/ne_110m_populated_places_simple.geojson",
]) {
  if (!existsSync(resolve(root, file))) throw new Error(`Output statico incompleto: ${file}`);
}
const html = readFileSync(resolve(root, "index.html"), "utf8");
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
let scripts = 0;
for (const ref of refs) {
  if (!ref || !ref.startsWith("/") || ref.startsWith("//")) continue;
  if (!ref.startsWith(base)) throw new Error(`Percorso fuori dalla base ${base}: ${ref}`);
  const file = ref.slice(base.length).split(/[?#]/)[0];
  if (!file) continue;
  if (!existsSync(resolve(root, file))) throw new Error(`Risorsa HTML mancante: ${ref}`);
  if (file.endsWith(".js")) scripts++;
}
if (!scripts) throw new Error("La pagina statica non carica gli script dell'app.");
console.log(`Output statico completo, percorsi verificati per ${base}`);
