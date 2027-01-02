import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

/** Only the generated output is modified; source and user storage are never touched. */
export async function offlineShell() {
  const root = resolve("dist/client");
  const entries = await readdir(resolve(root, "assets"), {
    recursive: true,
    withFileTypes: true,
  });
  const assets = entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      `assets/${resolve(entry.parentPath, entry.name).slice(resolve(root, "assets").length + 1)}`.replaceAll(
        "\\",
        "/",
      ),
    )
    .sort();
  const hash = createHash("sha256");
  hash.update(await readFile(resolve(root, "index.html")));
  const source = await readFile(resolve(root, "sw.js"), "utf8");
  hash.update(source);
  for (const asset of assets) hash.update(await readFile(resolve(root, asset)));
  const output = source
    .replace('const VERSION = "v3";', `const VERSION = "${hash.digest("hex").slice(0, 16)}";`)
    .replace("const BUILD_ASSETS = [];", `const BUILD_ASSETS = ${JSON.stringify(assets)};`);
  await writeFile(resolve(root, "sw.js"), output);
}
