# PoliMapP

Una mappa personale per conservare luoghi, foto, note, categorie e tag. Segnalibri e foto restano nel browser del dispositivo, in IndexedDB: non serve un account né un servizio remoto per salvarli. La cartografia dettagliata e la ricerca di indirizzi richiedono invece richieste a servizi esterni; la base mondiale essenziale è inclusa nell'app. La ricerca invia il testo digitato a Photon e, se necessario, Nominatim, anche se si sta cercando il nome di un segnalibro: conservazione locale non significa assenza di richieste online.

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
| GitHub Pages sotto `/polimapp/` | `APP_BASE_PATH=/polimapp/ bun run build:static` | Solo `dist/client/` |

L'output statico contiene `index.html`, gli script, gli stili, le icone e la base cartografica: non necessita di un server applicativo. Servirlo via HTTP per prove locali e via HTTPS per installazione, GPS e service worker; aprire `index.html` con `file://` non è supportato. L'app ha una sola pagina: indirizzi come `/?panel=filter` non richiedono riscritture verso pagine interne. Eventuali nuove pagine richiederanno una revisione dei fallback dell'host.

Il workflow `static.yml` pubblica su GitHub Pages dal branch `main`, senza riscrivere sorgenti o creare un branch “ripulito”. Il workflow `verify.yml` controlla anche gli output statici alla radice e sotto un sottopercorso, e la compilazione Cloudflare. Su Cloudflare Pages usare `bun run build:static` e indicare `dist/client` come cartella pubblica. Per Workers, compilare e distribuire l'output Nitro con Wrangler: non caricare solo `dist/client` come se fosse un Worker.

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
