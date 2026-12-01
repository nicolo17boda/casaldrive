# Mercedes-AMG A 45 S: dati e adattamento — 1 dicembre 2026

Il modello usa dati pubblicati della A 45 S W177 e una trasmissione adattata
da documentazione della stessa famiglia AMG 8G DCT. Non è una replica della
centralina Mercedes né una simulazione validata sperimentalmente.

## Dati documentati

| Parametro | Valore utilizzato | Fonte |
| --- | --- | --- |
| Motore | M139, quattro cilindri, 1.991 cm³ | [Mercedes, presentazione A45/CLA45](https://media.mercedes-benz.com/en/article/7a4be9a5-cfdf-4fe2-b9fe-027292194228) |
| Potenza | 310 kW / 421 CV a 6.750 giri/min | Stessa fonte |
| Coppia | 500 Nm a 5.000–5.250 giri/min | Stessa fonte |
| Regime massimo | 7.200 giri/min | Stessa fonte |
| Trasmissione/trazione | DCT a 8 rapporti, 4MATIC+ | Stessa fonte |
| Riferimento 0–100 e limite | 3,9 s; 270 km/h | Stessa fonte |
| Massa scelta | 1.680 kg, specifica di mercato dichiarata | [Mercedes-Benz Brasil](https://imprensa.mercedes-benz.com.br/releases/mercedes-amg-expande-a-experiencia-em-luxo-de-alta-performance-no-brasil) |
| Pneumatici | 245/35 R19; raggio nominale calcolato 0,32705 m | Stessa fonte |
| Passo | 2,729 m | [Manuale Mercedes, dimensioni](https://www.mercedes-benz-mena.com/ksa/en/services/manuals/a-class-saloon-2024-04-v177-mbux/vehicle-data/vehicle-dimensions-mercedes-amg-vehicles/) |

La massa varia con allestimento, mercato e convenzione di misura. Si usa il valore
pubblicato come massa totale di simulazione, senza aggiungere arbitrariamente un
altro conducente. Il raggio nominale non riproduce deformazione o usura della gomma.

## Otto rapporti: adattamento esplicito

La [scheda ufficiale Mercedes USA della CLA45 2020](https://media.mbusa.com/news/2020-mercedes-amg-cla-45-coupe-specifications)
pubblica la sequenza 15,94 / 11,18 / 7,34 / 5,15 / 3,74 / 2,93 / 2,29 / 1,81,
con retromarcia 13,39. Il progetto la adotta come **riduzione complessiva
motore–ruote**, senza moltiplicare nuovamente per un rapporto finale. La scheda
riporta anche un campo “Final Drive” 1,809: la sua interpretazione è ambigua
rispetto alla sequenza, quindi non viene moltiplicato. L'impiego come riduzione
complessiva è un adattamento ingegneristico, non una conferma dei singoli ingranaggi
della A45 S. Con pneumatici nominali, la prima arriva a circa 54 km/h a 7.000 giri.

L'automatico cambia a 6.900 giri a pieno carico e prima in rilascio; settima e
ottava sono rapporti lunghi di crociera. Non forza l'ottava a pieno acceleratore:
la velocità massima può essere raggiunta in sesta. Scalate protette dal fuorigiri,
taglio di coppia e colpo di gas sono simulati; soglie e tempi sono stime.

## Parametri stimati e limiti

- Curva di coppia interpolata fra punti stimati, vincolata ai massimi documentati.
- Efficienza trasmissione 0,88; area aerodinamica equivalente CdA 0,78 m²;
  coefficiente di rotolamento 0,012; aria 1,225 kg/m³.
- Aderenza asciutta 1,05; frenata richiesta 10,2 m/s²; freno a mano semplificato.
- Frizione di partenza con obiettivo 3.000 giri; minimo 850; risposta turbo,
  pompaggio del freno motore e tempi DCT stimati.
- Trazione integrale rappresentata da una forza aggregata limitata dall'aderenza
  dell'intera auto. Non sono ancora simulati differenziali, Torque Control,
  ripartizione dinamica fra assi, quattro ruote fisiche, sospensioni o ESP/ABS completi.
- La frenata e la spinta consumano il budget di aderenza disponibile in curva.
  Il limite di 270 km/h è elettronico; 28,8 km/h in retromarcia è una scelta di gioco.
- La carrozzeria rimane procedurale e stilizzata, con ingombro collisioni precedente.

Lo stato motore è aggiornato una sola volta per tick fisico a 120 Hz e condiviso
con audio e HUD. Pausa e vista città bloccano anche il motore; reset lo ricrea.
Il modello non dipende dal volume o dalla disponibilità dell'AudioContext.

## Audio scaricato e adattato

Incluso un loop CC0 di domasx2, da
[OpenGameArt](https://opengameart.org/content/racing-car-engine-sound-loops).
È una registrazione generica, **non della A45 S**. Si rimuove la componente DC,
si raccorda il loop e si normalizza il livello; viene riprodotto in funzione
dei giri e miscelato con la sintesi di combustione, aspirazione e turbo.
Il riferimento di pitch a 1.200 giri è una scelta sonora, non una misura.

Provenienza e trasformazioni: [assets/audio-source/README.md](../assets/audio-source/README.md).
Ricostruzione: `python3 scripts/prepareEngineAudio.py`. Il WAV è locale e non
richiede rete durante la partita. Se manca o non viene decodificato resta la
sintesi procedurale. Mancano campioni M139 certificati a regimi e carichi diversi:
questa integrazione non rivendica fedeltà acustica della AMG.

## Verifiche ripetibili

`npm run benchmark:vehicle` misura partenza, 0–200, limite di velocità, marce
visitate e frenata a 60/120/240 Hz; report in
[benchmarks/2026-12-01-a45s.json](benchmarks/2026-12-01-a45s.json).
I tempi sono risultati del modello, non nuovi dati reali dell'auto.

Checkpoint: 69 test automatici superati, TypeScript e build completati. I test
audio verificano instradamento, pitch, mute, errore di download e rilascio delle
risorse con un contesto simulato: non valutano timbro o qualità percepita.
La scena iniziale si carica in Chrome, ma l'automazione nativa si è bloccata
durante la prova di guida. Ascolto nel browser, percorso di guida e FPS restano
da verificare. Non sono state rilevate regressioni nei test automatici.
