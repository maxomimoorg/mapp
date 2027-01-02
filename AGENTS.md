<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- PoliMapP is client-first on TanStack Start: browser-only libraries (Leaflet, IndexedDB) load behind `<ClientOnly>` + lazy import, because SSR evaluates imports.
- Only `src/components/ui/button.tsx` is kept from shadcn; add others only when actually imported, to keep the bundle small.
- Restructuring follows `docs/arc.md`, updated at the end of each step, as the single project guide.
