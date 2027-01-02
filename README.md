# PoliMapP

Una mappa personale per conservare luoghi, foto, note, categorie e tag. Segnalibri e foto restano nel browser del dispositivo, in IndexedDB: non serve un account né un servizio remoto per salvarli. La cartografia dettagliata e la ricerca di indirizzi richiedono invece richieste a servizi esterni; la base mondiale essenziale è inclusa nell'app. Coordinate, Plus Code e URL completi sono interpretati localmente anche offline; i link corti non vengono espansi da un server. La ricerca invia il testo digitato a Photon e, se necessario, Nominatim, anche se si sta cercando il nome di un segnalibro: conservazione locale non significa assenza di richieste online.

## Avvio

In [Lovable](https://lovable.dev) si lavora nell'anteprima del progetto. Per lavorare sul proprio computer, installare Node.js 22 e Bun, aprire la cartella del repository e usare:

```sh
bun install --frozen-lockfile
bun run dev
```

## Compilazione e pubblicazione

Un solo sorgente e una sola configurazione scelgono la destinazione richiesta. Una **build** è la trasformazione del sorgente nei file da pubblicare; non modifica segnalibri, foto o documentazione.

| Destinazione | Comando | File da pubblicare |
| --- | --- | --- |
| Lovable | `bun run build` (automatico nella piattaforma) | Gestiti da Lovable |
| Cloudflare Workers, fuori da Lovable | `bun run build:cloudflare` | Output Nitro, con configurazione Wrangler generata |
| Qualsiasi host statico, alla radice | `bun run build:static` | Solo `dist/client/` |
| GitHub Pages sotto `/mapp/` | `GITHUB_PAGES=1 bun run build:static` | Solo `dist/client/` |

L'output statico contiene `index.html`, gli script, gli stili, le icone e la base cartografica: non necessita di un server applicativo. Servirlo via HTTP per prove locali e via HTTPS per installazione, GPS e service worker; aprire `index.html` con `file://` non è supportato. L'app ha una sola pagina: indirizzi come `/?panel=filter` non richiedono riscritture verso pagine interne. Eventuali nuove pagine richiederanno una revisione dei fallback dell'host.

Il sorgente autorevole è [maxomimoorg/mapp](https://github.com/maxomimoorg/mapp), branch `beta` (importato dal commit `595fcd08a694869cc156d2c99bf85e2cb20daad8`); `main` è stato eliminato. Il sync/export incrementale su `beta` è gestito personalmente dal proprietario: nessun push automatico.

Il workflow `static.yml` pubblica su GitHub Pages dal branch `beta` (o manualmente con `workflow_dispatch`), con `GITHUB_PAGES=1`: URL https://maxomimoorg.github.io/mapp/. Senza flag, la build statica conserva `/` per Cloudflare Pages: URL https://polimapp.pages.dev/, branch `flare`. Il workflow manuale `sanitize-branch.yml` prepara un archivio di sorgenti per build esterni senza dipendenze proprietarie, senza riscrivere o pubblicare branch; il proprietario lo esporta su `flare`. La configurazione e gli entry point dell’editor restano intatti su `beta`. Il workflow `verify.yml` controlla anche gli output statici alla radice e sotto un sottopercorso, e la compilazione Cloudflare. Su Cloudflare Pages usare `bun run build:static` e indicare `dist/client` come cartella pubblica. Per Workers, compilare e distribuire l'output Nitro con Wrangler: non caricare solo `dist/client` come se fosse un Worker.

Le icone sono i file statici già inclusi in `public/`: nessun master `src/logo.png` o script di generazione richiesto. Il service worker usa percorsi relativi allo scope e precache di shell, chunk differiti e GeoJSON; non si registra in sviluppo o dentro iframe. Aggiorna solo le proprie cache dello stesso scope, senza cancellare cache HTTP, segnalibri, foto o impostazioni. Le importazioni restano soggette alle conferme e validazioni esistenti.

Cambiare dominio non trasferisce i dati: ogni origine (protocollo, dominio e porta) conserva il proprio database locale. Un diverso sottopercorso della stessa origine può invece condividere il database. Prima di cambiare indirizzo, esportare un backup.

## Backup

L'unico backup applicativo è **XLSX**, con dati e foto standard ancorate. Gli archivi ZIP e le immagini Excel 365 “in cella” non sono supportati. Le regole dei tag con virgole e i limiti dei file sono nella [guida alla compatibilità XLSX](docs/xlsx-compatibilita.md).

## Controlli di qualità

```sh
bun run lint:check     # Nessun errore o avviso ESLint
bun run format:check   # Formattazione del sorgente e del service worker
bun run typecheck      # Controllo TypeScript con tsgo
bun run test           # Suite automatica completa
bun run build          # Produzione (in Lovable viene eseguita automaticamente)
```

## Approfondimenti

- [Guida all'architettura e al codice](docs/arc.md): spiegazioni didattiche dei meccanismi interni, mantenute qui senza duplicarle nel README.
- [Roadmap](roadmap.md): attività e verifiche ancora aperte.

Le prove sul provider scelto restano distinte dai controlli automatici: una compilazione riuscita non certifica da sola installazione e funzionamento offline su quell'host.
