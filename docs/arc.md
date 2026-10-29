# Guida Completa all'Architettura e al Codice di PoliMapP
*Un'analisi approfondita e didattica pensata per chi sta imparando a programmare.*

Per avvio, comandi e pubblicazione usare il [README](../README.md). Questa guida spiega i meccanismi interni: le build non la riscrivono e non è una copia del manuale operativo.

---

## 1. Cos'è PoliMapP e Qual è il Suo Scopo?

**PoliMapP** è un'applicazione web moderna (definita **PWA - Progressive Web App**) creata per salvare, organizzare e consultare i propri luoghi di interesse (chiamati **segnalibri** o *bookmark*) su una mappa interattiva.

Ciò che rende PoliMapP speciale rispetto ad app convenzionali come Google Maps o Apple Maps è la sua filosofia:
1. **Locale e Privata (Offline-First):** Tutti i tuoi dati (nomi dei luoghi, coordinate, categorie, foto scattate, note personali, tag e priorità) non vengono inviati a un server esterno o a un database cloud centrale. Vengono invece salvati direttamente all'interno della memoria del tuo browser (su computer, tablet o smartphone) tramite una tecnologia chiamata **IndexedDB**.
2. **Funzionamento Offline:** L'app include file cartografici essenziali del pianeta (in formato GeoJSON). Se ti trovi senza connessione a Internet in mezzo alla natura o all'estero, la mappa mondiale di base funziona comunque! Quando invece c'è connessione, si collega a cartografie vettoriali dettagliate e veloci fornite da **OpenFreeMap** (basate sui dati liberi di OpenStreetMap).
3. **Backup Completo e Portabile:** Poiché i dati risiedono nel tuo browser, puoi esportare un file **Excel (XLSX)** con dati, categorie, tag e foto standard ancorate. È l'unico backup applicativo supportato; immagini Excel 365 “in cella” e archivi ZIP non sono accettati. Se cambi telefono o computer, puoi reimportarlo.
4. **Esperienza Simile a un'App Nativa:** Supporta gesti touch avanzati (pressione prolungata per creare un punto, trascinamento per spostarlo), ha una barra di ricerca intelligente che comprende coordinate in qualsiasi formato e gestisce il tasto "Indietro" di Android in modo fluido.

---

## 2. Tecnologie e Concetti Chiave Spiegati Semplice

Se stai imparando a programmare, ecco i concetti e gli strumenti fondamentali su cui poggia l'intera applicazione:

### 2.1 Linguaggi e Strumenti Base
* **TypeScript:** È una versione avanzata di JavaScript. Nel JavaScript normale puoi facilmente fare errori come scrivere `bookmark.titol` invece di `bookmark.title` senza che il computer ti avvisi prima dell'esecuzione. TypeScript aggiunge i "tipi": definisce le regole esatte su che forma deve avere ogni oggetto (ad esempio: "un segnalibro DEVE avere una latitudine numerica e un nome testuale"). Se sbagli a scrivere, il compilatore ti avverte subito.
* **React 19:** Una delle librerie più popolari al mondo per creare interfacce web. In React, l'interfaccia viene scomposta in mattoncini riutilizzabili chiamati **Componenti** (come un bottone, una finestra di dialogo, una mappa). Ogni componente può avere uno **Stato** (*State*): quando lo stato cambia (ad esempio aggiungi un segnalibro), React ricalcola e ridisegna automaticamente solo la parte di schermo interessata.
* **Vite:** È il motore di sviluppo (*build tool*). Rende l'avvio del codice e l'aggiornamento a schermo istantaneo mentre programmi.
* **Tailwind CSS v4:** Un sistema per dare stile (colori, margini, animazioni, layout) scrivendo brevi classi direttamente nell'HTML/JSX (es. `flex items-center text-sm bg-black text-white`).

### 2.2 Routing e PWA
* **TanStack Router / TanStack Start:** Gestisce le "pagine" e gli indirizzi dell'applicazione. In questo progetto, l'app è strutturata principalmente come una *Single Page Application*, dove tutta l'esperienza viva risiede sulla schermata principale `/`.
* **PWA (Progressive Web App) & Service Worker (`sw.js`):** Un Service Worker è uno script che gira in background nel browser, separato dalla pagina web. Intercetta le richieste di rete: se sei offline, risponde servendo i file salvati nella cache del dispositivo. Il file `manifest.webmanifest` permette di premere "Installa app" su smartphone e averla come icona sulla schermata iniziale.

### 2.3 Mappa e Dati Geografici
* **Leaflet & MapLibre GL:** Sono librerie per visualizzare mappe interattive (zoom, pan, marker, livelli vettoriali).
* **GeoJSON:** Uno standard universale per descrivere elementi geografici (punti, linee di confine, laghi, continenti) usando il formato JSON.

### 2.4 Persistenza Dati
* **IndexedDB:** È un vero e proprio database incorporato all'interno del browser web. A differenza del semplice `localStorage` (che può salvare solo stringhe di testo brevi), IndexedDB può memorizzare enormi quantità di dati strutturati e file binari pesanti, come le immagini scattate con la fotocamera (**Blob**).
* **idb:** Una piccola libreria che semplifica l'uso di IndexedDB tramite le moderne `Promise` e `async/await`.

---

## 3. Architettura Generale e Flusso dei Dati

Come interagiscono i vari pezzi dell'applicazione?

```
[ Utente / Touch / Schermo ]
             │
             ▼
      [ MapApp.tsx ] ◄── (Coordina i pannelli overlay e lo stato globale)
      ┌──────┴────────────────────────────────────────┐
      │                                               │
      ▼                                               ▼
[ MapView.tsx ] (Leaflet/MapLibre)           [ Dialogs & Panels ]
 - Marker grafici                              - BookmarkEditor (modifica luogo)
 - Offline Natural Earth GeoJSON               - SearchPanel (cerca posti/coordinate)
 - Online OpenFreeMap tiles                    - FilterPanel (filtra per categoria/tag)
 - Riconoscimento gesti touch/mouse            - OptionsPanel (import/export XLSX)
      │                                               │
      └───────────────────────┬───────────────────────┘
                              ▼
                   [ useBookmarkStore ] (store.tsx)
                     - Stato React (bookmarks, categories, tags, macros)
                     - Cronologia Undo / Redo (annulla/ripristina)
                     - URL blob delle foto in memoria
                              │
                              ▼
                     [ IndexedDB ] (db.ts)
                     - Tabella "bookmarks"
                     - Tabella "categories"
                     - Tabella "tags"
                     - Tabella "macros"
                     - Tabella "photos" (immagini binarie)
```

1. **Avvio:** Quando l'utente apre l'app, `Index` (`src/routes/index.tsx`) monta il componente principale `MapApp`.
2. **Inizializzazione Dati:** L'hook `useBookmarkStore` interpella `db.ts`, apre il database IndexedDB `mappa-segnalibri` e carica in memoria tutti i segnalibri, le categorie, le macro e i tag esistenti. Genera al volo gli URL locali per visualizzare le foto salvate.
3. **Inizializzazione Mappa:** `MapView.tsx` avvia la mappa Leaflet. Se il dispositivo ha connessione, aggancia lo stile vettoriale online OpenFreeMap; se il dispositivo è offline, carica i GeoJSON locali di Natural Earth dalla cartella `public/geo/`.
4. **Interazione:** Quando l'utente tiene premuto sullo schermo (long-press), scatta un evento gestito da `gestures.ts` che dice a `MapApp` di aprire `BookmarkEditor.tsx` con le coordinate toccate.
5. **Salvataggio & Undo/Redo:** Quando un segnalibro viene salvato o eliminato, l'azione passa per `store.commit()`. La situazione precedente viene archiviata nella cronologia (`past`), permettendo all'utente di premere in qualunque momento il pulsante **Annulla (Undo)** per tornare indietro nel tempo.

---

## 4. Analisi Dettagliata File per File

Ecco la spiegazione minuziosa di ciascun file sorgente dell'applicazione, suddiviso per cartella tematica.

---

### 4.1 Radice del Progetto e Configurazione

#### `package.json`
* **Ruolo:** È la "carta d'identità" del progetto Node.js.
* **Cosa contiene:**
  * L'elenco di tutte le librerie esterne necessarie (*dependencies* come React, Leaflet, ExcelJS, fflate, idb, Lucide Icons, Zod).
  * Gli strumenti di sviluppo (*devDependencies* come Vite, Vitest, TypeScript, ESLint).
  * Gli script da lanciare da riga di comando: `npm run dev` (avvia il server locale di prova), `npm run build` (compila l'app per la produzione), `npm run test` (esegue i test automatici).

#### `vite.config.ts`
* **Ruolo:** File di configurazione per Vite, il compilatore del codice sorgente.
* **Funzioni chiave:** Configura il supporto per React, il plugin per Tailwind CSS e la risoluzione dei percorsi abbreviati (come l'alias `@/` che punta direttamente alla cartella `src/`).

#### `vitest.config.ts`
* **Ruolo:** Configura l'ambiente per eseguire i test automatici con Vitest, simulando un browser virtuale tramite `jsdom`.

#### `public/sw.js` (Service Worker)
* **Ruolo:** Rende l'applicazione una vera PWA funzionante offline.
* **Cosa fa:** Intercetta gli eventi `fetch` del browser. Se una risorsa (HTML, CSS, icone, file GeoJSON) è già stata memorizzata nella cache locale durante una visita precedente, la serve istantaneamente dal dispositivo senza fallire quando manca Internet.

#### `public/manifest.webmanifest`
* **Ruolo:** File JSON standard per PWA.
* **Cosa fa:** Istruisce il sistema operativo (Android, iOS, Windows) su come installare l'app: nome (`PoliMapP`), colori del tema, modalità di visualizzazione a schermo intero (`standalone`), e puntatori alle icone ad alta risoluzione (`icon-192.png`, `icon-512.png`).

---

### 4.2 Punto di Ingresso e Routing (`src/routes/`)

#### `src/routes/__root.tsx`
* **Ruolo:** La rotta radice ("Root") di tutta l'applicazione.
* **Cosa fa:**
  * Definisce il documento in italiano e il contenitore delle pagine; non usa provider per dati remoti.
  * Definisce `ErrorComponent`: una schermata elegante di recupero in caso di errore critico inaspettato nel codice.
  * Definisce `NotFoundComponent`: la schermata 404 mostrata se si visita un indirizzo inesistente.
  * Include il collegamento al file CSS generale (`styles.css`).

#### `src/routes/index.tsx`
* **Ruolo:** La pagina principale dell'applicazione (percorso `/`).
* **Cosa fa:**
  * Imposta i metadati HTML della pagina (titolo, descrizione per i motori di ricerca, Open Graph per le anteprime social, link al manifest PWA).
  * Utilizza `React.lazy` e `<ClientOnly>`: poiché le librerie cartografiche come Leaflet hanno bisogno dell'oggetto `window` del browser per funzionare, questo file si assicura che il componente pesante `MapApp` venga caricato solo sul client (nel browser dell'utente) e non durante eventuali fasi di server-side rendering.

---

### 4.3 Il Cuore dell'Interfaccia: `src/components/MapApp.tsx`

* **Ruolo:** È il "direttore d'orchestra" dell'intera interfaccia utente.
* **Cosa fa nel dettaglio:**
  1. **Inizializza lo stato:** Usa `useBookmarkStore` per accedere a tutti i segnalibri e alle funzioni di salvataggio.
  2. **Gestisce i pannelli sovrapposti:** Decide quale pannello mostrare tramite la variabile di stato `panel`:
     * `"search"`: apre `SearchPanel`.
     * `"filter"`: apre `FilterPanel`.
     * `"options"`: apre `OptionsPanel`.
     * `null`: nessun pannello aperto, la mappa è visibile a tutto schermo.
  3. **Gestisce l'Editor Segnalibro:** Tiene traccia del segnalibro correntemente aperto o creato (`activeBookmark` e `isNewBookmark`). Se l'utente clicca su un marker o tiene premuto sulla mappa, apre `BookmarkEditor`.
  4. **Pulsanti di Annulla/Ripristina (Undo/Redo):** Mostra a schermo i pulsanti con le frecce per annullare l'ultima modifica (`store.undo()`) o ripristinarla (`store.redo()`), disabilitandoli in modo intelligente quando non ci sono azioni da annullare.
  5. **Filtri applicati:** Mantiene lo stato dei filtri attivi (`FilterState`), salvandoli automaticamente in `localStorage` così che al riavvio dell'app l'utente ritrovi le sue preferenze.
  6. **Contenitore responsive `Overlay`:** Su computer desktop visualizza i pannelli come finestre galleggianti traslucide; su smartphone le trasforma in comodi fogli a comparsa dal basso (*bottom sheet*), ottimizzati per l'uso a una mano.

---

### 4.4 Modello Dati e Database Locale (`src/lib/bookmarks/`)

#### `src/lib/bookmarks/types.ts`
* **Ruolo:** Il dizionario dei tipi TypeScript. Definisce la struttura precisa di tutti i dati usati nell'app.
* **Entità principali definite:**
  * `Macro`: un raggruppamento di categorie di livello superiore (es. "Viaggi", "Lavoro"), con `id`, `name`, ed `emoji`.
  * `Category`: una categoria per i luoghi (es. "Ristoranti", "Monumenti"), con `id`, `name`, `color` (esadecimale), `emoji` e il collegamento opzionale `macroId`.
  * `Tag`: un'etichetta trasversale (es. "Preferiti", "Economico", "Da visitare").
  * `Bookmark`: il segnalibro vero e proprio. Contiene `id`, `name`, coordinate `lat` e `lng`, `categoryId`, `notes` (testo formattato), `priority` (numero da 0 a 100), array di `tags`, `photoId` (riferimento all'immagine nel DB), `address`, `createdAt` e `updatedAt`.
  * `AppData`: l'oggetto contenitore che racchiude l'intero database locale.
* **Funzioni di migrazione:** Include `migrateBookmark`, `migrateCategory` e `migrateMacro`. Se l'utente importa un vecchio backup creato con versioni precedenti dell'app, queste funzioni convertono i vecchi dati nel nuovo formato senza crash o perdite.

#### `src/lib/bookmarks/db.ts`
* **Ruolo:** L'interfaccia a basso livello con IndexedDB del browser.
* **Funzioni chiave:**
  * `db()`: Inizializza o aggiorna il database `mappa-segnalibri` (alla versione 2). Crea cinque contenitori separati (*Object Store*): `bookmarks`, `categories`, `tags`, `macros` e `photos`.
  * `loadAll()`: Esegue una lettura asincrona parallela di tutte le tabelle tramite `Promise.all` e restituisce l'oggetto unificato `AppData`.
  * `putBookmark()`, `putCategory()`, `putTag()`, `putMacro()`: Salva o aggiorna un singolo record.
  * `deleteBookmark()`, `deleteCategory()`: Rimuove un record dal database.
  * `putPhoto(id, blob)` e `getPhoto(id)`: Salva o recupera l'immagine grezza (in formato binario `Blob`).
  * `applyDiff(prima, dopo)`: Scrive soltanto le differenze in una transazione atomica, anche per Annulla/Ripeti. `replaceAll` sostituisce dati e foto soltanto per il ripristino completo.

#### `src/lib/bookmarks/store.tsx`
* **Ruolo:** Il cuore della gestione dello stato in React.
* **Come funziona:**
  * Incapsula la logica in un hook personalizzato chiamato `useBookmarkStore()`.
  * Mantiene in memoria React lo stato reattivo: `data` (segnalibri, categorie, tag, macro), `photoUrls` (mappa di URL temporanei `blob:...` creati tramite `URL.createObjectURL` per mostrare le foto a video senza rileggere continuamente il disco), e le pile di cronologia `past` e `future`.
  * Implementa il pattern **Immutabile con Cronologia**: `commit(next)` accoda la scrittura su IndexedDB; solo dopo la conferma pubblica lo stato visivo e conserva la versione precedente in `past` (fino a 50 passaggi). Un errore lascia lo stato precedente intatto.
  * Fornisce le funzioni `undo()` e `redo()` per navigare nella storia delle modifiche.
  * Fornisce scorciatoie per creare o aggiornare elementi: `saveBookmark`, `deleteBookmark`, `saveCategory`, `deleteCategory`, `saveTag`, `deleteTag`, `saveMacro`, `deleteMacro`.

---

### 4.5 Mappa, Grafica e Riconoscimento Gesti (`src/components/map/`)

#### `src/components/map/MapView.tsx`
* **Ruolo:** Il componente visivo che disegna la mappa interattiva sullo schermo.
* **Cosa fa:**
  * Inizializza l'istanza di Leaflet attaccandola al contenitore HTML (`<div ref={containerRef}>`).
  * Assegna l'interfaccia `MapApi`: permette ad altri componenti (come la ricerca) di invocare `flyTo(lat, lng)` per far volare la mappa su un punto, mostrare uno spillo temporaneo o inquadrare tutti i segnalibri esistenti (`fitAll`).
  * **Rendering dei Marker:** Invece dei classici spilli statici di Leaflet, crea marker circolari personalizzati HTML (`L.divIcon`). Ogni cerchio mostra:
    * La foto ritagliata, oppure l'emoji della categoria, oppure un'icona generica.
    * Un anello colorato corrispondente al colore della categoria associata.
    * Dimensione e trasparenza variabili in base alla **priorità** del luogo (calcolata con `priorityStyle`).
  * **Anti-sovrapposizione intelligente:** Include un algoritmo matematico su griglia (`SIGNIFICANT_OVERLAP_RATIO`, `GRID_CELL_SIZE`): se molti segnalibri si trovano vicini tra loro a un certo livello di zoom, l'app calcola le distanze su schermo ed evita che i cerchi si coprano sgradevolmente a vicenda, ordinando i livelli di profondità (*z-index*) in base alla priorità.
  * Supporta il cambio di tema della mappa: scuro (*dark*) o chiaro (*bright*).

#### `src/components/map/layers/BasemapLayer.ts`
* **Ruolo:** Gestisce i livelli cartografici (la grafica del mondo sotto i marker) sia in modalità online che offline.
* **Come funziona:**
  * Definisce gli stili vettoriali online OpenFreeMap (`MAP_STYLES.dark` e `MAP_STYLES.bright`).
  * `addOfflineBase()`: Se la rete non è disponibile, carica i 4 file GeoJSON memorizzati localmente in `public/geo/` (linee di costa, confini nazionali, laghi e città principali del progetto Natural Earth) e li disegna tramite vettori Leaflet nei riquadri personalizzati `ne-base` e `ne-labels`.
  * `createOnlineController()`: Monitora lo stato di connessione e carica il controller MapLibre GL Leaflet. Se le tessere vettoriali online rispondono con successo, rimuove la cartografia offline per mostrare la mappa ad alta risoluzione senza consumo superfluo di memoria.

#### `src/components/map/gestures.ts`
* **Ruolo:** Traduttore dei gesti dell'utente (touch screen su smartphone e click del mouse su desktop).
* **Funzioni chiave:**
  * Riconosce la **Pressione Prolungata (Long Press)**: se l'utente tiene premuto il dito fermo sullo schermo per almeno 450 millisecondi (`LONG_PRESS_MS`), scatena l'evento per aggiungere un nuovo segnalibro in quel punto esatto.
  * Gestisce il **Drag & Drop (Trascina e rilascia)** dei marker: permette all'utente di premere a lungo su un cerchietto esistente e trascinarlo sulla mappa per aggiornarne la posizione geografica senza dover digitare coordinate a mano.
  * Distingue con tolleranza in pixel (`MOVE_TOLERANCE_PX`) se l'utente stava semplicemente scorrendo la mappa oppure voleva interagire con un elemento.

---

### 4.6 Editor dei Segnalibri e Finestre Ausiliarie (`src/components/bookmark/`)

#### `src/components/bookmark/BookmarkEditor.tsx`
* **Ruolo:** La schermata di dettaglio e modifica completa di un luogo.
* **Cosa permette di fare:**
  1. Rinominare il luogo (con modifica in linea immediata).
  2. Modificare o calcolare le coordinate e l'indirizzo. Permette di copiare il **Plus Code** o le coordinate negli appunti con un tocco.
  3. Modificare la **priorità** (uno slider intuitivo da 0 a 100 con gradiente di colore che va dal rosso all'arancione, giallo, verde e azzurro).
  4. Assegnare una categoria aprendo `CategoryDialog`.
  5. Assegnare tag multipli aprendo `TagDialog`.
  6. Scrivere note formattate aprendo `NotesDialog`.
  7. Caricare, sostituire, ritagliare o ingrandire la fotografia del luogo aprendo `PhotoEditor`.
  8. Eliminare il segnalibro con richiesta di conferma di sicurezza.

#### `src/components/bookmark/PhotoEditor.tsx`
* **Ruolo:** Un potente editor di ritaglio immagini integrato.
* **Come funziona:**
  * Quando l'utente seleziona una foto dalla galleria del telefono o dal computer, questo componente carica l'immagine in un elemento `<canvas>` HTML5.
  * Disegna una maschera circolare di anteprima. L'utente può trascinare l'immagine con il dito e regolarne lo zoom con uno slider per centrare perfettamente il monumento o il dettaglio desiderato.
  * Al salvataggio, il canvas esporta l'immagine ritagliata e ottimizzata a 256x256 pixel sotto forma di file binario compatto (`Blob`), pronto per essere salvato in IndexedDB.

#### `src/components/bookmark/BookmarkAvatar.tsx`
* **Ruolo:** Il componente che renderizza a schermo il cerchietto grafico del segnalibro nelle liste (nella ricerca o nell'editor). Mostra la foto con angoli arrotondati, l'emoji della categoria oppure un segnaposto elegante.

#### `src/components/bookmark/CategoryDialog.tsx`
* **Ruolo:** Finestra modale per selezionare, creare, modificare o cancellare le categorie.
* **Cosa permette di personalizzare per ogni categoria:**
  * Il nome testuale.
  * Il colore identificativo (tramite un selettore di colori).
  * L'emoji associata (es. 🍕 per i ristoranti, 🏨 per gli hotel).
  * L'assegnazione a una **Macro** (il macro-gruppo contenitore).

#### `src/components/bookmark/NotesDialog.tsx`
* **Ruolo:** Un editor di testo ricco (*rich text*) per appuntare impressioni, orari di apertura, codici o numeri utili.
* **Cosa fa:**
  * Utilizza un'area editabile (`contentEditable`) con pulsanti per applicare **Grassetto**, *Corsivo*, elenchi puntati e collegamenti ipertestuali (link web).
  * Quando si riapre in modalità lettura, trasforma i link in collegamenti cliccabili sicuri che si aprono in una nuova scheda.

#### `src/components/bookmark/TagDialog.tsx`
* **Ruolo:** Finestra di gestione della nuvola dei tag.
* **Cosa fa:** Mostra i tag ordinati alfabeticamente. Permette di selezionarne molteplici con un semplice tocco, aggiungerne di nuovi al volo o eliminarli/rinominarli tenendo premuto.

#### `src/components/bookmark/SubDialog.tsx`
* **Ruolo:** Componente generico e riutilizzabile per finestre di dialogo secondarie e conferme di cancellazione (`ConfirmDialog`).

---

### 4.7 I Pannelli Laterali e di Ricerca (`src/components/overlay/`)

#### `src/components/overlay/SearchPanel.tsx`
* **Ruolo:** La barra di ricerca unificata dell'app.
* **Come ragiona:**
  * Se l'utente digita del testo, cerca istantaneamente tra i segnalibri già salvati (per nome, indirizzo o note).
  * Se l'utente incolla delle coordinate geografiche (in qualsiasi formato) o un link di Google Maps, il sistema le interpreta localmente e propone di raggiungere direttamente quel punto sulla mappa.
  * Se c'è connessione internet e l'utente cerca una città o una via (es. "Colosseo, Roma"), contatta il servizio di geocodifica per trovare il luogo e permettere di creare un segnalibro lì.

#### `src/components/overlay/FilterPanel.tsx`
* **Ruolo:** Il pannello dei filtri visivi, con layout compatto in tre aree (dall'alto): Priorità, Macro/Categorie, Tag.
* **Cosa permette di filtrare sulla mappa:**
  * **Per Priorità (in alto):** Una sola riga contiene l'etichetta, i pulsanti `<` (gradiente rosso→giallo, "priorità minore di N%") e `>` (gradiente giallo→turchese, "maggiore di N%") e il valore N% colorato; sotto c'è lo slider della soglia.
  * **Per Macro e Categorie:** Ogni macro è un cassetto apri/chiudi: la checkbox nell'intestazione attiva/disattiva l'intera macro, la freccia apre o chiude l'elenco delle sue categorie. I cassetti sono aperti di default e quelli chiusi vengono ricordati in `localStorage`.
  * **Per Tag (in basso):** Mostra solo i luoghi con determinati tag.

#### `src/components/overlay/OptionsPanel.tsx`
* **Ruolo:** Il centro di controllo per impostazioni, tema e backup.
* **Cosa fa:**
  * Permette di alternare il tema grafico della mappa tra **Scuro** (Dark) e **Chiaro** (Bright).
  * Gestisce l'**Esportazione:** crea il file Excel (`.xlsx`) completo di dati e foto standard.
  * Gestisce l'**Importazione:** accetta file trascinati o selezionati. Permette di scegliere se unire i dati a quelli già presenti (*Modalità Aggiungi / Additiva*) oppure sovrascrivere tutto da zero (*Modalità Sostituisci*).
  * Mostra una barra di avanzamento e un riassunto finale dettagliato: quanti segnalibri sono stati importati, quanti erano duplicati, quante foto sono state ripristinate.

---

### 4.8 Logica Geografica, Formati e Calcoli (`src/lib/bookmarks/`)

#### `src/lib/bookmarks/parse-location.ts`
* **Ruolo:** Il "decodificatore universale" di posizioni geografiche.
* **Perché è importante:** Gli utenti possono copiare coordinate da fonti disparatissime. Questo file sa interpretare ed estrarre latitudine e longitudine da:
  1. **Coordinate decimali:** es. `41.9028, 12.4964`
  2. **Coordinate con punti cardinali:** es. `41.9028 N, 12.4964 E`
  3. **Gradi e Minuti (DM):** es. `41° 54.168' N, 12° 29.784' E`
  4. **Gradi, Minuti e Secondi (DMS):** es. `41° 54' 10" N, 12° 29' 47" E`
  5. **Open Location Code (Plus Code):** sia completi (es. `8FHJQMHF+RM`) che brevi con città allegata.
  6. **URL completi di Google Maps:** estrae automaticamente i valori `@lat,lng` contenuti nell'indirizzo web.

#### `src/lib/bookmarks/geocode.ts`
* **Ruolo:** Motore di ricerca geografico.
* **Cosa fa:** Prende l'input dell'utente; prima prova a decodificarlo come coordinate matematiche con `parse-location.ts`; se è una normale parola o indirizzo, effettua una chiamata di rete verso un provider di geocodifica (OpenStreetMap / Nominatim) per tradurre il testo in coordinate reali.

#### `src/lib/bookmarks/filter.ts`
* **Ruolo:** Logica pura per stabilire se un segnalibro rispetta i filtri attivi.
* **Funzione `matchesFilter(bookmark, filter, categoriesById)`:** Riceve un segnalibro e lo stato dei filtri. Restituisce `true` (visibile sulla mappa) o `false` (nascosto) verificando se la categoria, la macro, i tag o la soglia di priorità corrispondono alle scelte dell'utente.
* Salva e carica le impostazioni del filtro in `localStorage`.

#### `src/lib/bookmarks/priority.ts`
* **Ruolo:** Trasforma un numero astratto (priorità da 0 a 100) in proprietà visive concrete.
* **Funzioni:**
  * `priorityStyle(priority)`: Calcola l'opacità e la scala dimensionale del cerchio sulla mappa tramite interpolazione matematica. Un luogo con priorità 100 è grande e ben visibile, mentre uno con priorità 0 è piccolo e semitrasparente.
  * `priorityColor(priority)`: Restituisce il colore corrispondente nello spettro cromatico (Rosso -> Arancione -> Giallo -> Verde -> Ciano).

#### `src/lib/bookmarks/avatar.ts`
* **Ruolo:** Decide cosa deve mostrare visivamente il cerchietto del segnalibro: se c'è una foto usa la foto, altrimenti l'emoji della categoria, altrimenti un'icona vuota neutra. Esegue l'escape sicuro dell'HTML per prevenire falle di sicurezza (XSS).

#### `src/lib/bookmarks/rich-text.ts`
* **Ruolo:** Sanificazione e manipolazione sicura dell'HTML delle note personali.
* **Funzione `sanitizeNotes()`:** Pulisce il testo HTML inserito dall'utente tenendo solo i tag consentiti (`<b>`, `<i>`, `<a>`, `<ul>`, `<li>`) e ripulendo link pericolosi (es. script malevoli).

#### `src/lib/bookmarks/photo-format.ts`
* **Ruolo:** Normalizzazione del formato delle immagini.
* **Cosa fa:** Converte le immagini caricate in formato standard JPEG tramite un canvas in memoria, garantendo che le foto siano sempre leggibili su qualsiasi dispositivo e nei file di backup.

---

### 4.9 Gestione Backup Avanzato, Fusione ed Excel (`src/lib/bookmarks/`)

#### `src/lib/bookmarks/backup-file.ts`
* **Ruolo:** Controlla il file scelto prima dell'importazione XLSX e segnala formati non supportati. Il vecchio modulo di backup ZIP è stato rimosso.
* Un XLSX è internamente un contenitore Open XML compresso; questo non significa che l'app accetti backup ZIP generici.

#### `src/lib/bookmarks/merge.ts`
* **Ruolo:** L'algoritmo di unione e risoluzione dei conflitti durante l'importazione.
* **Perché è fondamentale:** Se l'utente importa un file contenente segnalibri che hanno lo stesso nome o la stessa posizione di segnalibri già salvati sul telefono, cosa succede?
  * `planMerge()`: Esamina tutti gli elementi in arrivo, confronta gli identificativi univoci (ID) e le coordinate.
  * Identifica i duplicati esatti (che vengono ignorati per non creare doppioni inutili).
  * Rileva i conflitti (es. stesso luogo ma note diverse) e applica la strategia scelta dall'utente (sovrascrivi, mantieni l'originale, oppure duplica con un nuovo nome).
  * Riconcilia categorie, tag e macro nuove aggiungendole ordinatamente al catalogo esistente.

#### `src/lib/bookmarks/xlsx-common.ts`
* **Ruolo:** Costanti e definizioni condivise per i fogli Excel (`Segnalibri`, `Categorie e Macro`, `Tag`), le intestazioni delle colonne e la dimensione standard delle celle.

#### `src/lib/bookmarks/xlsx-export.ts`
* **Ruolo:** Creazione del foglio di calcolo Excel (`.xlsx`) tramite la libreria `exceljs`.
* **Cosa fa:**
  * Genera una cartella di lavoro formattata professionalmente con colori, allineamenti, bordi e larghezze di colonna ottimizzate.
  * Nel foglio `Segnalibri` scrive ogni riga con tutti i dettagli del luogo.
  * Incorpora foto JPG quadrate 500×500 come immagini standard ancorate; il ritaglio circolare è soltanto visivo nell'app.
  * Compila `Categorie e Macro` e il dizionario `Tag`, conservando colori, emoji e associazioni.

#### `src/lib/bookmarks/xlsx-import.ts`
* **Ruolo:** Lettore intelligente dei file Excel caricati.
* **Cosa fa:** Analizza le celle del foglio anche in presenza di formattazioni particolari (testo formattato, collegamenti, numeri seriali di data, formule). Riconosce i tag anche se scritti su più righe o separati da virgole, e ricostruisce fedelmente la lista dei segnalibri e delle categorie.

#### Immagini XLSX standard
* Le foto vengono lette in `xlsx-import.ts` tramite `ws.getImages()`: immagini DrawingML ancorate nella colonna Foto.
* Il parser `xlsx-cell-images.ts` non fa più parte dell'app. Le immagini Excel 365 “in cella” (`_localImage`) sono escluse dall'ambito concordato, anche per i file storici.

---

### 4.10 Sistema e Navigazione Nativa (`src/lib/`)

#### `src/lib/back-stack.ts`
* **Ruolo:** Gestore virtuale del tasto "Indietro" (Back button) del browser o dello smartphone.
* **Il problema che risolve:** Su un telefono Android o quando si usa un'app a schermo intero, se l'utente apre una foto ingrandita o un menu a tendina e preme il tasto fisico "Indietro" del telefono, il browser normalmente uscirebbe dall'app o tornerebbe alla pagina web precedente!
* **La soluzione geniale:** Questo modulo crea una "pila" (*stack*) sincronizzata con l'API `window.history.pushState`. Ogni volta che si apre un popup (es. scelta categoria -> poi scelta colore), viene aggiunto un livello. Quando l'utente preme "Indietro", si chiude esclusivamente l'ultimo popup aperto, offrendo un'esperienza fluida identica a quella delle app native di sistema.

#### `src/lib/utils.ts`
* **Ruolo:** Funzione di utilità per combinare dinamicamente le classi CSS di Tailwind in modo sicuro ed efficiente (`cn()`, che unisce `clsx` e `tailwind-merge`).

#### `src/lib/error-capture.ts`, `error-page.ts`, `lovable-error-reporting.ts`
* **Ruolo:** Meccanismi di sorveglianza per intercettare eventuali errori imprevisti a runtime, registrarli e mostrare messaggi amichevoli all'utente invece di una schermata bianca bloccata.

#### Adattamento alle dimensioni dello schermo
* L'interfaccia si adatta attraverso le regole CSS esistenti. Il vecchio hook `use-mobile.tsx` è stato rimosso perché non aveva consumatori, né importazioni dinamiche.

---

### 4.11 Libreria Componenti di Base (`src/components/ui/`)

La cartella mantiene soltanto `button.tsx`, il pulsante condiviso basato su shadcn e Radix Slot. I dialoghi dell'app sono `Overlay` e `SubDialog`, con gestione della tastiera e del focus condivisa in `dialog-accessibility.ts`; non dipendono da componenti shadcn rimossi.

---

### 4.12 Test Automatici (`src/test/`)

Nella cartella `src/test/` ci sono programmi scritti appositamente per verificare che il codice funzioni e non si rompa nel tempo:
* `map-gestures.test.ts`: verifica che il tocco prolungato e il trascinamento dei punti funzionino matematicamente con la giusta sensibilità.
* `parse-location.test.ts`: mette alla prova il parser con decine di combinazioni di coordinate (gradi, minuti, secondi, link Google Maps errati o corretti) assicurandosi che non sbagli mai.
* `back-button.test.tsx`: verifica che la chiusura dei popup a cascata con il tasto indietro funzioni senza salti di pagina.
* `macro-filter.test.ts`: verifica che nascondendo una Macro si nascondano correttamente tutte le categorie figlie.
* `xlsx-cell-images.test.ts`: verifica le foto standard ancorate e il comportamento sui formati non supportati; non implica supporto delle immagini Excel 365 “in cella”.

---

## 5. Mappa Concettuale per Chi Inizia a Programmare

Ecco una guida rapida ai termini tecnici incontrati in questo progetto e al loro significato pratico:

| Termine | Cos'è in parole semplici? | Esempio pratico in PoliMapP |
| :--- | :--- | :--- |
| **Component** | Un blocco riutilizzabile di interfaccia grafica. | `BookmarkEditor` o `Button`. |
| **Props** | Gli argomenti o dati passati a un componente dall'esterno. | In `<MapView bookmarks={lista} />`, `bookmarks` è una prop. |
| **State (`useState`)** | La "memoria" temporanea di un componente che lo fa ridisegnare quando cambia. | La barra di ricerca che si aggiorna mentre scrivi. |
| **Hook (`useEffect`, `useCallback`)** | Funzioni speciali di React per gestire effetti collaterali (timer, chiamate di rete, eventi del mouse). | L'avvio della mappa Leaflet una volta montato lo schermo. |
| **Async / Await / Promise** | Il modo in cui JavaScript gestisce operazioni che richiedono tempo senza congelare lo schermo. | Leggere una foto pesante dal database IndexedDB o scaricare una mappa. |
| **Blob (Binary Large Object)** | Una porzione di dati grezzi in memoria, usata tipicamente per file, audio e foto. | Le foto scattate con la fotocamera prima di essere compresse. |
| **Canvas HTML5** | Una superficie di disegno programmabile nel browser. | Usato in `PhotoEditor.tsx` per ritagliare la foto a cerchio e rimpicciolirla. |
| **IndexedDB** | Un vero database noSQL che vive dentro il browser dell'utente. | Dove vengono salvati i tuoi segnalibri in modo permanente sul telefono. |
| **PWA (Progressive Web App)** | Un sito web che si comporta come un'applicazione installata sul telefono. | PoliMapP, che funziona anche in aereo senza segnale telefonico. |

---

## 5bis. Aggiornamenti Recenti dell'Interfaccia

### Restyling di `BookmarkEditor.tsx` e `rich-text.ts`

- **Da lista verticale a griglia 2×2.** Prima i metadati del segnalibro (categoria, coordinate, tag, Plus Code) erano impilati uno sotto l'altro, occupando molto spazio. Ora sono disposti in una **griglia compatta 2×2** (CSS Grid con due colonne):
  - **Categoria** — pallino colorato, emoji e nome;
  - **Coordinate** — latitudine e longitudine su **2 righe**, così i numeri lunghi non vengono tagliati;
  - **Tag** — mostrati come chip, con un limite visivo di **2 righe** (oltre, il testo viene troncato);
  - **Plus Code** — il codice compatto di Google per indicare un luogo.
- **Etichette visive rimosse, accessibilità mantenuta.** Le scritte "Categoria", "Tag", ecc. sopra ogni campo sono state tolte per alleggerire la grafica. Al loro posto ogni elemento ha un attributo `aria-label`: non si vede, ma gli screen reader lo leggono ad alta voce. Lezione: *pulizia visiva e accessibilità non sono in conflitto*.
- **Anteprima delle note fino a 6 righe.** Le note ora si leggono fino a 6 righe grazie alla classe CSS `line-clamp-6`, che tronca il testo con i puntini di sospensione *solo dove serve visivamente*. Prima esisteva anche un taglio "a monte" a 50 caratteri nelle funzioni `notesPreview` / `notesToText` di `rich-text.ts`: è stato rimosso, perché tagliare la stringa in JavaScript e poi di nuovo in CSS era ridondante e nascondeva testo utile. Regola generale: *lascia al CSS il troncamento visivo, lascia i dati interi*.
- **Sfondo opaco durante la modifica touch.** Con un tocco prolungato (long-press) su coordinate o Plus Code si apre un campo di modifica. Prima era semitrasparente e il testo sottostante si sovrapponeva, rendendolo illeggibile. Ora usa uno sfondo scuro pieno `#101014`: un colore opaco "copre" ciò che sta dietro ed evita sovrapposizioni.

### Nuova architettura a cassetti di `CategoryDialog.tsx`

La finestra delle categorie usa ora il **pattern a cassetti richiudibili** (*Accordion / Collapsible pattern*): ogni macro è un'intestazione cliccabile che apre o chiude l'elenco delle sue categorie.

1. **Raggruppamento per chiave.** Con un solo ciclo `for` sulle categorie costruiamo una `Map` che associa ogni `macroId` alla lista delle sue categorie. Le categorie senza macro (o con una macro eliminata) finiscono in un array separato e vengono mostrate fuori dai cassetti.
2. **Stato di apertura in React.** Lo stato `openMacros` è un `Set<string>` con gli id delle macro aperte; parte vuoto, quindi **tutti i cassetti sono chiusi** all'avvio. La funzione `toggleMacro` crea *sempre un nuovo Set* invece di modificare quello esistente: React confronta i riferimenti, e solo un oggetto nuovo provoca il ridisegno.
3. **Intestazione.** È una riga flex con due zone: a sinistra il pulsante di toggle (freccia `ChevronRight` che ruota di 90°, emoji, nome) con il contatore `(3)` centrato nello spazio libero tra nome e azioni; a destra i pulsanti icona matita (modifica macro) e cestino (elimina macro). I pulsanti azione sono *fratelli* del toggle (non annidati: un `<button>` dentro un `<button>` è HTML non valido) e chiamano `e.stopPropagation()` così il click non apre/chiude il cassetto.
   * **Scomparsa condizionale:** quando il cassetto è aperto (`open === true`) matita e cestino vengono nascosti, per lasciare l'attenzione sulle categorie; ricompaiono a cassetto chiuso.
   * **Modifica inline:** la matita sostituisce l'intestazione con il form macro (emoji + nome + Salva/Annulla; Invio salva, Esc annulla).
4. **Accessibilità.** `aria-expanded` dice allo screen reader se il cassetto è aperto; `aria-controls` collega l'intestazione al pannello che governa (tramite il suo `id`).
5. **Gerarchia visiva.** Il contenuto aperto ha un rientro e una sottile linea a sinistra (`ml-2 border-l border-white/10 pl-3`).
6. **Meno testo ridondante.** Prima accanto a ogni categoria compariva anche il nome della sua macro. Ora che la categoria sta *dentro* il cassetto della macro, quell'informazione era un doppione ed è stata eliminata: l'elenco è più pulito e si legge più in fretta.

7. **Rimosso il blocco macro duplicato in calce.** Il vecchio componente `MacroManager`, che ripeteva in fondo l'elenco di tutte le macro, è stato eliminato: la gestione avviene ora nelle intestazioni dei cassetti. In fondo restano solo due pulsanti: `+ Nuova macro` (outline, bordo) sopra `+ Nuova categoria` (primario pieno). `+ Nuova macro` apre lo stesso form macro al suo posto. L'eliminazione di una macro con categorie collegate passa sempre dal `ConfirmDialog`. Le chiamate allo store (`addMacro`, `updateMacro`, `removeMacro`) sono invariate.

Tutto il resto è invariato: "Nessuna categoria" in cima, form di creazione/modifica categorie e pulsanti matita e cestino delle categorie (con conferma).

### Layout compatto di `FilterPanel.tsx`

Il pannello dei filtri è stato riorganizzato per occupare meno spazio e mettere in cima il controllo usato più spesso.

1. **Nuovo ordine delle aree.** Dall'alto: *Priorità*, *Macro / Categorie*, *Tag* (quest'ultima invariata).
2. **Riga unica della priorità.** Etichetta `PRIORITÀ`, i due pulsanti di modalità e il valore `N%` stanno su una sola riga flex; il valore è spinto a destra con `ml-auto` e colorato con `priorityColor()`. Lo slider sta subito sotto (`mt-1.5 w-full`).
3. **Pulsanti `<` e `>` con ordine invertito e gradienti.** Prima veniva `>`, ora viene prima `<`, in modo che la lettura sinistra→destra segua la scala da bassa ad alta priorità:
   * `<` (`priorityMode === "lt"`, priorità minore di N%) usa un gradiente "caldo" `from-red-500 via-orange-500 to-yellow-500`;
   * `>` (`priorityMode === "gt"`, priorità maggiore di N%) usa un gradiente "freddo" `from-yellow-500 via-green-500 to-cyan-500`.
   Entrambi sono bassi e larghi (`h-7 px-3.5`), con testo nero in grassetto per il contrasto. Il pulsante attivo ha piena opacità e un anello bianco (`ring-2 ring-white`); quello inattivo è attenuato (`opacity-35`, `hover:opacity-60`). L'attributo `aria-pressed` comunica allo screen reader quale modalità è attiva.
4. **Macro come cassetti apri/chiudi.** L'intestazione di ogni macro contiene due elementi *fratelli*: la checkbox (filtra la macro con `toggleMacro`) e un pulsante con freccia `ChevronRight` (ruota di 90° se aperto), emoji e nome. Il pulsante espone `aria-expanded` e `aria-controls`, collegato all'`id` del contenuto. Da aperto il cassetto mostra le categorie con rientro `pl-5`; da chiuso il contenuto non viene renderizzato.
5. **Persistenza in `localStorage`.** Salviamo gli id delle macro *chiuse* nella chiave `mapp.filter.collapsedMacros.v1`. Memorizzare le chiuse (e non le aperte) rende automaticamente aperta ogni macro nuova: è il default desiderato. Lo stato viene letto in un `useEffect` dopo il primo render, per evitare differenze tra l'HTML del server (dove `localStorage` non esiste) e quello del client; letture e scritture sono protette da `try/catch` nel caso lo storage sia bloccato.

Le categorie sfuse e la riga "Senza categoria" restano subito sotto i cassetti.

## 6. Riepilogo del Ciclo di Vita di un Segnalibro

Per capire come tutti i file collaborano insieme, seguiamo il viaggio di un nuovo luogo:

1. **Il Gesto:** L'utente tocca e tiene premuto un punto della mappa per mezzo secondo.
2. **Rilevamento:** `gestures.ts` intercetta l'evento touch e chiama `onCreate(lat, lng)` in `MapView.tsx`.
3. **Apertura:** `MapApp.tsx` riceve le coordinate, genera un ID univoco (`uid()`) e apre `BookmarkEditor.tsx`.
4. **Compilazione:** L'utente scrive il nome "Gelateria", sceglie la categoria "Cibo" (tramite `CategoryDialog.tsx`), scatta una foto (ottimizzata da `PhotoEditor.tsx`) e sposta lo slider priorità a 90 (calcolato da `priority.ts`).
5. **Salvataggio:** L'utente preme Salva. `BookmarkEditor` chiama `store.saveBookmark()`.
6. **Scrittura:** `store.tsx` accoda la transazione su IndexedDB e attende la conferma, poi aggiorna schermata e cronologia. Se il salvataggio fallisce, l'editor conserva la modifica per un nuovo tentativo.
7. **Visualizzazione:** `MapView.tsx` riceve la nuova lista e posiziona il marker. Il salvataggio è locale; la cartografia online può continuare a fare richieste indipendenti ai suoi fornitori.

---
*Documento generato per studio e approfondimento architetturale del progetto PoliMapP.*

---

## Registro della Ristrutturazione

### Passo 1 — Pulizia dello stack (completato, adattato)
- **Motore:** l'app resta su TanStack Start (vincolo della piattaforma Lovable), ma tutto il lavoro avviene nel browser: la mappa viene caricata solo sul dispositivo dentro `<ClientOnly>` in `src/routes/index.tsx`, perché Leaflet non può girare sul server.
- **Rimossi:** 45 componenti inutilizzati in `src/components/ui/` (resta solo `button.tsx`), il `QueryClientProvider` e `@tanstack/react-query`, più circa 35 pacchetti mai importati (Radix, recharts, zod, date-fns, tw-animate-css, ecc.).
- **Mantenuti:** `src/server.ts` e `src/start.ts`, che servono alla piattaforma per mostrare le pagine d'errore.

### Passo 2 — Salvataggi atomici e pulizia foto (completato)
- **Fine di `replaceData()`:** non si cancella e riscrive più tutto il database. `db.applyDiff(prima, dopo)` confronta le due versioni e scrive solo i record cambiati, in **una sola transazione** (tutto o niente). Vale per ogni azione, anche Annulla/Ripeti e per operazioni composte come "elimina categoria + sgancia i segnalibri".
- **Funzioni granulari** in `db.ts`: `put/delete` per segnalibri, categorie, tag e macro; `clearAll` e `replaceAll` ora sono atomiche.
- **Annulla/Ripeti:** la cronologia resta in memoria (max 50 stati). Gli stati condividono gli oggetti non modificati, quindi pesano poco.
- **Garbage collector foto** (`collectPhotos` in `store.tsx`): dopo ogni modifica elimina le foto non più usate né dallo stato attuale né dalla cronologia (così Annulla può ancora riportarle), e libera il loro Object URL con `URL.revokeObjectURL`. Le foto appena caricate nell'editor e non ancora salvate restano protette.
- **Vacuum all'avvio:** confronta le chiavi in `photos` con i `photoId` dei segnalibri ed elimina le foto orfane.

### Passo 3 — Pipeline immagini 500×500
- Tutte le foto (editor, import XLSX/backup, export XLSX) sono JPG quadrati center-crop, 500×500 px, qualità 85%, senza cerchio né angoli neri nel raster.
- Il cerchio è solo visivo: `.bm-marker` (border-radius + overflow hidden) e `rounded-full` nell'editor; il lightbox mostra il quadrato intero con angoli morbidi.
- Le foto legacy 256 px vengono ricodificate a 500 al prossimo import; gli angoli neri già "bruciati" non sono recuperabili.

### Passo 4 — Backup Excel (XLSX) bidirezionale (completato)
- Il file Excel è l'unico backup applicativo: fogli **Segnalibri**, **Categorie e Macro**, **Tag**. Il supporto ZIP è stato rimosso nella roadmap successiva.
- Foto 500×500 JPG ancorate nella colonna Foto (immagini standard, compatibili con Excel, LibreOffice e Google Fogli).
- Reimportazione di file modificati a mano: riga senza ID = nuovo segnalibro; foto assente = resta quella salvata; coordinate con virgola o punto (la colonna «Coordinate» vince su Latitudine/Longitudine); tag separati da virgola.
- Verifica: i tag dei segnalibri vengono esportati correttamente (es. «uno, due»); il tag mancante nel file di prova dipendeva dai dati di prova.

### Passo 5 — Mappa modulare (completato)
- `MapView.tsx` è diviso in `layers/` (sfondo e segnalibri), `gestures/` (tocco, pressione lunga), `controls/` (pulsanti «Mostra tutto» e GPS) e `clustering/` (raggruppamento a griglia di circa 40 px con badge «+N»).
- Eliminati i ritardi fissi (300/350 ms): si ignora solo il tocco subito dopo un trascinamento.
- Il GPS centra la mappa solo dopo due letture precise consecutive.

### Passo 6.1 — Note sicure (completato)
- `sanitizeNotes` in `rich-text.ts` usa **DOMPurify** con una lista bianca di tag (grassetto, corsivo, elenchi, paragrafi, link) e attributi (`href`, `target`, `rel`).
- I link accettano solo `http(s):`, `mailto:` e `tel:` e si aprono sempre in una nuova scheda isolata.

### Passo 6.2 — Tasto Indietro gestito dal router (completato)
- I pannelli principali stanno nell'indirizzo: `?panel=search|filter|options` e `?edit=ID`. La route `/` li valida con `validateSearch` (valori sconosciuti vengono ignorati).
- Aprire un pannello aggiunge **una** voce di cronologia (contrassegnata `pmLayer`); passare da un pannello all'altro la sostituisce; chiudere da UI fa `history.back()`, quindi non restano voci fantasma.
- Il tasto Indietro del telefono/browser chiude il pannello in modo naturale: è il router a togliere il parametro.
- `back-stack.ts` resta solo per i popup piccoli annidati (Note, Tag, menu foto, foto ingrandita), che non hanno un indirizzo proprio.
- Un link come `/?panel=filter` apre direttamente il pannello Filtri.

### Passo 7 — Compatibilità dei layout XLSX (verificata sui campioni sintetici)
- La colonna storica `TagList` conserva un tag per riga, anche quando l'unico tag contiene una virgola e manca il foglio `Tag`.
- La colonna attuale `Tag` conserva i nomi con separatori tramite il dizionario del foglio `Tag`; nessun cambiamento del formato 2.0.
- Test dedicati per layout storico ricostruito, round-trip dei campi comuni, foto standard, intestazioni riordinate e file incompleti/danneggiati.
- Matrice e limiti in `docs/xlsx-compatibilita.md`. I backup originali di vecchie versioni e il risalvataggio reale in Excel/LibreOffice restano da verificare; i campioni sintetici non sostituiscono tali prove.

### Passo 8 — Salvataggi e ciclo di vita delle foto
- Modifiche, Annulla/Ripeti, importazione, sostituzione, cancellazione, lettura di ripristino e pulizia foto sono serializzati nella coda dello store. Lo stato e la cronologia cambiano dopo la conferma del database, mai prima.
- `applyDiff` e `replaceAll` abortiscono esplicitamente anche in caso di errore sincrono durante un `put`; le richieste già accodate non possono lasciare un import o ripristino parziale. `loadAll` legge i quattro insiemi di dati nella stessa transazione.
- Le foto dell'editor restano caricamenti locali provvisori separati dal salvataggio del segnalibro. In caso di errore il dato precedente resta intatto e si può riprovare; alla sostituzione/rimozione della foto o chiusura dell'editor gli ID provvisori vengono rilasciati e raccolti se non usati.
- La pulizia protegge stato corrente, cronologia e foto provvisorie; gli URL vengono revocati alla raccolta e alla chiusura dello store. Annulla/Ripeti resta una cronologia in memoria, non disponibile dopo il riavvio.
- Test in `db-atomicity.test.ts`, `store-persistence.test.tsx` e `bookmark-actions.test.tsx`: quota simulata, errori sincroni/asincroni, ripristino e import con foto, coda dopo errore, riapertura, cronologia e rilascio delle foto.

### Passo 9 — Validazione di colori, note e importazione
- Colori HEX corti/lunghi normalizzati con `safeColor` in importazione, fusione, salvataggio e vista dell'editor; fallback grigio per valori non validi. I marker Leaflet sono elementi DOM, con stili assegnati via API e testo via `textContent`.
- Note sanificate già in lettura XLSX, fusione e salvataggio; DOMPurify mantiene solo formattazione minima e link http(s)/mailto/tel isolati. Nessun attributo data/aria importato nelle note.
- La sostituzione rifiuta file con righe scartate o foto illeggibili prima della conferma, preservando i dati correnti. Aggiungi resta il recupero delle righe valide con riepilogo degli errori.
- Limiti prudenziali locali in `import-validation.ts`: XLSX 50 MB, singola immagine 10 MB, totale immagini 100 MB, massimo 1000 ancoraggi. Il controllo del file avviene prima della lettura; quello delle immagini dopo la decodifica ExcelJS, non è un decompression gate.
- ID duplicati di categorie/macro bloccano l'importazione per evitare associazioni errate. Identificatori dei segnalibri non riconosciuti continuano a ricevere un nuovo UUID con avviso tramite il merge.
- Test aggiunti in `content-security.test.tsx` e nello store per colori, protocolli, note importate/modificate, limiti e rifiuto del ripristino incompleto.

### Passo 10 — Pulizia dei controlli di qualità
- Baseline misurata: 373 errori e 2 avvisi ESLint, di cui 371 segnalazioni di formattazione. Uniformati i file coinvolti senza modificare le regole o introdurre esclusioni globali.
- Rimosso l'export inutilizzato di `buttonVariants`, mantenendo `Button` e le sue varianti interne; rimossa una direttiva ESLint inutile sul GPS e corrette due escape superflue nei test.
- Rimosso l'hook `use-mobile.tsx`, non referenziato; nessuna modifica ai file di avvio TanStack o al routing generato.
- Script `lint:check` (zero avvisi), `format:check`, `typecheck` (tsgo installato) e suite Vitest documentati nel README. In Lovable i controlli TypeScript e la produzione sono eseguiti dalla piattaforma.

### Passo 11 — Configurazione condivisa per le destinazioni
- `vite.config.ts` sceglie i plugin in base alla destinazione: normale in Lovable, `static` per file pubblicabili senza server applicativo, `cloudflare` per un Worker. Il ramo Lovable conserva il preset della piattaforma; gli altri caricano i plugin originali senza duplicarli e senza riscrivere il repository.
- Nella modalità statica TanStack genera la shell SPA in `dist/client/index.html`. La compilazione usa temporaneamente un rendering server per produrre questa pagina, ma sul sito vengono pubblicati solo i file client. La mappa e IndexedDB rimangono dietro `<ClientOnly>` e importazione differita.
- `APP_BASE_PATH` indica dove vivrà l'app, per esempio `/polimapp/`. Lo stesso valore guida i collegamenti agli asset e il router: i pannelli restano parametri della pagina principale e il tasto Indietro continua a essere gestito dal router.
- Il manifest e il service worker usano percorsi relativi alla base. L'anteprima disabilita il service worker per evitare copie vecchie. Nel sito HTTPS il service worker conserva la shell già visitata e la cartografia essenziale; non rende disponibili offline mappe dettagliate o ricerche di indirizzi mai scaricate.
- Rimossa la procedura che creava un branch riscritto: GitHub Actions compila lo stesso sorgente e verifica separatamente statico alla radice, statico sotto `/polimapp/` e Worker. `scripts/check-static.ts` controlla i file necessari e i riferimenti della pagina generata; non sostituisce una prova sul provider.
- Il README raccoglie i comandi e questa guida i concetti; entrambi cambiano soltanto quando cambia ciò che descrivono, non a ogni build. Le verifiche GitHub e hosting sono state saltate su richiesta dell'utente: non risultano superate e non bloccano la roadmap.

### Passo 12 — Accessibilità e privacy
- Documento HTML in italiano e messaggi di errore tradotti. I dialoghi hanno nome accessibile; Tab/Maiusc+Tab restano nel dialogo superiore, Esc chiude solo quel livello e la chiusura ripristina il focus sul controllo che lo ha aperto. Il focus entra sul contenitore, senza attivare azioni distruttive né aprire automaticamente la tastiera touch.
- Le scelte tema e modalità importazione supportano frecce, Home e Fine; solo la scelta corrente occupa una posizione nella sequenza Tab. Pulsanti, campi e note editabili hanno un contorno di focus ad alto contrasto definito come token CSS.
- La conservazione locale non equivale all'assenza di traffico: OpenFreeMap fornisce la cartografia; Photon e il fallback Nominatim ricevono il testo della ricerca, anche quando coincide con un nome di segnalibro. Coordinate e Plus Code completi sono locali; i codici brevi con località richiedono ricerca online. Il database e le foto non vengono caricati da queste funzioni.
- Il helper della configurazione è in `config/build-target.ts`, non nella cartella `build/` esclusa dagli strumenti di consegna. Una compilazione dell'anteprima fallita per quel percorso è stata corretta conservando la configurazione unica.
- Prove manuali: aprire Cerca/Filtri/Opzioni da tastiera, percorrere i controlli con Tab in entrambi i sensi, aprire un popup annidato e chiuderlo con Esc/Indietro; verificare il focus restituito. Dopo un salvataggio ricaricare e riaprire il segnalibro. Le verifiche esterne escluse restano distinte da queste prove nell'anteprima.
