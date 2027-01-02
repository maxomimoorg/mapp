<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture rules
- PoliMapP is client-first on TanStack Start: browser-only libraries (Leaflet, IndexedDB) load behind `<ClientOnly>` + lazy import, because SSR evaluates imports.
- Main panels (search/filter/options/editor) are driven by `/` search params (`?panel`, `?edit`) so the router owns the Back button; `back-stack.ts` is only for nested small popups.
- Only `src/components/ui/button.tsx` is kept from shadcn; add others only when actually imported, to keep the bundle small.
- Restructuring follows `docs/arc.md`, updated at the end of each step, as the single project guide.
- XLSX tag parsing follows the selected column header: legacy TagList is newline-delimited; current Tag uses its Tag-sheet dictionary before splitting separators, so names survive import/export without a schema change.
- Store writes, replacement publication, photo staging, reload and photo collection share one queue; IndexedDB write batches explicitly abort on synchronous failures to prevent partial persistence.
- Editor photos are staged locally until the bookmark is saved; the editor releases abandoned pending IDs, while current and in-memory history references protect saved photos from collection.
- Notes are sanitized at XLSX parsing, merge, bookmark save and every HTML editor/display boundary; category colors use the shared HEX normalizer, and Leaflet icons are built with DOM APIs rather than interpolated HTML.
- Import validation is centralized in import-validation.ts; replacement rejects skipped invalid rows or unreadable photos before confirmation, while additive import retains valid-row recovery with an explicit summary.
- Quality checks use strict zero-warning ESLint, Prettier, the installed tsgo CLI and the full Vitest suite; keep generated routing and required TanStack bootstrap intact when removing unused scaffolding.
- Keep one target-aware Vite config: editor builds retain Lovable’s preset, src/server.ts, src/start.ts and bunfig.toml; explicit static modes use upstream plugins for a local-only runtime. GITHUB_PAGES=1 selects static /mapp/, while unflagged static builds use / for Cloudflare Pages. External sanitization happens only in sanitize-branch.yml and never pushes branches.
- Keep the existing scope-relative public/sw.js; static builds precache local hashed chunks through config/offline-shell.ts so first offline use includes lazy panels. Only matching scope caches can be retired; never clear browser HTTP caches or user IndexedDB/localStorage.
- Keep physical public icons and Natural Earth GeoJSON, Leaflet and keyless OpenFreeMap. Asset references use BASE_URL; preview detection uses development/iframe state, never platform hostnames.
- README is the concise Italian operating guide and links to docs/arc.md for architectural teaching; update documentation only when behavior changes, never during builds.
- Shared modal keyboard/focus behavior lives in dialog-accessibility.ts; only the top mounted dialog handles Escape/Tab and closing restores its trigger so nested popups do not close parent panels.
- Build configuration helpers belong in config/, not build/ (excluded by delivery tooling), so Vite, scripts and tests resolve the same tracked source.
- XLSX export reports structured photo progress separately from legacy row/import progress; packaging is indeterminate until writeBuffer resolves, with browser yields so progress can paint.
