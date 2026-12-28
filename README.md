# CasalDrive

## Bordi delle strade extraurbane — 28 dicembre 2026

Su 281 tratti la scena aggiunge banchine in ghiaia, fossi con argini erbosi,
7.082 delineatori e 749 pannelli a freccia. La lunghezza complessiva
dei margini trattati è circa 256 km, contando separatamente i due lati.
Questi elementi sono stimati dalla geometria delle strade e dai dati
circostanti. Vengono esclusi ponti, gallerie, rotatorie, strade illuminate
e tratti vicini agli edifici. Le interruzioni preservano accessi e percorsi.

La geometria segue il caricamento a settori da 200 m. I fossi sono simulati
in rilievo senza scavo nel terreno fisico. La luminosità degli inserti
rossi e bianchi cresce al buio e simula la riflessione senza luci aggiuntive.
Per il controllo CPU sulla curva di Strada Pontestura eseguire
`node --import tsx scripts/benchmarkDriving.ts --rural`.

## Protezioni sulle rampe — 28 dicembre 2026

Il gioco stima guardrail e muri di sostegno dai profili della carreggiata
e dalla distanza dagli altri percorsi. Sulle rampe genera circa 15,5 km
di guardrail e 15,2 km di muri, sommando i due lati. Le interruzioni lasciano
spazio agli accessi laterali e ai sottopassi. Le posizioni sono indicative.

Lo stesso insieme di segmenti serve per la grafica, gli urti e la telecamera.
Le strutture sono raggruppate per celle di un chilometro e le collisioni
consultano una griglia di 16 m. Il traffico automatico percorre ancora
circuiti a terra. Il passaggio del giocatore sul piano superiore lascia
scorrere le auto sotto il cavalcavia.

Per misurare il costo CPU sul cavalcavia di via Francesco Negri usare
`node --import tsx scripts/benchmarkDriving.ts --bridge`. Senza l'opzione
la prova parte da Piazza Castello. Entrambe usano Babylon NullEngine.

## Quote dei ponti e passaggi coperti — 28 dicembre 2026

Il gioco ricostruisce i profili dei 147 tratti OSM classificati come ponti
nella regione. Nei 57 incroci tra ponti e altri percorsi e nei quattro sopra
gallerie ripristinate, il piano superiore sale di 5,6 m rispetto al terreno.
Le rampe seguono la rete con un incremento massimo del 6% rispetto alla
pendenza locale del terreno. Sui ponti senza incroci stradali il profilo
conserva la quota interpolata degli appoggi sopra gli avvallamenti e introduce
una lieve curvatura. La griglia altimetrica di 50 m non risolve le singole opere.

Cinque tratti carrabili con `tunnel=yes` provengono dagli estratti OpenStreetMap
del progetto, conservati per questi tratti in `src/geo/tunnelWays.ts`.
Altri cinque attraversano edifici con `tunnel=building_passage`. Per liberare
l'uscita di via Agostino Ubertis il limite nord è avanzato di circa 10 m.

Il [rapporto sulle quote](docs/benchmarks/2026-12-28-grades.json) si rigenera con
`node --import tsx scripts/auditGrades.ts`. Il controllo interseca un raggio
verticale con la geometria all'incrocio degli assi. Lo spazio libero minimo
simulato è 5,10 m sotto gli impalcati e 4,76 m nei quattro incroci in galleria.
I valori sono stime di gioco. Le restrizioni OSM `maxheight` sono elencate
separatamente. La verifica riguarda i percorsi presenti nei dati del gioco
e non comprende rilievi sul posto o un censimento dei passaggi ferroviari.

## Casale e le colline del Monferrato — 28 dicembre 2026

Il menu **Partenza** permette di iniziare da Casale, Terruggia, San Giorgio
Monferrato, Rosignano Monferrato, Cella Monte, San Germano, Borgo San Martino
e Frassineto Po. In pausa, **Spostati a** cambia la località e **R** riporta
alla partenza selezionata. Il cambio località azzera il viaggio.

La regione copre un rettangolo di 14,92 × 10,70 km (159,60 km²), con
11.681 edifici, 5.099 tratti stradali e pedonali di base e 1.103 appezzamenti
agricoli. I confini delle 316 aree a vigneto seguono OpenStreetMap.
L'orientamento dei filari è stimato dal bordo più lungo di ogni appezzamento.
Le quote provengono dal DEM Mapzen già usato per il centro, su griglia di
50 m. Gli incroci e la percorribilità non sono stati rilevati sul posto.

La rete stradale, il terreno e i volumi principali vengono letti all'avvio.
Durante la guida la scena esclude i gruppi di geometrie oltre 1.500 m.
I dettagli stradali vengono costruiti in settori da 200 m, con priorità
immediata entro 335 m, precaricamento fino a 650 m e rilascio oltre 850 m.
La distanza si misura dal margine del settore. La vista generale conserva
la geografia regionale. Traffico e pedoni rimangono concentrati nel centro.

Confronto CPU a veicolo fermo a Piazza Castello su 600 frame dopo 120 di
riscaldamento. La versione regionale ha registrato 3,17 ms mediani e 3,82 ms
al 95° percentile con NullEngine. La variante di controllo senza estensione
né caricamento a settori ha registrato 12,72 e 16,99 ms. Per replicare usare
`npm run benchmark:driving` e `npm run benchmark:driving -- --core`.
Queste prove non misurano il caricamento iniziale, i trasferimenti fra
località, il costo GPU o gli FPS reali.

## Pedoni e controllo prestazioni — 28 dicembre 2026

Durante la guida **F3** mostra o nasconde gli FPS medi, il tempo del 95°
percentile, il fotogramma più lento e il numero di frame oltre 50 ms
negli ultimi due secondi di campionamento. Pausa, Vista città e finestre
inattive sono escluse. Su Mac può essere necessario premere Fn + F3.

Il controllo funziona anche a pannello chiuso. Dopo due intervalli sotto
38 FPS con P95 oltre 26 ms, la risoluzione interna scende di 10 punti
percentuali fino al 70% della scala iniziale. Risale di un passo dopo
cinque intervalli sopra 54 FPS con P95 sotto 22 ms. Il profilo di
partenza viene ripristinato al riavvio del gioco.

I pedoni seguono percorsi brevi sui marciapiedi e sulle strisce con due
rampe. Prima di attraversare verificano i veicoli in arrivo e, dove
disponibile, il tempo residuo del rosso veicolare. I percorsi si ripetono.
La simulazione pedonale è locale entro 190 m, con un massimo di 48 figure
visibili entro 155 m in una sola mesh. In Vista città i pedoni sono nascosti.

Per confrontare il costo CPU delle versioni eseguire `npm run benchmark:driving`.
La prova usa 120 frame di riscaldamento e 600 misurati a veicolo fermo
nella piazza iniziale. NullEngine non misura la GPU né gli FPS del browser.

## Traffico urbano — 28 dicembre 2026

Durante la guida circolano 55 veicoli su 15 percorsi chiusi ricavati dalla
rete locale. Tre auto seguono un circuito limitato a Piazza Castello, con
velocità massima di 20 km/h. Le corsie riservate alle destinazioni locali
rimangono escluse dai percorsi di attraversamento. Le frecce anticipano le
svolte e le uscite dalle rotonde. Se il punto di partenza è occupato quando
premi R, il gioco riposiziona il veicolo in conflitto su un tratto libero.
La pausa e Vista città sospendono il movimento. Il ciclo dei semafori segue
l’orologio e viene condiviso fra le luci e i conducenti.

I percorsi collegano vertici stradali comuni, rispettano i sensi unici
e tengono conto delle corsie di sosta. Sono esclusi i ponti, le aree
pedonali e i tratti troppo stretti. I conducenti rallentano nelle curve,
davanti alle code, agli stop e alle precedenze mappate. Il sistema usa
collisioni fra veicoli, senza simulare danni o sorpassi. I flussi e le
priorità sono semplificati e non rappresentano dati di traffico in tempo reale.

## Auto in sosta — 28 dicembre 2026

Per vedere i parcheggi dalla panoramica scegli «Vista città» e «Piazza Castello».
Le auto occupano una parte degli stalli stimati della piazza e delle fasce di
sosta parallela indicate su Via Candido Poggio, Viale Giovanni Giolitti,
Viale Morozzo San Michele e Via Giovanni Lanza. La disposizione è simulata,
ripetibile a ogni avvio e indipendente dall'ora reale.

Tre sagome e dieci tinte condividono sei mesh tramite istanze Babylon.js.
I veicoli fermi seguono la pendenza del terreno. Le loro impronte vengono
aggiunte alle collisioni di guida e della telecamera solo nella scena di gioco.

## Via Roma — 28 dicembre 2026

In «Vista città» scegli «Via Roma» per guardare lungo il tratto pedonale fra
i Portici Lunghi e i Portici Corti Romeo Giovannacci. I percorsi OSM 81073850
e 81073846 e i contorni di sette edifici provengono dai dati locali.
Profondità, campate, finiture e vetrine sono ricostruzioni indicative.
Le luci sotto i portici seguono il ciclo giorno e notte. I passaggi sono
pedonali e le collisioni dell’auto conservano i perimetri originari.

## Centro storico — 27 dicembre 2026

Il selettore di Vista città permette di visitare il Castello dei Paleologi,
Piazza Castello, il Duomo di Sant’Evasio e la Torre Civica. «Tutta la città»
ripristina la panoramica.

I modelli mantengono le impronte OpenStreetMap e i quattro cortili del Castello.
Il [portale del Castello](https://comune.casale-monferrato.al.it/il-castello-del-monferrato/)
è allineato al percorso pedonale 560649223. Per il [Duomo](https://comune.casale-monferrato.al.it/vivere-il-comune/luoghi/cattedrale-di-santevasio/)
la prima parete dell’impronta determina l’orientamento della facciata.
Altezze, decorazioni e coperture sono indicative. Gli stalli di 2,5 × 5 m
sono stimati lungo le corsie di servizio nelle aree OSM 4703602 e 53775143.

## Torre Civica di Santo Stefano — 27 dicembre 2026

Da «Esplora dall’alto» o «Vista città» si può scegliere «Torre Civica». La camera si sposta verso il quadrante. Si può ruotare con il mouse
e regolare lo zoom senza cambiare la posizione del veicolo.

La base e i 60 m totali seguono la via OSM 305853108. Le bifore, la loggia
ottagonale, il colonnato e il cupolino seguono la
[descrizione del FAI](https://fondoambiente.it/luoghi/torre-civica-102364).
Per le due campane e la struttura in mattoni si veda anche la
[guida del Comune](https://comune.casale-monferrato.al.it/wp-content/uploads/sites/155/2025/03/Guida-ai-Musei-e-Monumenti-di-Casale-Monferrato1.92-MB.pdf#page=6).
Proporzioni intermedie, decorazioni, illuminazione e ripetizione del quadrante
sulle quattro facce sono scelte illustrative. L’orologio segue il fuso
Europe/Rome. Il modello non modifica la geometria delle collisioni.

## Vegetazione di Casale — 27 dicembre 2026

Il gioco conserva gli assi di 93 filari OSM e distingue parchi, giardini
e boschi dalle altre aree verdi. Per rigenerare questi dati da
`public/data/source.geojson` usare `npm run osm:vegetation`. La distribuzione
dei singoli alberi è deterministica e illustrativa. I filari hanno priorità
sulla vegetazione generata nelle aree. Il posizionamento considera terreno,
carreggiate, percorsi, cordoli, edifici, zone d’acqua, piazze e arredo urbano.

Con i dati locali completi vengono disegnati 704 alberi su 76 filari, 701 in
parchi e giardini e 8.731 nei boschi. Dove manca spazio il tronco viene
omesso. La vegetazione è visiva e non introduce collisioni. Due modelli 3D
con variazioni di scala, orientamento e colore sono replicati per zona con
le thin instance di Babylon. Il [benchmark](docs/benchmarks/2026-12-27-trees.json)
si riproduce con `npm run benchmark:trees` e misura solo CPU e geometria.
La scena sintetica su Vite è in `/scripts/streetPreview.html#trees`.

## Ingressi delle rotatorie — 27 dicembre 2026

Il gioco segue i tratti di accesso verso l’anello per orientare i segnali
di precedenza. Le uscite a senso unico sono escluse. Le strade a doppio
senso ricevono i triangoli sulla sola metà in ingresso, tenendo conto
della sosta parallela indicata. La posizione arretra in presenza di zebre.
Sulla mappa inclusa si contano 659 triangoli e 148 pali con segnale di
precedenza e disco blu. Di questi, 41 corrispondono a punti di precedenza
OSM e 107 sono stimati. Posizioni esatte dei pali, dischi e vernice sono
illustrative. La scena sintetica è in `/scripts/streetPreview.html#entry`.

## Ponti e sottopassi — 27 dicembre 2026

Linee di margine e corsie seguono il profilo stimato del ponte. Gli impalcati
in curva usano gli stessi raccordi di vernice e parapetti. Sui 33 tratti
carrabili contrassegnati come ponti, 29 ricevono segnaletica simulata.
I 15 nuovi lampioni sono distribuiti sui ponti indicati come illuminati.
Il marciapiede esplicito sul lato destro della via OSM 34135276 si estende
per circa 239 m, con larghezza stimata di 1,6 m. I percorsi pedonali mappati
separatamente non vengono duplicati. La quota resta interpolata fra le
estremità e la fisica di guida è invariata. Scena di prova su Vite in
`/scripts/streetPreview.html#bridge`.

## Continuità dei margini e delle rotatorie — 27 dicembre 2026

Le 63 vie OSM delle rotatorie formano 49 anelli, di cui 7 composti da più
vie. I raccordi usano la tangente comune solo sui percorsi chiusi con larghezza
uniforme e prosecuzione univoca. Gli ingressi non aggiungono più un disco
di asfalto sul nodo condiviso. Il test sulla mappa locale conta 49 circuiti
chiusi di cordolo. Le linee di margine vengono ritagliate presso gli ostacoli
e le zebre, con raccordi sugli angoli. Sulla mappa inclusa la lunghezza totale
delle strisce laterali passa da 259,8 a 291,5 km, contando entrambi i lati.
Si tratta di vernice simulata. I dati del [benchmark](docs/benchmarks/2026-12-27-junctions.json)
includono le coordinate della mappa di illuminazione notturna, assenti dal
precedente benchmark stradale. Nessuna misurazione degli FPS.

## Avvio — 27 dicembre 2026

La schermata di avvio è visibile già al caricamento dell’HTML. La barra
indica la fase in corso su sette, senza stime di tempo. Il menu con «Gioca»
e «Esplora dall’alto» compare dopo la preparazione della mappa, della scena
e di un fotogramma per ciascuna delle visuali di guida e panoramica. La
minimappa viene preparata in parallelo all’avvio. Il browser può precaricare
il campione del motore, mentre l’audio si attiva con il primo gesto. In caso
di errore grafico definitivo compare «Riprova».

## Incroci, carreggiate e illuminazione — 27 dicembre 2026

Le superfici stradali a quota terreno con materiali diversi vengono ritagliate
prima della triangolazione sul DEM. Hanno priorità le carreggiate rispetto ai
percorsi pedonali, le strade ordinarie rispetto agli accessi di servizio e,
a parità di categoria, le strade più larghe. Gli impalcati restano separati.
Ricalcolate 147 larghezze stimate da sorgente locale con `npm run osm:widths`.
Per le rotatorie a corsia singola si stimano 5–5,5 m, per la sosta parallela
mappata 2 m per lato. Le misure esplicite hanno precedenza.

Nuovi margini bianchi, cordoli interni ed esterni delle rotatorie e marciapiedi
stimati sulle strade urbane compatibili prive di indicazioni. I cordoli sono
visivi. Le lanterne seguono i sensi di marcia e alternano 26 s di verde,
4 s di giallo e 2 s di rosso comune per cambio fase. I tempi sono simulati.
Di notte tutti i lampioni entro 300 m dall’auto illuminano il piano stradale
con una mappa di luce condivisa da 512 × 512 texel. La mappa si ricentra
ogni 12 m con un margine di anticipo e una dissolvenza esterna fino a 352 m
dal centro della mappa. Tre luci dinamiche aggiungono dettagli locali su auto
e superfici verticali. La proiezione planare non calcola ombre o occlusioni
fra piani sovrapposti. Posizioni, vernice e geometria non sono un rilievo della città.

La scena sintetica `/scripts/streetPreview.html` su Vite consente di esaminare
anche incrocio, rotonda e modalità notturna. Il [benchmark stradale](docs/benchmarks/2026-12-27-streets.json)
misura la preparazione e i buffer in NullEngine. Non misura gli FPS.

## Strade, materiali e marciapiedi — 6 dicembre 2026

Asfalto con grana e variazioni irregolari, pavimentazione a lastre per percorsi
pedonali e piazze, texture distinte per cordoli e vernice. Materiali procedurali
locali, senza download; ripetizione metrica e filtro anisotropico.

Segnaletica orizzontale continua attraverso i nodi OSM corti, separatori sulle
strade a più corsie anche a senso unico, esclusione delle strisce longitudinali
in prossimità delle zebre, linee d'arresto e triangoli di precedenza dai nodi
mappati. Cartelli STOP ottagonali, precedenza con punta in basso e cartelli di
attraversamento con pittogramma; pali dietro le targhe per mantenerle leggibili.
Le posizioni dei nuovi cartelli di attraversamento sono stimate.

Marciapiedi raccordati ai vertici delle strade, con controllo dell'intero pannello
contro edifici e strade trasversali. Larghezza e quota leggono i tag disponibili;
default illustrativo 1,6 m e cordolo a 14 cm sopra l'asfalto. Presso gli
attraversamenti mappati la quota scende a 2 cm, con transizione di 1,8 m.
Superfici e bordi seguono il DEM. Cordoli e rampe restano geometria visiva:
non modificano il contatto ruota/terreno o introducono nuove collisioni.

Controllo visivo in Chrome: città, breve guida e pausa; scena sintetica dedicata
per texture, rampe, raccordi e cartelli. Disponibile con Vite in
`/scripts/streetPreview.html`, esclusa dalla build di gioco.
`npm run benchmark:streets` misura preparazione CPU e buffer della segnaletica
sulla mappa completa; rapporto in
[docs/benchmarks/2026-12-06-streets.json](docs/benchmarks/2026-12-06-streets.json).
Verifica: 98 test superati, TypeScript e build completati, `dist/` aggiornata
per Go Live. Resta l’avviso Vite preesistente sul bundle grande.
Nessuna misura FPS o ricostruzione certificata della segnaletica reale.


## Fedeltà della mappa — 6 dicembre 2026

Priorità attuale: mappa e fedeltà della città; la macchina è approvata e resta
invariata. Integrati i tag OSM dei tetti: 8 a due falde, 8 a padiglione e 2
esplicitamente piatti. Le falde rispettano impronte, cortili e altezza complessiva;
nessuna forma viene attribuita agli altri 5.344 edifici privi di tag supportati.
La salita del tetto è stimata quando manca `roof:height` (tutti i 16 casi locali).
L'asse segue l'inviluppo orientato dell'edificio e `roof:orientation`; sugli
edifici complessi non equivale a una ricostruzione architettonica rilevata.

`npm run benchmark:roofs` confronta la geometria con terreno prima/dopo:
589 batch invariati, 128.256 → 128.764 triangoli (+0,40%), circa 67 kB in più
prima della compattazione. Rapporto in
[docs/benchmarks/2026-12-06-roofs.json](docs/benchmarks/2026-12-06-roofs.json).
Verifica: 92 test superati e build TypeScript/Vite completata; `dist/` aggiornata
per Go Live. Resta l’avviso Vite preesistente sul bundle grande.
Nessuna misura FPS. La camera conserva il volume prudenziale fino all'altezza
massima; le collisioni planari non cambiano. Verifica visiva nel browser ancora
da eseguire. Prossimi incrementi: incroci e quote autonome di ponti/rampe,
poi parti di edificio e punti di riferimento documentati.


A local arcade driving prototype built with Vite, React, TypeScript and Babylon.js.
Three.js is used only for polygon geometry preparation, not rendering.
Application code retains the existing GPL-3.0
license in `LICENSE`.

Development priorities and acceptance criteria are tracked in [ROADMAP.md](ROADMAP.md).

## Cambio automatico — 4 dicembre 2026

Ripresa dall'andatura di crociera con scalate più pronte e limite ai giri della
marcia inferiore per evitare oscillazioni. Un rapporto troppo lungo dopo un
rallentamento può superare il tempo di attesa, completando comunque la cambiata
in corso. Riattacco della frizione progressivo al posto del salto di coppia
25% → 100%. Il regime di lancio è limitato a prima e retromarcia: nelle altre
marce i giri seguono il rapporto e la velocità. Taratura di gioco, non software
originale del cambio Mercedes.

## Ultimo ampliamento — 4 dicembre 2026

Mappa estesa a **6,75 × 6,01 km** (circa **40,6 km²**, 2,05 volte la versione
precedente): **5.362 edifici, 2.941 tratti stradali e 541 aree**. Confini:
`45.110, 8.405, 45.164, 8.491`. Il terreno incluso copre l'intero rettangolo.
L'importatore scarica le aree grandi in quattro riquadri e unifica gli elementi
per tipo e identificativo OSM prima di ricostruire gli edifici con cortili.
Le etichette restano esclusivamente nell'HUD e nella minimappa.
I conteggi nelle sezioni successive si riferiscono agli aggiornamenti precedenti.

## Mappa ampliata — 4 dicembre 2026

Copertura estesa a circa **4,6 × 4,3 km**, 6,28 volte l'area precedente:
**3.820 edifici, 2.467 tratti stradali, 353 aree** da un nuovo download OSM.
Nuovi confini predefiniti: `45.118, 8.425, 45.157, 8.483` (sud, ovest, nord, est).
Il DEM incluso copre la nuova area. La camera panoramica adatta distanza di
visibilità e nebbia alla mappa ampliata. I nomi di vie e piazze compaiono solo
nell'HUD e nella minimappa; le etichette sovrapposte alla scena 3D sono rimosse.
Priorità di sviluppo: completare la copertura della mappa prima dei dettagli.

## Guida arcade — 4 dicembre 2026

Sterzo e frenata hanno ora budget di aderenza separati: frenare non annulla
la capacità di curvare. Risposta dello sterzo più rapida e aderenza laterale
arcade a 14,5 m/s²; il freno a mano riduce la presa laterale ma mantiene la
rotazione richiesta. Questo sostituisce il precedente cerchio di aderenza
condiviso descritto nelle sezioni storiche. Test di frenata con curva a destra
e sinistra verificano rallentamento e deviazione superiore a 4 m in un secondo
partendo da 90 km/h. La taratura è arcade, non una simulazione AMG certificata.

## Mappa e dimensioni — 4 dicembre 2026

Analisi del metodo e limiti delle fonti in [docs/map-method.md](docs/map-method.md).
Corrette 84 altezze stimate in base alla tipologia di edificio; provenienza
registrata per tutte le altezze. Le fondamenta considerano anche dossi interni
all'impronta e attraversamenti del reticolo altimetrico. Aggiunto il supporto alle
larghezze esplicite delle singole corsie. `npm run map:audit` produce il rapporto
sulle fonti dimensionali, sulle pendenze e sulle fondamenta da verificare.
Il terreno attuale è già altimetrico, su griglia a 50 m: le sezioni storiche sotto
che descrivono una città piatta precedono questa integrazione. Il DTM regionale
a 5 m è una fonte individuata, non ancora integrata.

## Realismo — fisica e trasmissione AMG, 1 dicembre 2026

La [scaletta in sette fasi](ROADMAP.md) parte dalla fisica. Il pezzo 1A introduce
sterzo progressivo, inerzia nella rotazione e correzione dello scivolamento
laterale limitata dall'aderenza. L'angolo visibile delle ruote segue quello usato
dalla simulazione. L'incremento successivo collega un cambio a **otto marce**
alla forza alle ruote, usando massa, pneumatici e massimi di coppia/potenza
documentati. Frenata e curva condividono ora un budget di aderenza. Restano da
sviluppare sospensioni, trasferimento di carico e ripartizione dinamica fra assi.

HUD e audio leggono giri e marcia dalla fisica. Un loop motore generico CC0,
scaricato e adattato, si aggiunge alla sintesi: **non è una registrazione AMG**.
Fonti, parametri stimati e limiti sono in [docs/vehicle-a45s.md](docs/vehicle-a45s.md).
Il benchmark a 120 Hz misura 0–100 in 3,91 s, limite 270 km/h e frenata da 100
a meno di 1,1 km/h in 36,53 m: risultati della simulazione, non prove reali.
Eseguire `npm run benchmark:vehicle` per ripetere la misura.
Verifiche: 69 test superati, TypeScript e build completati. Scena/menu caricati
in Chrome; prova di guida e ascolto del mix non completati per un blocco
dell'automazione del browser. Rimane l'avviso Vite preesistente sul bundle grande.

## Run on macOS

Install Node.js 22 LTS (or a newer supported LTS) and npm, then:

```sh
npm install
npm run dev
```

Open **http://localhost:5173**. A desktop keyboard and a WebGL2-capable browser are
required. No account, backend, API key or database is needed. Dependencies need
network access at install time; gameplay uses only local assets.

```sh
npm test          # physics and OSM conversion regression tests
npm run benchmark # repeatable CPU simulation and camera collision measurements
npm run benchmark:scene # Babylon static mesh counts and geometry buffer sizes
npm run build    # strict TypeScript check + production bundle in dist/
npm run preview  # serve the production build
```

During initial development Node was not on the terminal PATH. A temporary runtime
was used at `/tmp/node-v22.16.0-darwin-arm64/bin`; installing Node normally is
recommended. For the current session only, that runtime can be used with:

```sh
export PATH=/tmp/node-v22.16.0-darwin-arm64/bin:$PATH
```

## Anteprima con Go Live (VS Code)

Apri la cartella `casaldrive` in VS Code e installa l'estensione **Live Server**
di Ritwick Dey, consigliata dal workspace. Dal terminale esegui:

```sh
npm install       # solo al primo avvio
npm run build
```

Premi **Go Live** nella barra di stato e apri **http://127.0.0.1:5500/**.
La configurazione `.vscode/settings.json` serve direttamente `dist/`.
L'`index.html` nella radice è l'ingresso di Vite: Live Server non compila TSX.
Usa il pulsante Go Live e l'URL sopra per aprire la versione compilata.

Per ricompilare automaticamente durante le modifiche, lascia in esecuzione
`npm run build:watch` mentre Go Live è attivo. In alternativa, `npm run dev`
offre il server di sviluppo Vite su **http://localhost:5173**.

## Motore 3D: Babylon.js

Il rendering usa **Babylon.js 9.37.2**. È una scelta progettuale per evolvere un
gioco 3D nel browser: offre scene, camere e un ecosistema per fisica, animazioni
e risorse 3D. Non implica un miglioramento FPS misurato.

| Opzione | Valutazione per CasalDrive |
| --- | --- |
| [Babylon.js](https://www.babylonjs.com/specifications/) | Scelto come motore di gioco 3D, con camere e gestione della scena integrate. |
| [Three.js + Rapier](https://threejs.org/manual/pages/physics.html) | Alternativa valida e flessibile; richiede comporre i sistemi del gioco. Rapier è un motore fisico, non un renderer. |
| [Phaser](https://phaser.io/oss/docs/phaser/getting-started/what-is-phaser) | Orientato al 2D; non adatto come base principale di questa città 3D. |

Babylon gestisce effettivamente rendering WebGPU/WebGL, materiali, luci, nebbia, auto,
camere di guida e camera orbitale. React gestisce menu e HUD. La triangolazione
OSM già verificata usa ancora le utility geometriche di Three.js: i buffer vengono
copiati una volta in mesh Babylon, conservando cortili, colori e scala metrica.
React Three Fiber e drei sono stati rimossi.

La fisica arcade a 120 Hz e le collisioni esistenti restano attive. Havok,
sospensioni e rigid body non sono abilitati da questa migrazione. Non sono
richiesti CDN o servizi esterni durante il gioco; la build funziona con Go Live.

Verifica della migrazione: 41 test automatici, inclusi due test Babylon con
NullEngine su geometrie, guida, pausa, reset, camere e rilascio della scena.
La verifica visiva e delle prestazioni GPU resta da eseguire: il collegamento
al browser non era disponibile nella sessione di migrazione.

## Ottimizzazioni Babylon

La scena applica le [ottimizzazioni documentate da Babylon](https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene/):

- Mesh statiche con matrici e bounding box già calcolati; il frustum culling resta
  attivo mentre l'auto attraversa la città.
- Superfici dello stesso materiale raggruppate in celle da 200 metri, vertici
  duplicati unificati conservando normali e colori, indici a 16 bit dove possibile.
- Materiali congelati dopo la preparazione degli shader. Le luci dei freni restano
  modificabili; cambio camera e ripristino del contesto GPU riabilitano la preparazione.
- Picking automatico disattivato: i comandi operano sul canvas, non sulle mesh.
- Ciclo Babylon arrestato in pausa o con scheda nascosta. Riparte per modifiche,
  resize, ritorno alla scheda e ripristino GPU, senza recuperare tempo di simulazione
  trascorso in pausa. Il caricamento iniziale degli shader completa il primo frame.

Sul dataset incluso, il [confronto riproducibile](docs/benchmarks/2026-11-24-babylon.json)
registra **66 → 47 mesh statiche**, **138.058 → 60.693 vertici** e
**4.929.992 → 2.307.712 byte di buffer geometrici** (-53,19%). I **46.330 triangoli**
restano invariati. Si tratta di dati della geometria, non di misure della memoria
GPU totale o degli FPS. La compattazione aggiunge un passaggio di preparazione
all'avvio per ridurre i dati mantenuti durante il gioco.

`npm run benchmark:scene` ripete la misura sul dataset corrente senza richiedere
WebGL. La suite comprende 44 test: include cortili, materiali e limiti dei batch,
conservazione dei triangoli e arresto/ripresa del render loop. La verifica visiva,
dei tempi GPU e del ripristino reale del contesto resta da eseguire nel browser.

## Primo aggiornamento grafico

Le carreggiate usano asfalto antracite quasi nero, con texture di grana e normal
map procedurali da 256 × 256 pixel, generate localmente senza download. Le UV
seguono le coordinate della città con ripetizione ogni quattro metri: il disegno
resta continuo fra tratti stradali e incroci. Mipmap e filtro anisotropico 4×
limitano lo scintillio a distanza; percorsi pedonali e piazze restano distinti.

La luce solare è calda, il riempimento ambientale è azzurro e la resa usa tone
mapping ACES. Vernice e vetri dell'auto hanno riflessi speculari differenziati.
Su renderer compatibili, due cascades da 1024 pixel producono ombre filtrate di
edifici e auto entro 180 metri dalla camera di guida. La panoramica disattiva le
ombre; i renderer senza supporto CSM mantengono illuminazione e materiali.
Le ombre aggiungono passaggi GPU: gli FPS non sono stati misurati.

Build completata e 45 test superati, incluso il controllo delle UV agli incroci.
Verifica visiva effettuata in Chrome su Go Live nella visuale di guida iniziale:
asfalto, texture e ombre sono visibili. Il benchmark geometrico precedente alle
texture resta un confronto storico; `npm run benchmark:scene` include ora anche
le UV aggiunte, ma non misura texture e shadow map.

## Mappa ampliata — 24 novembre 2026

Nuovo download OpenStreetMap: **1.679 edifici, 1.205 tratti stradali e 136 aree**,
rispetto ai precedenti 530, 406 e 39. Comprende, fra gli altri, Giardini Egidio
Ortona, Giardino Marta Tenani, Giardini Buzzi e nuove piazze. Lo spawn resta su
una strada libera nei pressi di Piazza Castello. Le geometrie complete possono
estendersi oltre il rettangolo giocabile: non vengono tagliati edifici o cortili.

Importazione estesa a giardini, prati, boschi e riverbank. Il fallback Overpass
richiede anche i membri delle relazioni; anelli incompleti sono scartati per
non chiudere erroneamente cortili. La minimappa distingue verde, acqua e piazze.
La camera panoramica usa un piano vicino più distante per migliorare la precisione
della profondità sulle superfici stradali quando si osserva l'intera città.

Il [report prima/dopo](docs/benchmarks/2026-11-24-map-expansion.json) registra
164 mesh statiche e 7,65 MB di buffer geometrici nella nuova area. I test CPU
restano riproducibili; non sono una misura degli FPS e i campioni stradali sono
diversi fra le due mappe. 49 test e build superati. Verificata in Chrome la
vista d'insieme tramite Go Live. Streaming, terreno altimetrico, ponti e tunnel
restano esclusi; le relazioni idriche incomplete possono lasciare acqua mancante.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A D / ← → | Steer |
| Space | Handbrake / reduced lateral grip |
| R | Reset at the initial spawn |
| C | Chase, close, overhead, city overview |
| Esc | Pause / resume |

Choose **Esplora dall’alto** in the opening menu to inspect the city: left-drag
rotates, the wheel zooms and right-drag pans. **Torna alla guida** returns to the
car; **Vista città** opens the overview again. Vehicle simulation freezes in the
overview and resumes at its previous position when returning to driving.

The menu controls camera distance and maximum forward speed (40–140 km/h).
Losing window focus clears held keys and pauses the game. The HUD shows speed,
gear, traveled distance, contact status, camera mode and a north-up minimap.

## Real geographical data

```sh
npm run osm:fetch
# Or convert a previously downloaded Overpass JSON response:
npm run osm:fetch -- /absolute/path/to/overpass.json
```

The preprocessing query covers the centre and surrounding neighbourhoods:
south/west/north/east `45.130, 8.440, 45.145, 8.464`. The playable bounds are
approximately 1.9 × 1.7 km (4.68 times the original bounding-box area).
Override the region with `OSM_BBOX="south,west,north,east" npm run osm:fetch`.
It tries the OSM map API first, with Overpass fallbacks, saves a geographic GeoJSON intermediate,
then writes metric geometry and provenance to `public/data/`.
The game never contacts Overpass while playing. Failed downloads exit nonzero
and preserve the existing city file. With no valid local city file, the application
uses an explicitly labeled **Circuito di prova**, not fictional Casale geography.

One world unit is one metre. Coordinates use a local equirectangular projection
centred at longitude 8.4524, latitude 45.1372, with X east, Y up and Z south.
This is appropriate for the small initial area; use a projected CRS such as UTM
32N before expanding significantly. Street widths prefer `width:carriageway`, then `width`, then lane-based
estimates, then defaults by road class and one-way tags. Explicit metric and
feet measurements are parsed; access restrictions do not change physical width.
Each road records `widthSource` so estimates remain distinguishable from measurements.
Run `npm run osm:widths` to reprocess the bundled GeoJSON without a new download. Building heights use `height`, then `building:levels × 3.1 m`, then
9.3 m. Heights are conservative visual estimates when OSM has no measurement.
The spawn is selected from an actual accessible road segment, clear of buildings.
Pedestrian/private roads use a distinct surface; access classification does not
yet enforce traffic rules or prohibit the player from driving over that surface.

OSM-derived data is **© OpenStreetMap contributors**, under **ODbL 1.0**.
Attribution appears in the HUD when real data is loaded. See
[OpenStreetMap copyright](https://www.openstreetmap.org/copyright) and
[`public/data/README.md`](public/data/README.md). No proprietary map assets are used.

## Architecture

- `src/components/GameCanvas.tsx`: Babylon engine lifecycle, resizing, render loop and audio.
- `src/game/babylonScene.ts`: car, fixed-step simulation, driving and overview cameras.
- `src/components/HUD.tsx`: UI and canvas minimap, sampled at 10 Hz.
- `src/game/physics.ts`: pure arcade physics at 120 Hz.
- `src/game/collision.ts`: oriented 2.1 × 4.2 m vehicle footprint, courtyard-aware
  polygon contacts, bounded movement increments and axis-separated wall sliding.
  A cached 32 m spatial grid selects buildings along the complete movement sweep;
  shared building bounds reject distant geometry. The circular helper is retained
  only for conservative spawn clearance checks.
- `src/game/input.ts`: keyboard state and focus-loss handling.
- `src/game/engineModel.ts`, `vehicleSpecs.ts` and `engineAudio.ts`: shared inline-four
  powertrain with eight automatic gears, launch clutch slip, reverse,
  combustion harmonics and intake noise. The menu controls engine volume (zero
  mutes it). Audio starts after a keyboard/pointer gesture and fades out during
  pause, city overview and focus loss. A bundled CC0 engine texture augments
  synthesis; no network access is required during gameplay.
- `src/geo/`: coordinate conversion, typed city model, loader and labeled test circuit.
- `src/world/babylonWorld.ts`: Babylon meshes, materials and geometry buffer conversion.
- `src/world/roadsGeometry.ts`: merged road surfaces and joins.
- `src/world/geometry.ts`: extruded footprints with courtyard holes, roof/wall colors
  and static 200 m spatial batches for frustum culling.
- `scripts/osm/`: reproducible download, conversion, spawn selection and provenance.
- `tests/`: movement, steering, braking, collisions, projection and OSM tests.

Physics and camera mutate refs outside React state; HUD updates are throttled.
The ground is flat, so gravity and Rapier are unnecessary for this milestone.
Opaque coplanar road segments and round joins avoid gaps and flickering; full
intersection polygon unions and lane markings remain future work.

## Scope and limitations

This is a prototype, not the full city or a complete GTA simulation. No traffic,
pedestrians, missions, gamepad or touch driving. Engine audio combines synthesis
with a generic recording, not an authentic AMG sample. The eight-speed powertrain
now drives physics; tire, clutch and aero calibration remain simplified.
Collision uses an oriented rectangle including wheel clearance. Translation and
rotation are subdivided into increments of at most 0.2 m of combined travel at
the outer corner. Sliding is an arcade approximation, not a rigid-body solver.
Driving cameras retract before building walls and roofs, using conservative clearance
sampled every 0.2 m. City overview remains freely orbitable. Terrain is flat and
there is no jumping, suspension, bridge or tunnel support.
Assembled OSM multipolygons retain courtyard holes; incomplete relations are
skipped. Buildings have simple flat roofs with illustrative terracotta colors
and no detailed façades. Colors do not represent surveyed materials.

Babylon.js frustum culling is active, but the initial district is loaded as a single
local file. Chunk streaming, LOD and instanced vegetation are not implemented.
There is no hardware-wide 60 FPS guarantee. The production bundle currently has a
Vite size advisory for the 3D dependencies; it builds successfully.

Next: measure browser frame times and visually verify camera retraction,
improve intersection polygons, then extend static batches into chunk streaming.
Terrain, vegetation, landmarks and broader city coverage follow those foundations.
See [ROADMAP.md](ROADMAP.md) for the ordered development blocks.

## City rendering verification (initial dataset)

- The bundled real dataset contains 530 buildings, 406 road segments and 39 areas.
  Source and licensing are recorded in `public/data/provenance.json`.
- Production build and 35 automated tests pass, including raycasting checks for
  open courtyards, roof elevation and finite bounds of the real city batches.
  Collision tests cover narrow alleys, rotation near walls, frontal/reverse
  contact, sliding, thin obstacles and whole-vehicle world bounds. Road tests
  verify units, class/lanes/one-way estimates and consistency with bundled tags.
- Chrome loaded the initial menu with the city overview rendered behind it.
  Full orbit/zoom and overview-to-driving interaction checks remain outstanding:
  the UI automation session was interrupted before those checks completed.
- Buildings use static spatial batches, not streaming. Full-city coverage, FPS
  benchmarking, detailed landmarks and visual camera verification remain outstanding.
- Vite still reports the existing large-bundle advisory for the 3D dependencies.

## Fluidity update

Rendering interpolates between 120 Hz physics ticks (at most 8.3 ms of visual
latency), including heading. The camera damps both position and look target.
The minimap rasterizes geography once per city into a bitmap capped at 2048 px,
then copies only the visible region at 10 Hz. Unchanged HUD values do not rerender.
City geometry is memoized across menu changes. Pausing switches the 3D canvas to
on-demand rendering and stops HUD polling. No comparative FPS claim has been
measured yet; the changes were checked with automated tests and a Chrome smoke test.

## Repeatable CPU benchmark

`npm run benchmark` runs a 60-second input replay five times after warm-up and
checks identical final states. It reports physics and camera-query timings, CPU,
Node version and a dataset hash. A separate probe checks every road vertex in
four camera directions. The stored [measurement](docs/benchmarks/2026-11-17.json)
includes 36,000 simulation ticks and 7,012 road camera probes (2,206 retractions).
This measures CPU work only, not rendering or FPS; timer overhead is included.
The latest browser opening reported WebGL unavailable, so visual checks remain pending.


## Mercedes-AMG A 45 S — modello e audio

L'auto è un modello procedurale stilizzato ispirato alla W177: carrozzeria grigio
metallizzato, griglia verticale con stella, fari LED, tetto nero, spoiler,
diffusore, quattro scarichi e cerchi a dieci razze con pinze rosse. I dettagli
rigidi sono raggruppati per materiale; sterzo e rotazione delle ruote restano
indipendenti. Le proporzioni sono adattate all'ingombro delle collisioni arcade.

L'audio segue il modello fisico di un quattro cilindri turbo con otto rapporti,
regime massimo di 7.200 giri, risonanza dello scarico, aspirazione dipendente
dal carico, salita progressiva della pressione turbo, sfiato in rilascio e
un breve taglio con impulso sonoro in salita di marcia e rev match in scalata.
La velocità massima è fissa a 270 km/h, senza cursore di regolazione.
I rapporti effettivi sono adattati da una scheda Mercedes della CLA45 con cambio
della stessa famiglia; non sono una certificazione della rapportatura A45 S.
Volume, pausa e attivazione tramite gesto utente restano disponibili.
Il loop CC0 scaricato è generico, elaborato localmente e miscelato alla sintesi;
provenienza e limiti sono documentati in [docs/vehicle-a45s.md](docs/vehicle-a45s.md).

Riferimento per architettura motore e cambio:
[Mercedes-Benz, A 45 S e cambio DCT a otto rapporti](https://media.mercedes-benz.com/en/article/7a4be9a5-cfdf-4fe2-b9fe-027292194228).


## Nomi stradali e ponti

Nomi di vie e piazze dalla fonte OSM inclusa: etichette nella vista 3D, nomi
sulla minimappa e indicazione della strada o piazza nella schermata di guida.
Le etichette vicine vengono diradate per ridurre le sovrapposizioni.
Ripristinati nove segmenti di ponte prima esclusi dall'importazione (cinque
stradali), mantenendo coordinate e collegamenti OSM: 1.214 tratti totali.
I ponti hanno bordi in cemento e carreggiata continua sopra l'acqua, sul piano
orizzontale della simulazione; quote, rampe e sottopassi non sono simulati.


## Aggiornamento grafica e superfici — 6 dicembre 2026

Babylon.js aggiornato a **9.38.1**, con WebGPU e fallback automatico WebGL.
Preparazione asincrona della scena, primo frame completo e pulizia dei tentativi
falliti; `?renderer=webgl` forza il backend di compatibilità.
[Scelta del motore e verifiche](docs/graphics-engine.md).

1.772 tag di superficie OSM e 124 aree di parcheggio ora guidano i materiali:
asfalto, masselli, pietra, ghiaia, terra, erba, cemento e legno. Texture locali
con scala coerente fra strade e piazze; niente strisce di corsia stimate sullo
sterrato. [Metodo e fallback](docs/map-method.md). Modello e fisica dell'auto
restano quelli approvati.

Verifica attuale: **107 test passati**, build riuscita e confronto visivo Chrome
WebGPU/WebGL a luce fissa. Guida, reset e pausa provati nell'app. Nessuna misura
comparativa FPS; rimane l'avviso Vite sulle dimensioni dei bundle.
