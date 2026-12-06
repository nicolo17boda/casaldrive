# Mappa: metodo e primo incremento, 4 dicembre 2026

La priorità è la coerenza metrica fra terreno, carreggiate ed edifici. Una scena
più dettagliata non risolve quote o dimensioni sbagliate. Unità di gioco: metri;
nessuna esagerazione verticale. Il primo incremento corregge le altezze stimate
per tipologia, conserva la provenienza e calcola le fondamenta sulla superficie
triangolata completa del DEM.

## Evidenza sul dataset incluso

Il rapporto riproducibile è [map-audit](benchmarks/2026-12-04-map-audit.json):
`npm run map:audit`. Riporta conteggi, pendenze campionate ogni massimo 5 m e
fondamenta con dislivelli superiori a 2 m. Sono anomalie da controllare, non errori
geografici accertati. I campioni a 5 m non aumentano la risoluzione del DEM.

| Elemento | Dato disponibile | Conseguenza |
| --- | --- | --- |
| 1.214 strade | 3 larghezze esplicite, 91 da corsie, 1.120 da classe | Non dichiarare le stime misure reali; verificare prima le strade principali e gli stretti passaggi urbani. |
| 1.679 edifici | 2 altezze esplicite, 52 con numero di piani | Conservare impronte e cortili; usare stime dichiarate per gli altri. |
| Terreno | DEM composito su griglia a 50 m, filtrato | Adatto al rilievo generale, insufficiente per marciapiedi, rampe e impalcati. |

## Scelta del metodo

1. **Terreno:** valutare il [DTM LiDAR regionale a 5 m](https://www.geoportale.piemonte.it/geonetwork/auth/api/records/r_piemon%3A224de2ac-023e-441c-9ae0-ea493b217a8e).
   Il catalogo descrive una copertura regionale acquisita nel 2009–2011. Prima
   dell'importazione verificare download, licenza, CRS, datum verticale e NoData.
   Riproiettare nella griglia metrica locale, mantenere la quota assoluta nel
   datum e usare un ritaglio ad alta risoluzione per la città con rilievo più
   grossolano sullo sfondo. Non basta interpolare il file attuale a 5 m.
2. **Strade:** usare larghezza esplicita, poi somma delle larghezze di corsia
   complete, poi numero di corsie, infine classe stradale. La [documentazione
   OSM](https://wiki.openstreetmap.org/wiki/Key:width) distingue larghezza totale
   e spazio effettivo di circolazione: parcheggi, banchine e marciapiedi richiedono
   un modello separato. Non restringere automaticamente le strade per evitare
   gli edifici: si nasconderebbero errori di posizione o di fonte.
3. **Edifici:** seguire [Simple 3D Buildings](https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings).
   `height` comprende il tetto; `building:levels` esclude i livelli del tetto.
   Quando disponibile, `roof:height` si aggiunge alla stima dai piani, mai a
   `height`. Leggere le unità senza troncare stringhe ambigue. Stime illustrative:
   garage/rimesse/tettoie chiuse tipo shed/chioschi 3,1 m, industriale/magazzino
   6,2 m, fallback 9,3 m. Nessuna pretesa di altezza rilevata.
4. **Dettaglio visivo successivo:** tetti da tag e parti di edificio prima di
   facciate ripetute. Le finestre procedurali devono restare dichiaratamente
   illustrative; non replicare lo stesso schema su chiese e monumenti. Mantenere
   batch spaziali e misurare il costo prima di moltiplicare le mesh.

## Modifiche implementate

- Importazione e rielaborazione locale delle altezze con `npm run osm:buildings`:
  84 edifici cambiano altezza; tutti registrano tipo e origine dell'altezza.
  Le impronte, i cortili e lo spawn rimangono quelli della fonte inclusa.
- Rimosso il limite arbitrario di 80 m per le altezze esplicite.
- Supporto `width:lanes` completo; nessuna variazione alle larghezze del dataset
  attuale perché non contiene nuovi valori utilizzabili con questa regola.
- Fondamenta calcolate anche su attraversamenti di celle, diagonali e vertici
  interni al perimetro, escludendo l'interno dei cortili. Questo evita che un
  dosso non presente agli angoli emerga attraverso l'edificio.

Il DTM regionale non è ancora scaricato o integrato. Ponti e acqua continuano a
seguire il DEM: servono superfici stradali con quote proprie, rampe e un campionatore
condiviso fra rendering e fisica prima di modificare gli impalcati. Restano da
sviluppare unioni geometriche degli incroci, carreggiate con sezioni separate,
tetti articolati, facciate e controllo visivo nel browser. L'auto non è modificata.

Verifica: 79 test superati, controllo TypeScript e build Vite completati. Il test
della sosta in pendenza accetta anche lo zero IEEE con segno negativo, equivalente
fisicamente a veicolo fermo. Resta l'avviso Vite sulla dimensione del bundle.
La verifica visiva nel browser non è stata eseguita in questo incremento.


## Tetti da tag OSM — 6 dicembre 2026

L'importatore e `npm run osm:buildings` conservano forma, orientamento, salita
e provenienza della salita. Implementati `gabled`, `hipped` e `flat`, secondo
[roof:shape](https://wiki.openstreetmap.org/wiki/Key:roof:shape) e
[roof:orientation](https://wiki.openstreetmap.org/wiki/Key:roof:orientation).
`height` resta inclusiva del tetto: la gronda viene abbassata, non si aggiunge
volume sopra l'altezza dichiarata. In assenza di `roof:height` si usa il 25%
dell'altezza totale, con massimo 3 m, registrato come stima. Altezza del tetto
incompatibile con quella totale, forme non supportate e `roof:direction`
conservano il rendering piatto. Non si inventano tetti per edifici senza tag.

Le falde sono piani sull'inviluppo rettangolare orientato dell'impronta. I
triangoli sono ritagliati ai colmi e displuvi, conservando i buchi dei cortili
anche su impronte concave. I tetti complessi richiedono ancora parti di edificio
e linee di colmo rilevate. Colori e pendenze senza misura restano illustrativi.
I test verificano quote con raggi verticali, orientamento su impronte ruotate,
pareti, cortili, dati finiti e compatibilità dei batch della città completa.


## Sezione stradale e segnaletica — 6 dicembre 2026

Le quote sono relative al DEM: asfalto +6 cm, vernice +7,8 cm, marciapiede
+20 cm nel caso standard. Il DEM resta quello a 50 m: dettagli più fini non
sono nuove misure altimetriche. `sidewalk:left/right:width`,
`sidewalk:both:width`, `sidewalk:width` e `kerb:height` possono sostituire i
default; per robustezza grafica sono limitati a 6 m e 30 cm. Il dataset attuale
non contiene questi valori dimensionali. Le rampe presso i nodi di
attraversamento sono illustrative, non un rilievo di accessibilità.

La fase delle strisce è calcolata sulla lunghezza della polilinea. Il numero
di corsie usa `lanes` quando presente; larghezze delle corsie uniformi, layout
e orientamento dei controlli senza direzione esplicita restano approssimati.
`lane_markings=no` sopprime i separatori. Non sono ancora implementate frecce
di corsia, isole di traffico o unioni poligonali esatte degli incroci.

I cartelli blu aggiunti alle zebre hanno `estimated:true`: la fonte attesta
l'attraversamento, non la collocazione del palo. STOP, precedenza e semafori
usano i nodi inclusi, con spostamento schematico sul lato di approccio.
La temporizzazione semaforica preesistente resta illustrativa. Le superfici
alzate non cambiano la fisica dell'auto approvata; ponti e sottopassi richiedono
ancora quote di carreggiata indipendenti e un campionatore condiviso.

## Superfici da OSM — 6 dicembre 2026

Sono conservati 1.772 tag `surface` originali su strade e aree, oltre all'identità
di 124 poligoni di parcheggio. `npm run osm:surfaces` riproduce l'aggiornamento
dal GeoJSON locale senza cambiare coordinate, accesso, altezze o spawn. Anche
le nuove importazioni conservano questi attributi.

Otto famiglie visive condividono materiali e texture: asfalto, masselli, pietra,
ghiaia, terra, erba, cemento e legno. Per esempio `sett` usa pietra, `fine_gravel`
usa ghiaia e `concrete:plates` cemento. Il tag originale resta disponibile:
la famiglia non implica una misura di colore, formato delle pietre o usura.
Per dati mancanti/non riconosciuti: strada carrabile e parcheggio → asfalto;
`path`, `track`, `bridleway` → terra; altri percorsi e piazze → masselli.
Questi fallback sono stime, incluso `paved` che non identifica il materiale.

Le texture sono deterministiche, locali, con ripetizione di quattro metri e
filtraggio mipmap/anisotropico. Le UV delle piazze usano la stessa scala delle
strade; la cache della scena condivide texture e materiali. Terra, ghiaia,
erba e legno non ricevono separatori di corsia stimati. Gli attraversamenti
esplicitamente mappati restano conservati. La fisica dell'auto non cambia con
il materiale: non sono ancora modellati attrito, solchi o vibrazioni differenziati.
