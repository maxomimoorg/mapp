import { defineConfig } from "vite";
import { getBuildTarget } from "./config/build-target";

// Una sola configurazione; ogni ramo carica solo i plugin della sua destinazione.
export default defineConfig(async (env) => {
  const { target, base } = getBuildTarget(
    env.mode,
    process.env["APP_TARGET"],
    process.env["APP_BASE_PATH"],
    process.env["GITHUB_PAGES"],
  );
  if (target === "lovable") {
    // Il preset include già React, Tailwind, TanStack e Nitro: non duplicarli.
    const { defineConfig: lovableConfig } = await import("@lovable.dev/vite-tanstack-config");
    return lovableConfig({ tanstackStart: { server: { entry: "server" } } })(env);
  }

  const [{ tanstackStart }, { default: react }, { default: tailwindcss }, { default: paths }] =
    await Promise.all([
      import("@tanstack/react-start/plugin/vite"),
      import("@vitejs/plugin-react"),
      import("@tailwindcss/vite"),
      import("vite-tsconfig-paths"),
    ]);
  const deployPlugins =
    target === "cloudflare" && env.command === "build"
      ? [
          (await import("nitro/vite")).nitro({
            preset: "cloudflare-module",
            compatibilityDate: "2026-10-28",
            baseURL: base,
            cloudflare: { deployConfig: true, nodeCompat: true },
          }),
        ]
      : [];

  return {
    base,
    plugins: [
      tanstackStart({
        server: { entry: "server" },
        router: { basepath: base },
        ...(target === "static"
          ? {
              pages: [{ path: "/", prerender: { outputPath: "/index.html" } }],
              prerender: { enabled: true, autoStaticPathsDiscovery: false, concurrency: 2 },
            }
          : {}),
      }),
      react(),
      tailwindcss(),
      paths({ projects: ["./tsconfig.json"] }),
      ...deployPlugins,
    ],
    optimizeDeps: { include: ["maplibre-gl", "@maplibre/maplibre-gl-leaflet"] },
  };
});
