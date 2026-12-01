# Missione e blocchi di sviluppo

## Piano di realismo in 7 fasi — 1 dicembre 2026

**Aggiornamento su richiesta:** anticipata la fase 2 per implementare otto marce
collegate alla spinta reale del modello, con dati Mercedes e calibrazione
documentata in [docs/vehicle-a45s.md](docs/vehicle-a45s.md). Implementata anche
la parte 1B sul budget condiviso di aderenza. Ripartizione fra assi,
trasferimento di carico e sospensioni restano da fare. Campione motore CC0
scaricato, elaborato e integrato come texture generica, non registrazione AMG.

Checkpoint automatico: 69 test superati; benchmark CPU ripetibile e benchmark
veicolo a 60/120/240 Hz. A 120 Hz: 0–100 in 3,908 s, 270 km/h, tutte le otto
marce visitate tra accelerazione e rilascio, frenata fino a meno di 0,3 m/s
in 36,53 m. Nessuna pretesa di validazione completa del veicolo reale.
TypeScript e build completati, `dist/` aggiornata. Menu/scena iniziale caricati
in Chrome; corretta la vecchia dicitura a sette marce. L'automazione nativa
si è bloccata durante l'avvio della prova di guida: prova su strada, ascolto
del mix e misura FPS non completati. Prossimo incremento: ripartizione delle
forze fra assi e trasferimento di carico, mantenendo questo checkpoint verificabile.

Questo piano guida i prossimi incrementi; i blocchi storici sotto restano come
registro del lavoro precedente. Ogni pezzo segue il ciclo implementazione,
test mirati, correzioni, suite completa e build. Fermarsi a un punto verificabile
lasciando margine per i bug; non avviare la fase successiva con verifiche fallite.
Le prove automatiche non sostituiscono la valutazione della guida nel browser.

1. **Fisica e aderenza dell'auto.**
   - **1A, implementato:** sterzo progressivo con la velocità, risposta graduale
     della velocità angolare, limite alla richiesta di accelerazione laterale,
     conservazione della velocità laterale e correzione limitata dall'aderenza.
     Ruote visibili coerenti con l'angolo di sterzo della simulazione.
   - **1B, parziale:** forze longitudinali e laterali con budget di aderenza
     condiviso implementato; restano distribuzione del carico fra asse anteriore e posteriore,
     sottosterzo/sovrasterzo e comportamento del freno a mano basato sugli assi.
   - **1C, da fare:** sospensioni e risposta della carrozzeria (rollio e beccheggio),
     con interpolazione, pausa e reset coerenti. Integrazione con dislivelli in fase 3.
   - Verifica: curva lenta/veloce, slalom, frenata in curva, retromarcia,
     arresto, urti, determinismo e stabilità al variare del passo temporale.
     Accettazione della sensazione di guida con un percorso ripetibile nel browser.
2. **Motore e cambio collegati alle ruote — primo incremento implementato.** Curva di coppia, rapporti,
   cambiata, freno motore, resistenze e audio guidato dallo stesso stato fisico.
   Prima integrare la trasmissione, poi calibrare le prestazioni con fonti verificate.
   Verifica: accelerazione, scalate, rilascio, regime e velocità coerenti, nessuna
   spinta artificiale durante la cambiata, retromarcia e partenza stabili.
3. **Strade e dislivelli.** Prima incroci, segnaletica e marciapiedi con collisioni;
   poi quote documentate, rampe e ponti con piano di contatto delle ruote.
   Verifica: attraversare raccordi senza salti, compenetrazioni o cadute e misurare
   i tempi di frame sullo stesso percorso prima e dopo.
4. **Traffico e pedoni.** Prima auto parcheggiate e rete di corsie; poi veicoli
   con precedenze/semafori e infine pedoni con attraversamenti.
   Verifica: percorsi raggiungibili, assenza di blocchi permanenti, arresti agli
   incroci e costo CPU con popolazione crescente.
5. **Edifici e identità di Casale.** Un percorso pilota con facciate, tetti,
   alberi, arredo urbano e punti di riferimento; poi estensione con livelli di
   dettaglio e caricamento per zone se necessario.
   Verifica: confronto con riferimenti autorizzati, scala, collisioni, memoria
   e tempi di frame. Registrare provenienza e licenze degli asset.
6. **Urti e paesaggio sonoro.** Prima risposta fisica agli impatti, poi eventuali
   danni; audio di gomme, fondo, vento, urti e ambiente con livelli coerenti.
   Verifica: impatti frontali/obliqui, nessuna creazione di energia, eventi audio
   senza duplicazioni e silenziamento durante pausa/cambio visuale.
7. **Visuale e comandi.** Input analogico, camera sensibile al movimento;
   abitacolo e specchietti in incrementi separati con budget grafico dedicato.
   Verifica: tastiera e gamepad, perdita del focus, reset, comfort della camera
   e costo delle viste aggiuntive.

### Checkpoint 1A

Modello planare semplificato su asfalto asciutto con limite laterale di 0,95 g,
passo di 2,7 m e risposta smorzata alla sterzata: sono parametri di progetto,
non dati di calibrazione della Mercedes. Il limite longitudinale, la frenata
e il cambio restano quelli del prototipo; non esiste ancora un budget di
aderenza condiviso fra frenata e curva. Il freno a mano riduce globalmente
l'aderenza laterale: la distinzione fra assi appartiene al pezzo 1B.

Sei nuovi test coprono limite laterale e raggio in velocità, inerzia nello
slalom, dissipazione laterale/freno a mano, arresto e sterzo in retromarcia,
convergenza a 60/120/240 Hz e passi temporali non validi. Verifica visiva della
nuova guida ancora da eseguire. Prossimo pezzo: 1B, dopo il checkpoint 1A.

Verifica del checkpoint: 61/61 test superati, controllo TypeScript e build Vite
completati, replay CPU di 60 secondi ripetuto cinque volte senza divergenze
nei risultati confrontati dal benchmark. `dist/` aggiornata per Go Live.
Resta l'avviso preesistente sul bundle oltre 500 kB; nessuna misura FPS eseguita.
Prova manuale prevista: curva a bassa e alta velocità, slalom, frenata,
freno a mano, retromarcia, contatto con un muro, pausa e reset.

## Missione di riferimento

Direzione ricavata dal README e dal prototipo esistente: permettere di esplorare
e guidare nel centro reale di Casale Monferrato, con geometrie geografiche
riconoscibili, guida arcade fluida e funzionamento locale senza servizi durante
la partita. La fedeltà dei dati e la qualità della guida precedono l'espansione
della mappa e l'aggiunta di contenuti.

## Blocco 1 — Fluidità e solidità della guida (priorità immediata)

- Già presenti: simulazione a passo fisso, interpolazione, minimappa precalcolata,
  geometrie statiche raggruppate e collisioni orientate con cortili.
- Implementato in questo intervento: indice spaziale statico degli edifici, con
  selezione dei candidati su tutto il movimento prima dei controlli precisi.
  I limiti degli edifici sono condivisi con i controlli dello spawn.
- Verifica automatica: confronto dei contatti indicizzati con la scansione
  completa della città reale, bordi delle celle e coordinate negative; regressioni
  esistenti per vicoli, muri sottili, rotazione, retromarcia e limiti della mappa.
- Implementato: `npm run benchmark`, replay di 60 secondi ripetuto cinque volte
  con verifica di determinismo e misure CPU separate per fisica e camera.
- Da completare: misurazione dei tempi di frame in browser su un percorso
  ripetibile, con browser, hardware e dimensione della finestra dichiarati.
- Uscita dal blocco: nessuna regressione nei contatti e misure riproducibili;
  la riduzione dei candidati non costituisce da sola una promessa di FPS.

Verifica del 17 novembre 2026: tutti i 31 test e la build TypeScript/Vite passano.
Il campionamento della città reale confronta tre orientamenti ogni 17 metri:
nessuna differenza nei contatti e candidati medi inferiori al 10% degli edifici.
Resta l'avviso Vite sul bundle 3D superiore a 500 kB. Le prestazioni grafiche e
le interazioni in browser non sono state misurate in questo intervento.

### Incremento successivo — 17 novembre 2026

35 test e build superati. Il [report CPU](docs/benchmarks/2026-11-17.json) registra
Node 22.16.0 su Apple M4: p95 di circa 0,0015 ms per tick fisico e 0,020 ms per
controllo camera nel replay. I 7.012 controlli lungo la rete stradale, in quattro
direzioni, hanno p95 di circa 0,035 ms e 2.206 correzioni. Sono misure locali,
con cache calde e overhead del timer, non una comparazione né una garanzia di FPS.
La verifica grafica resta aperta: l'ultima apertura in Chrome ha segnalato WebGL
non disponibile. Il blocco 1 resta quindi aperto per la parte di rendering.

## Blocco 2 — Leggibilità e comfort della città

- Implementata la riduzione della distanza della camera nelle modalità di guida:
  controlli dopo lo smorzamento, rispetto di altezze e cortili, margine di 0,4 m
  e campioni distanti al massimo 0,2 m. È un'approssimazione conservativa;
  la panoramica libera non usa questo vincolo. Verifica visiva ancora da eseguire.
- Migliorare le geometrie degli incroci preservando larghezze e provenienza OSM.
- Verificare in browser orbita, zoom, passaggio panoramica/guida e pausa.
- Uscita: percorso di prova tra strade strette e piazze senza camera nei muri,
  buchi nelle superfici o regressioni dei comandi.

## Blocco 3 — Estensione sostenibile della mappa

- Definire chunk caricabili, budget di memoria e livelli di dettaglio.
- Gestire insieme caricamento delle geometrie e disponibilità delle collisioni.
- Ampliare i dati soltanto dopo aver misurato caricamento e fluidità; rivedere
  la proiezione geografica se l'estensione lo richiede.
- Uscita: attraversamento dei confini tra chunk senza vuoti guidabili o contatti
  mancanti, con misure prima/dopo sulla stessa macchina.

## Blocco 4 — Identità locale e contenuti

- Punti di riferimento, vegetazione e terreno compatibili con i dati disponibili.
- Audio motore procedurale disponibile: minimo, carico, cinque marce simulate,
  retromarcia, volume e silenziamento in pausa/vista città.
- Successivamente: percorsi/obiettivi di guida, ulteriori effetti audio e modalità di input.
- Traffico e pedoni richiedono una progettazione dedicata dopo i blocchi precedenti.
- Uscita: un percorso riconoscibile e completo, con asset e attribuzioni verificati.

## Regole per proseguire

Ogni incremento deve restare giocabile, includere controlli pertinenti e aggiornare
questa roadmap. Nessuna espansione geografica prima delle misure del blocco 1.
La città è attualmente statica: per cambiare edifici a runtime occorre sostituire
l'array e gli oggetti modificati, così da ricostruire indice e limiti memorizzati.

## Incremento richiesto — 24 novembre 2026

Su richiesta esplicita di ampliare la mappa, esteso il rettangolo giocabile a
circa 1,9 × 1,7 km, mantenendo il caricamento locale statico. Nuovi dati OSM:
1.679 edifici, 1.205 tratti stradali e 136 aree; importazione migliorata per
verde, acqua e multipoligoni incompleti. Minimap aggiornata con le superfici.
49 test e build superati; controllata la panoramica in Chrome con Go Live.
Confronto CPU e buffer salvato in `docs/benchmarks/2026-11-24-map-expansion.json`.
Questo incremento anticipa l'espansione prevista dal blocco 3 per richiesta
dell'utente: non chiude i requisiti su streaming, tempi GPU o FPS. Prossimo
passo: percorso di misura ripetibile nei quartieri aggiunti e gestione dei
confini, prima di ampliare ulteriormente il territorio.
