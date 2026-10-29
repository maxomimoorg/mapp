# Compatibilità XLSX di PoliMapP

## Layout riconosciuti

| Layout | Colonne e fogli | Evidenza disponibile |
|---|---|---|
| Storico riconosciuto dal parser | `#ID`, `TagList`, `Priorita`, `Plus Code`; foglio `Legenda` | Campione sintetico nei test, non un backup originale |
| Attuale 2.0 | `ID`, `Tag`, `Coordinate`, `Latitudine`, `Longitudine`, `Indirizzo plus-code`; `Categorie e Macro`, `Tag`, `Impostazioni` | File prodotti dall'esportatore e reimportati nei test |
| Foglio modificato | Colonne riordinate, numeri con virgola, formule con risultato, hyperlink e rich text | Campione sintetico nei test; salvataggio reale in Excel/LibreOffice ancora da provare |

La verifica sui backup originali delle release precedenti e su un file risalvato in Excel/LibreOffice è stata saltata su richiesta dell'utente. La Fase 3 prosegue sulla base dei campioni sintetici e delle prove del formato corrente: la compatibilità con **tutte le versioni effettivamente pubblicate** non viene dichiarata verificata e non blocca le fasi successive.

## Regola dei tag

- Colonna storica `TagList`: un tag per riga. Una singola riga `arte, cultura` resta un unico tag, anche senza il foglio `Tag`.
- Colonna attuale `Tag`: i nomi completi nel foglio `Tag` sono riconosciuti prima dei separatori virgola e punto e virgola. Si preferisce il nome completo più lungo.
- Più righe nella cella: ogni riga è un tag e mantiene le virgole interne.
- Nel formato attuale, un nome con virgola non presente nel foglio `Tag` è ambiguo: aggiungerlo al foglio `Tag` oppure inserirlo su una riga separata da altri tag. Un nome isolato si preserva tramite il dizionario.

Il formato di esportazione resta **2.0**: nessun cambiamento di schema, solo correzione della lettura storica.

## Foto e dati incompleti

- Le immagini standard DrawingML ancorate nella colonna `Foto` sono lette con `ws.getImages()` e associate alla riga corretta, anche nei layout storici.
- Le immagini Excel 365 “in cella” (`_localImage`) non sono supportate; nessun parser specifico è previsto. Per il backup usare immagini standard ancorate.
- Una riga senza coordinate valide viene scartata con un errore nel riepilogo; le coordinate non sono inventate. Il Plus Code completo può fornire le coordinate se mancanti, in un foglio con intestazioni coordinate riconosciute.
- Priorità assente: 50; categoria assente: nessuna; note assenti: vuote; data creazione assente: momento della lettura; data modifica assente: data creazione.
- File danneggiato o con intestazioni coordinate mancanti: errore prima del salvataggio. I controlli di salvataggio atomico appartengono alla Fase 4.

## Controlli di sicurezza dell'importazione

- La modalità **Sostituisci** rifiuta il file se contiene righe con coordinate non valide o foto illeggibili: nessuna cancellazione dei dati attuali. **Aggiungi** può recuperare le righe valide e riporta quelle scartate nel riepilogo.
- ID duplicati di categorie o macro: importazione rifiutata prima del salvataggio. Gli ID segnalibro non riconosciuti vengono sostituiti da UUID con avviso.
- Limiti prudenziali introdotti per proteggere il dispositivo: file XLSX 50 MB, singola foto 10 MB, totale immagini 100 MB e massimo 1000 ancoraggi. Questi valori sono scelte iniziali dell'app, non limiti del formato XLSX.
- Il limite del file viene controllato prima della lettura; i limiti delle immagini dopo la decodifica ExcelJS. Non è una garanzia contro qualsiasi archivio compresso ostile.
- Colori non HEX: grigio predefinito con avviso. Note HTML: rimozione dei contenuti non ammessi prima del merge e del salvataggio; restano formattazione di base e link http(s), email e telefono.

## Prove automatiche

`src/test/xlsx-compatibility.test.ts` verifica il layout storico ricostruito, un singolo tag con virgola senza dizionario, tag multilinea e nomi noti, foto standard, campi comuni nel passaggio storico → attuale → reimportazione, celle modificate, righe incomplete e file danneggiati.

`src/test/xlsx-cell-images.test.ts` verifica inoltre le foto standard correnti, categorie ambigue, coordinate, macro e tag non usati.