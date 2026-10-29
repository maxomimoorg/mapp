# Roadmap per il miglioramento definitivo di PoliMapP

## Documento operativo per guidare gli interventi in Lovable

**Obiettivo:** portare PoliMapP a una versione affidabile, verificata e manutenibile, risolvendo i problemi individuati nel confronto fra gli archivi precedente e ristrutturato.

**Destinatari:** chi sviluppa l’app con Lovable, inclusi programmatori alle prime armi.

**Ambienti previsti:** l’app deve poter essere provata nell’ambiente Lovable durante sviluppo e test. Nel tempo dovrà poter funzionare anche come app prevalentemente statica, senza dipendere da un backend proprietario per usare le funzioni principali.

**Decisioni già definite:**
- XLSX è l’unico formato di backup offerto all’utente. Il backup ZIP applicativo va rimosso direttamente.
- I dati già salvati sul dispositivo non vanno cancellati come conseguenza della rimozione della funzione ZIP.
- Si mantiene la lettura delle immagini XLSX standard tramite `ws.getImages()` e i normali ancoraggi DrawingML.
- Non si implementa il supporto alle immagini Excel 365 “in cella” memorizzate come `_localImage`.
- Si mantiene la compatibilità con tutte le versioni di XLSX generate da PoliMapP, nei limiti appena descritti.

---

## 1. Visione del risultato

PoliMapP sarà considerata pronta quando:

1. tutti i controlli e pannelli saranno utilizzabili dal primo gesto, senza clic “a vuoto”;
2. le funzioni di esportazione e ripristino dei dati useranno XLSX come unica modalità di backup dell’app;
3. i file XLSX prodotti dalle versioni PoliMapP precedenti continueranno a essere importati, incluse le foto standard ancorate;
4. errori di salvataggio non faranno apparire come persistenti modifiche non scritte nel database;
5. i dati importati o già memorizzati saranno trattati con validazione e sanificazione nei punti appropriati;
6. i test principali, il controllo TypeScript e il lint saranno eseguibili in modo affidabile;
7. le funzioni principali funzioneranno nell’anteprima Lovable e la struttura resterà compatibile con una distribuzione statica;
8. la documentazione descriverà esattamente il comportamento disponibile.

Questa roadmap non richiede di introdurre account, cloud database o servizi server per le funzioni normali. L’app deve continuare a usare la memorizzazione locale già prevista, salvo che una decisione di prodotto futura chieda esplicitamente altro.

---

## 2. Ambito e confini

### Incluso

- correzione del primo clic e della propagazione degli eventi tra pannelli e mappa;
- rimozione di importazione ed esportazione del backup ZIP applicativo;
- conservazione di XLSX come unico formato di backup, con supporto alle versioni generate da PoliMapP;
- affidabilità dei salvataggi IndexedDB e della gestione delle foto;
- verifica di input importati, colori, note e dati storici;
- riordino dei controlli statici, dei test, della documentazione e delle verifiche di pubblicazione;
- compatibilità con il test nell’ambiente Lovable e con un successivo uso statico, senza scegliere ora un provider di hosting definitivo.

### Escluso in modo esplicito

- supporto alle immagini Excel 365 “in cella” basate su `_localImage`;
- mantenimento del backup ZIP come alternativa o modalità nascosta;
- cancellazione o reset dei dati IndexedDB dell’utente durante la rimozione del codice ZIP;
- aggiunta di un backend o di un sistema di account non richiesto;
- scelta definitiva di GitHub Pages o di un altro host statico come Cloudflare, finché la destinazione non è stata selezionata;
- riscrittura completa dell’app o sostituzione di tecnologie che già funzionano senza evidenza di un problema.

### Precisazione sul formato XLSX

XLSX è internamente un contenitore compresso. Questa struttura interna è parte del formato Excel e non è il backup ZIP applicativo che viene rimosso. Le librerie che servono a leggere o scrivere XLSX non devono essere eliminate solo perché viene rimosso il pulsante ZIP. Ogni dipendenza va valutata in base agli usi effettivi rimasti.

---

## 3. Priorità e regole per eseguire il lavoro

### Priorità

- **P0, blocca l’uso quotidiano:** primo clic, backup unico, protezione dei dati durante salvataggio e ripristino.
- **P1, blocca la qualità del rilascio:** compatibilità XLSX storica, sicurezza dell’HTML, errori TypeScript e test insufficienti.
- **P2, migliora la manutenzione e l’esperienza:** documentazione, privacy, accessibilità, prestazioni e portabilità statica.

---

## 4. Fase 0 — Preparazione e baseline

### Obiettivo

Stabilire con quale versione si lavora e registrare una base di confronto ripetibile, prima di modificare il comportamento.

### Attività

1. Confermare che la linea principale del progetto Lovable contiene l’app da aggiornare e leggere la struttura attuale.
2. Individuare flussi e file correnti per mappa, pannelli, IndexedDB, foto, XLSX, ZIP, test e configurazione di build.
3. Eseguire e salvare l’esito iniziale di test, build, TypeScript e lint.
4. Non considerare la build da sola come prova sufficiente: registrare separatamente i risultati dei quattro controlli.
5. Preparare una piccola raccolta di dati di prova non personali: segnalibro, coordinate, categoria, macro, tag, note e foto.
6. Conservare almeno un XLSX generato da ciascuna versione PoliMapP disponibile. Verificare che i file storici di prova non contengano immagini `_localImage`; non aggiungere supporto a tale formato.

### Criterio di completamento

La baseline riporta chiaramente la versione esaminata, i comandi eseguiti, i test falliti già esistenti e i file XLSX scelti per la compatibilità. I test già falliti non vanno nascosti attribuendoli automaticamente alle nuove modifiche.

---

## 5. Fase 1 — Risolvere il primo gesto nei pannelli

**Priorità: P0**

### Problema da risolvere

Nella versione ristrutturata i contenitori degli overlay partono con `pointerEvents: none` e vengono riattivati dopo un `pointerdown` globale. Il browser sceglie il destinatario del gesto prima che l’aggiornamento React possa modificare lo stato del pannello. Questo può spiegare perché l’utente debba prima fare un clic senza effetto.

La correzione va fatta sul comportamento reale del pannello, non aggiungendo un ulteriore timer o chiedendo all’utente di premere in un punto neutro.

### Attività

1. Rendere interattivi dal primo rendering i controlli visibili dei pannelli.
2. Se serve impedire che un gesto di apertura raggiunga la mappa, intercettare e fermare quel singolo gesto nel punto corretto, invece di disattivare globalmente tutti gli eventi dell’overlay.
3. Verificare gerarchia dei livelli visivi (`z-index`), elementi trasparenti che intercettano i click e stati di apertura/chiusura.
4. Controllare pannello opzioni, editor, finestre di dialogo, menu e controlli sulla mappa.
5. Fare in modo che l’azione del primo tocco non venga eseguita anche dall’elemento sottostante.
6. Aggiungere test automatizzati che interagiscano col controllo immediatamente dopo la comparsa del pannello.

### Prove di accettazione

- All’apertura dell’app, il primo tap su un controllo visibile funziona.
- Aprendo un pannello, il primo tap su un pulsante o campo del pannello funziona senza clic preliminare.
- Il primo tap in un input mette il focus nel campo.
- Non si crea, sposta o apre un marker accidentalmente quando il tap è destinato a un pannello.
- Chiudere una finestra o un dialogo non lascia uno strato invisibile che blocca la mappa.
- Le prove coprono mouse e touch; i test automatici sono accompagnati da almeno una verifica manuale nell’anteprima Lovable.

### Test da aggiungere

Scrivere casi che riproducano la sequenza utente completa: render iniziale → apertura pannello → click immediato sul primo controllo. Un test che controlla solo lo stato React senza simulare il gesto non basta a dimostrare che il click raggiunga l’elemento giusto.

### Non fare

- Non ripristinare il timer di 350 ms della versione precedente come soluzione.
- Non usare un clic “vuoto” come istruzione o workaround.
- Non disabilitare l’intero overlay per evitare un click-through senza verificare che ciò non blocchi i controlli.

---

## 6. Fase 2 — Un solo backup: XLSX

**Priorità: P0**

### Obiettivo

Rimuovere direttamente il backup ZIP applicativo, lasciando XLSX come unica opzione di backup visibile e utilizzabile. La rimozione non deve cancellare dati già archiviati sul dispositivo.

### Attività

1. Eliminare dalla schermata opzioni il comando di esportazione ZIP.
2. Eliminare l’importazione `.zip` dal selettore file e dalla logica che sceglie il parser in base all’estensione.
3. Rimuovere il parser ZIP applicativo, gli import e i test che esistono solo per quella funzione, dopo aver verificato che non siano usati anche da XLSX.
4. Mantenere l’esportazione e l’importazione XLSX.
5. Mantenere gli strumenti necessari alla struttura interna Open XML e alle immagini XLSX standard.
6. Aggiornare testi, roadmap, documentazione, README e commenti, affinché non presentino ZIP come modalità alternativa.
7. Verificare l’input file sia da selettore sia trascinando un file, se il drag and drop è supportato.
8. Verificare che un file `.zip` venga rifiutato con un messaggio comprensibile, senza tentare il ripristino e senza modificare dati locali.

### Regola di conservazione dati

Rimuovere il codice che importa o esporta il backup ZIP non significa rimuovere il database locale, svuotare IndexedDB o eliminare foto già salvate. Nessuna pulizia automatica del database deve essere associata a questa fase. Le operazioni di importazione XLSX che sostituiscono dati devono continuare a richiedere il comportamento previsto dall’interfaccia e devono essere verificate separatamente.

### Prove di accettazione

- Nell’app esiste un solo pulsante di esportazione backup: XLSX.
- Il selettore accetta solo XLSX e mostra un errore chiaro per ZIP.
- Un XLSX valido esporta segnalibri, categorie, macro, tag, note e foto previste.
- Un XLSX importato ripristina i dati senza duplicare o perdere le informazioni supportate.
- Rimuovere la funzione non cancella i dati già presenti su quel dispositivo.
- Nessun riferimento operativo presenta ZIP come formato di backup ancora disponibile.
- I test dell’app non si basano più su un modulo ZIP applicativo eliminato; i test che analizzano la struttura interna XLSX possono mantenere i relativi strumenti.

---

## 7. Fase 3 — Compatibilità con tutte le versioni XLSX PoliMapP

**Priorità: P0/P1**

### Ambito di compatibilità concordato

“Compatibilità con tutte le versioni PoliMapP” significa poter importare i file XLSX effettivamente generati dalle versioni precedenti e dall’attuale, includendo le loro intestazioni, fogli, coordinate, categorie e immagini standard ancorate nel foglio di lavoro.

Sono esclusi i file in cui Excel 365 ha inserito immagini “in cella” come elementi `_localImage`. Non si deve reinserire il parser specifico per quel formato. L’importatore resta basato su `ws.getImages()` per gli ancoraggi standard.

Se un vecchio file di backup PoliMapP include una foto standard DrawingML, quella foto va mantenuta. La distinzione da verificare è il tipo di immagine, non solo il fatto che il file sia “vecchio”.

### Attività

1. Inventariare le versioni XLSX prodotte da PoliMapP e le differenze tra fogli e intestazioni.
2. Per ogni versione, creare o recuperare un XLSX campione anonimo e documentare i campi presenti.
3. Usare il lettore XLSX attuale per leggere le immagini standard con `ws.getImages()`; non implementare il supporto `_localImage` escluso.
4. Garantire che le colonne rinominate o aggiunte nelle versioni successive non facciano perdere i campi che una versione precedente poteva esprimere.
5. Verificare tag, nomi contenenti virgole, note, coordinate, priorità, date, categorie e macro.
6. Correggere la suddivisione dei tag: una virgola in un nome storico non deve trasformare un tag in due. Definire una regola coerente per i fogli vecchi e nuovi e coprirla con test.
7. Verificare se i campi mancanti in un vecchio file ricevono valori predefiniti ragionevoli, senza inventare coordinate o contenuti.
8. Gestire righe vuote, record incompleti, categorie con nomi simili e file malformati con messaggi comprensibili.
9. Aggiornare il numero/versione del formato XLSX soltanto se esiste un cambiamento effettivo dello schema; non cambiare schema solo per rinominare l’interfaccia.

### Matrice minima dei file di prova

| Campione | Cosa verifica | Esito richiesto |
|---|---|---|
| XLSX della prima versione PoliMapP disponibile | intestazioni e fogli storici | record importati correttamente |
| XLSX della versione intermedia, se presente | migrazioni fra schemi | nessuna perdita dei campi comuni |
| XLSX ristrutturato attuale | formato corrente | importazione completa |
| XLSX attuale aperto e salvato in Excel o LibreOffice | compatibilità del file modificato | importazione riuscita o errore preciso |
| XLSX con immagini standard ancorate | foto tramite `ws.getImages()` | foto collegate alla riga corretta |
| XLSX con una foto Excel 365 “in cella” | conferma del limite concordato | nessun crash; l’assenza di supporto è documentata |
| XLSX con tag contenente virgola | preservazione di nomi storici | il tag resta uno solo |
| XLSX con coordinate e campi incompleti | validazione e valori mancanti | nessuna coordinata inventata, feedback chiaro |
| XLSX danneggiato o formato non supportato | gestione dell’errore | nessuna sostituzione parziale dei dati |

### Verifica round-trip

Per ogni versione supportata:

1. importare il file campione;
2. esportare i dati in XLSX attuale;
3. importare nuovamente il nuovo XLSX;
4. confrontare il risultato campo per campo.

Il round-trip non deve per forza mantenere la stessa impaginazione o lo stesso nome dei fogli. Deve però preservare i dati che l’app dichiara di supportare.

### Prove di accettazione

- Ogni XLSX campione generato da una versione PoliMapP supportata viene importato.
- Le foto standard ancorate sono associate al segnalibro corretto.
- Nessun test richiede il supporto `_localImage`.
- Un tag contenente virgola non viene spezzato.
- Un file invalido non lascia nel database una combinazione parziale di vecchi e nuovi dati.
- I limiti del formato sono riportati nei messaggi e nella documentazione.

---

## 8. Fase 4 — Coerenza dei salvataggi e gestione delle foto

**Priorità: P0/P1**

### Problema da controllare

Il codice attuale può aggiornare lo stato mostrato da React prima che la scrittura IndexedDB sia terminata. Se il salvataggio fallisce, lo schermo potrebbe mostrare il dato nuovo mentre dopo un riavvio il database conserva quello vecchio.

Inoltre le foto vengono scritte in un percorso separato rispetto ai record principali. Va verificato il comportamento quando una sequenza di importazione si interrompe a metà.

### Attività

1. Definire chiaramente quando l’interfaccia considera una modifica “salvata”.
2. Se `applyDiff()` fallisce, mostrare un errore comprensibile e riallineare lo stato visibile con i dati persistiti, oppure lasciare l’azione in uno stato esplicitamente non salvato con possibilità di riprovare.
3. Non mostrare un messaggio di successo prima della conferma di IndexedDB.
4. Verificare che Annulla e Ripeti restino coerenti se una scrittura fallisce.
5. Importare dati e foto in modo da non lasciare un database a metà. Se la scrittura di una foto o di un record fallisce, mantenere i dati precedenti oppure offrire un recupero chiaro.
6. Verificare il garbage collector delle foto: deve conservare quelle usate dallo stato attuale, dalla cronologia e dall’editor in attesa; deve eliminare solo quelle realmente non referenziate.
7. Assicurarsi che gli URL temporanei creati con `URL.createObjectURL` vengano revocati quando non servono più, ma non mentre sono ancora visualizzati.
8. Testare quota disco esaurita e un errore simulato IndexedDB, senza cancellare dati di produzione.

### Test da aggiungere

- errore di `put` durante un salvataggio;
- errore durante importazione con foto;
- Annulla/Ripeti dopo una foto aggiunta, sostituita o rimossa;
- riavvio dopo modifica salvata;
- riavvio dopo modifica fallita;
- pulizia foto non referenziate senza eliminare foto ancora presenti nella cronologia.

### Prove di accettazione

- Un’operazione riuscita appare salvata solo dopo la persistenza.
- Un’operazione fallita non scompare in silenzio e non viene presentata come salvata.
- I dati precedenti restano recuperabili dopo un import non riuscito.
- Le foto collegate non spariscono quando si annulla o si ripete un’azione.
- La pulizia non elimina file ancora utilizzati.

---

## 9. Fase 5 — Sicurezza e validazione dei contenuti

**Priorità: P1**

Questa fase riguarda la robustezza del trattamento dei dati. I rilievi sono punti da mettere in sicurezza e testare, non affermazioni che sia già stato dimostrato un attacco.

### 9.1 Colori delle categorie nei marker

Il marker viene costruito con una stringa HTML che include il colore restituito da `colorOf()`. I dati migrati o importati devono quindi essere validati prima che il valore arrivi a quel punto.

**Interventi:**
- accettare solo i formati colore previsti dall’app;
- usare un valore di ripiego per un colore non valido;
- evitare, se possibile, di inserire dati variabili componendo HTML; impostare gli stili tramite DOM o API sicure;
- testare colori validi, mancanti e malformati nei dati legacy e negli XLSX.

### 9.2 Note formattate

La sanificazione con DOMPurify è un miglioramento rispetto al parser artigianale. Va mantenuta e applicata a tutti i passaggi in cui note importate o salvate entrano nell’editor e nella visualizzazione.

**Interventi:**
- sanificare il contenuto prima di assegnarlo a `innerHTML` nell’editor;
- mantenere una lista esplicita e minima di tag e attributi permessi;
- accettare solo protocolli sicuri per i link;
- assicurare `rel="noopener noreferrer"` per i link aperti in una nuova scheda;
- verificare importazione XLSX, modifica, salvataggio e riapertura delle note.

### 9.3 Validazione dell’importazione

Prima di sostituire i dati, controllare tipi, identificatori, coordinate, riferimenti alle categorie e dimensione/numero di immagini. Un file errato deve fallire con un messaggio comprensibile, non produrre un ripristino parziale.

### Prove di accettazione

- nessun colore importato non valido altera l’HTML del marker;
- le note mostrano solo formattazione ammessa;
- valori di input malformati non interrompono l’app né sostituiscono i dati precedenti;
- i test coprono i confini fra importazione, editor e rendering.

---

## 10. Fase 6 — Pulizia TypeScript, lint e test

**Priorità: P1**

### Stato di partenza da tenere presente

Nell’archivio ristrutturato analizzato, il controllo TypeScript segnalava 51 errori, soprattutto importazioni di librerie mancanti in componenti UI scaffolding ancora inclusi nel controllo. Il lint segnalava 368 errori e 7 avvisi, in gran parte di formattazione. I numeri vanno ricontrollati sul progetto corrente prima di iniziare: costituiscono la baseline dell’archivio esaminato, non un conteggio garantito della linea Lovable attuale.

### Attività

1. Eseguire i controlli correnti e classificare gli errori per causa: codice applicativo, componenti inutilizzati, pacchetti mancanti, tipi o formattazione.
2. Verificare che ogni file UI conservato sia realmente usato.
3. Eliminare solo scaffolding dimostrabilmente inutile oppure aggiungere le dipendenze necessarie se quei componenti sono parte dell’app. Non lasciare import mancanti.
4. Correggere errori di tipi e callback, poi formattazione e avvisi.
5. Evitare l’uso di esclusioni globali da TypeScript o lint come modo per far apparire verdi i controlli.
6. Aggiungere script chiari per test, build, TypeScript e lint, se il progetto non li espone già.
7. Eseguire l’intera suite dopo le correzioni e documentare eventuali test non eseguibili nell’ambiente corrente.

### Gate qualità

La fase è completata quando:

- `tsc --noEmit` termina senza errori;
- lint termina senza errori; gli avvisi residui sono pochi, giustificati e documentati;
- l’intera suite automatica è superata;
- la build di produzione termina;
- nessun controllo è passato solo perché il file o la cartella interessata è stata esclusa in blocco.

Se una dipendenza UI viene rimossa, verificare anche che non sia usata dinamicamente o indirettamente nell’app.

---

## 11. Fase 7 — Uso statico e prova in Lovable

**Priorità: P1/P2**

### Obiettivo

Usare Lovable come ambiente pratico per sviluppare e testare l’app, mantenendo la possibilità di pubblicarla in futuro come applicazione prevalentemente statica. L’host finale non è ancora deciso; la roadmap non deve imporre GitHub Pages o un altro provider.

### Attività

1. Confermare che le funzioni fondamentali lavorino senza servizio server: mappa, modifica segnalibri, database locale, importazione/esportazione XLSX.
2. Distinguere le funzioni che richiedono rete da quelle che lavorano localmente. La cartografia e la ricerca indirizzi possono contattare servizi esterni; ciò non deve essere confuso con un backend dell’app.
3. Verificare il caricamento diretto delle rotte e dei pannelli URL-backed nell’anteprima Lovable.
4. Controllare che asset, icone, manifest, service worker e percorsi non assumano una sola base URL se l’app dovrà vivere anche sotto un sottopercorso statico.
5. Verificare il comportamento di refresh su una rotta interna. La configurazione finale può richiedere un fallback SPA specifico dell’host; non va simulato ignorando la destinazione reale.
6. Tenere separata la prova nell’anteprima Lovable dalla prova sul provider statico scelto in futuro.
7. Quando sarà selezionato l’host statico, aggiungere una verifica mirata di base path, fallback delle rotte e cache del service worker.
8. Non introdurre funzionalità cloud o login solo per rendere possibile una pubblicazione statica.

### Prove di accettazione

- Anteprima Lovable: navigazione, refresh delle schermate, import/export e salvataggio locale funzionano.
- Con rete disattivata: le funzioni locali restano accessibili; le funzioni esterne mostrano un comportamento comprensibile.
- Se un servizio mappa/geocoding non è disponibile, l’app non perde i dati locali.
- L’app non dichiara che nessun dato viene inviato online se utilizza servizi esterni per mappa o ricerca.
- La futura distribuzione statica ha un elenco esplicito di controlli da ripetere quando viene scelto l’host.

### Limite attuale

Senza una destinazione statica definitiva non è possibile certificare il comportamento finale delle rotte, dei percorsi e del service worker su quell’host. La roadmap deve lasciare questo controllo come gate futuro, non dichiararlo già superato.

---

## 12. Fase 8 — Accessibilità, privacy e documentazione

**Priorità: P2**

### Accessibilità e interfaccia

- Impostare la lingua del documento HTML su italiano (`lang="it"`).
- Verificare navigazione da tastiera nei pannelli e nei dialoghi.
- Assicurare che chiudere un dialogo restituisca il focus a un controllo sensato.
- Verificare contrasto e visibilità del focus, soprattutto su pannelli scuri e marker colorati.

### Privacy

Rivedere il testo che dice che “nessuna informazione viene inviata online”. Separare chiaramente:

- dati dei segnalibri e database che l’app conserva sul dispositivo;
- richieste di rete necessarie a caricare la mappa o cercare/restituire un indirizzo;
- dati che vengono eventualmente inviati a provider esterni, soltanto se verificati nel codice.

Non aggiungere affermazioni su invio o condivisione dei segnalibri se non provate.

### Documentazione

Aggiornare:

- README con descrizione di PoliMapP, avvio, test e build;
- guida ai backup, con XLSX come unica modalità applicativa;
- compatibilità dei file XLSX storici e limite esplicito per le immagini Excel “in cella”;
- note di rilascio e istruzioni per test manuale;
- documentazione tecnica su dati locali, provider esterni e destinazione statica ancora da definire.

Eliminare riferimenti obsoleti al backup ZIP come funzione disponibile e al parser `_localImage` come funzionalità mantenuta. Conservare invece ogni riferimento che spiega che XLSX è internamente un contenitore Open XML compresso, se utile a chi manutiene il codice.

---

## 13. Fase 9 — Prestazioni misurate, non ottimizzazioni a intuito

**Priorità: P2**

La build ristrutturata riusciva, ma generava avvisi per bundle grandi, inclusi ExcelJS e MapLibre. Un avviso sulle dimensioni non dimostra da solo un rallentamento grave: serve misurare il tempo e la rete reali.

### Attività

1. Misurare caricamento iniziale e uso su connessione mobile simulata o dispositivo di fascia modesta.
2. Verificare se librerie usate solo per import/export XLSX vengono scaricate anche quando l’utente non apre il backup.
3. Valutare il caricamento differito di funzioni pesanti solo se riduce il tempo percepito.
4. Misurare la mappa e il raggruppamento marker con insiemi di dati realistici.
5. Ripetere i test dopo ogni modifica significativa.

### Criterio di completamento

Ogni ottimizzazione proposta deve avere un prima/dopo osservabile e non deve compromettere test, accessibilità, compatibilità XLSX o funzionamento statico.

---

## 14. Piano di test finale

### Automazione

Eseguire almeno:

1. unit test per parser XLSX, coordinate, tag, foto e sanificazione note;
2. test React per primo clic, pannelli, dialoghi e focus;
3. test store/database per errori di persistenza, undo/redo e garbage collection;
4. test di importazione per ogni campione XLSX storico supportato;
5. TypeScript senza errori;
6. lint senza errori;
7. build di produzione.

### Test manuale nell’anteprima Lovable

- primo clic su ogni pannello e controllo principale;
- uso mouse e touch, ove disponibile;
- creazione, modifica, spostamento e cancellazione di un segnalibro;
- importazione ed esportazione XLSX con e senza foto;
- rifiuto di un `.zip` e messaggio esplicito;
- ricaricamento della pagina e persistenza dei dati locali;
- assenza di cancellazioni involontarie dopo errori o import non riusciti;
- mappa e geocodifica con rete disponibile e indisponibile;
- uso da tastiera e controllo del focus.

### Test su browser e dispositivi

Quando disponibili, coprire almeno un browser Chromium desktop e Safari/iPhone o un dispositivo touch rappresentativo. I comportamenti di Leaflet, pointer event, IndexedDB e file picker possono variare; una sola suite simulata non sostituisce tutte le verifiche browser.

---

## 15. Sequenza raccomandata di rilasci

### Rilascio A — Interazione e backup unico

- prima gesto senza click-through;
- XLSX come unica modalità;
- rifiuto `.zip`;
- nessuna perdita del database locale;
- test di regressione e prova manuale Lovable.

**Gate:** nessun rilascio se il primo gesto non è verificato o se la rimozione ZIP svuota dati.

### Rilascio B — XLSX storico e salvataggi

- importazione di tutti i campioni XLSX PoliMapP;
- foto standard compatibili con `ws.getImages()`;
- tag con virgole preservati;
- errori di import e persistenza gestiti;
- round-trip verificato.

**Gate:** nessun rilascio se un file valido di una versione supportata sovrascrive parzialmente il database o perde inaspettatamente campi supportati.

### Rilascio C — Robustezza e qualità tecnica

- validazione colori e sanificazione note;
- TypeScript, lint e test puliti;
- documentazione aggiornata;
- privacy e lingua corrette.

**Gate:** nessuna dichiarazione di qualità completa se i controlli statici restano in errore o se gli avvisi sono stati semplicemente nascosti con esclusioni generali.

### Rilascio D — Portabilità statica e prestazioni

- prova completa in Lovable;
- inventario dei requisiti host statico;
- misurazioni prestazionali;
- test specifici quando la destinazione di pubblicazione sarà scelta.

**Gate:** considerare “compatibilità statica verificata” solo dopo una prova sulla destinazione concreta; fino ad allora dichiararla preparata ma non certificata.

---

## 16. Criteri di chiusura del progetto

La roadmap è completata solo se tutte le condizioni seguenti sono soddisfatte:

- [ ] Il primo gesto sui controlli visibili funziona senza tap preliminare.
- [ ] I test coprono il gesto iniziale e non mostrano click-through.
- [ ] XLSX è l’unica modalità di backup dell’app.
- [ ] Il backup ZIP applicativo non è più importabile o esportabile.
- [ ] La rimozione ZIP non cancella dati o foto locali già presenti.
- [ ] Gli XLSX generati da tutte le versioni PoliMapP dichiarate supportate si importano correttamente.
- [ ] Le immagini standard ancorate vengono mantenute tramite `ws.getImages()`.
- [ ] Le immagini Excel “in cella” `_localImage` sono esplicitamente fuori ambito e non bloccano l’importazione con un crash.
- [ ] Tag, coordinate, note, categorie, macro e foto sono verificati con campioni e round-trip.
- [ ] Errori di database e importazione sono visibili e non lasciano dati a metà.
- [ ] Colori e HTML delle note sono validati e sanificati in ingresso e visualizzazione.
- [ ] TypeScript, lint, suite test e build hanno esito documentato.
- [ ] La prova nell’anteprima Lovable è completata.
- [ ] Le funzioni locali non richiedono un backend per essere usate.
- [ ] README, privacy, roadmap e istruzioni XLSX corrispondono al comportamento reale.
- [ ] La compatibilità con un host statico specifico viene dichiarata verificata solo dopo aver scelto e testato tale host.

---

## 17. Istruzione sintetica da riutilizzare in Lovable

> Migliora PoliMapP seguendo la roadmap “Roadmap per il miglioramento definitivo di PoliMapP”. Lavora prima sul codice e sui dati correnti, senza cancellare dati locali. Correggi il primo gesto dei pannelli e rimuovi direttamente importazione ed esportazione del backup ZIP applicativo, lasciando XLSX come unica modalità. Mantieni la compatibilità con le versioni XLSX generate da PoliMapP e le immagini standard lette tramite `ws.getImages()`; non implementare immagini Excel 365 “in cella” `_localImage`. Esegui ogni fase con test e criteri di accettazione espliciti, poi riferisci quali verifiche hai eseguito e quali limiti restano. Non dichiarare completata una fase se i relativi test non sono stati eseguiti o non sono superati.

---

## 18. Glossario

- **Backup ZIP applicativo:** file `.zip` specifico di PoliMapP con dati e foto, distinto dall’XLSX.
- **XLSX:** formato dei fogli Excel. La sua struttura interna usa un contenitore compresso, ma resta il formato backup scelto per l’app.
- **`ws.getImages()`:** API della libreria ExcelJS usata per leggere le immagini standard ancorate a un foglio.
- **`_localImage`:** rappresentazione interna usata da alcune versioni di Excel per immagini collocate “in cella”; è esclusa dall’ambito di compatibilità concordato.
- **DrawingML:** standard XML usato nei documenti Office, anche per descrivere immagini e loro posizione nei fogli.
- **IndexedDB:** database locale integrato nel browser.
- **Round-trip:** esportare dati e reimportarli per verificare che le informazioni siano rimaste integre.
- **Pointer event:** evento unificato per mouse, dito e penna.
- **Click-through:** un gesto destinato a un elemento attraversa un overlay e attiva invece un elemento sottostante.
- **TypeScript:** controllo statico dei tipi e dei moduli, eseguito prima che l’utente usi l’app.
- **Lint:** controllo automatico del codice per stile e possibili errori.
- **App statica:** applicazione distribuita come file web statici, senza richiedere un server applicativo per eseguire la logica principale.
- **SPA fallback:** regola dell’host che rimanda le rotte dell’app al suo documento principale quando si ricarica una schermata interna.

---

## Chiusura

Questa roadmap trasforma i rilievi del confronto in un ordine di lavoro verificabile. Le due scelte che guidano gli interventi sono chiare: backup esclusivamente XLSX con rimozione diretta della funzione ZIP, e compatibilità storica XLSX senza supporto alle immagini “in cella”. Il test nell’ambiente Lovable fa parte del lavoro; la portabilità verso una pubblicazione statica resta un obiettivo da verificare fino in fondo quando verrà scelta la destinazione concreta.
