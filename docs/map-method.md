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
