import { getBuildTarget } from "../config/build-target";
import { offlineShell } from "../config/offline-shell";

// TanStack prerenders index.html after Vite closes its client bundle.
// Finalize the offline shell only after the complete build has returned.
const { target } = getBuildTarget(
  process.argv.includes("--static") ? "static" : "production",
  process.env["APP_TARGET"],
  process.env["APP_BASE_PATH"],
  process.env["GITHUB_PAGES"],
);
if (target === "static") await offlineShell();
