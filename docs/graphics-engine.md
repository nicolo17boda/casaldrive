# Motore grafico — 6 dicembre 2026

CasalDrive usa **Babylon.js 9.38.1**, installato da npm con versione esatta e
lockfile. WebGPU viene provato nei contesti sicuri che espongono `navigator.gpu`;
WebGL resta il fallback. La scelta è specifica per questa applicazione React e
TypeScript, già costruita su Babylon: non è una classifica di velocità universale.

| Motore | Valutazione per il progetto |
| --- | --- |
| [Babylon.js](https://www.babylonjs.com/specifications/) | Scene, camere, materiali, ombre e WebGPU integrati; conserva il lavoro già verificato. Scelto. |
| [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) | Renderer moderno con fallback WebGL2; valido, ma il ritorno richiederebbe riscrivere l'integrazione della scena. Le utility Three per triangolare OSM restano utilizzate. |
| [PlayCanvas](https://developer.playcanvas.com/en/user-manual/graphics/) | Motore web con materiali PBR e backend WebGL/WebGPU; alternativa valida, senza un vantaggio misurato che giustifichi la migrazione attuale. |
| [Godot web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) | L'esportazione web documentata usa Compatibility/WebGL2; richiederebbe un progetto ed esportazione separati dall'app attuale. |

## Integrazione

L'inizializzazione WebGPU è asincrona. Ogni tentativo possiede un canvas: un
canvas già associato a WebGPU non viene riutilizzato per WebGL. In caso di
fallimento di inizializzazione, preparazione shader o rendering, l'app passa a
WebGL. La preparazione shader ha un timeout di 20 secondi; lo smontaggio React
annulla l'attesa e libera anche le inizializzazioni completate in ritardo.
Il primo fotogramma usa `beginFrame`/`endFrame`, necessari anche per inviare i
comandi WebGPU, prima dell'avvio del loop a richiesta già usato per la pausa.
`?renderer=webgl` consente un confronto ripetibile e il recupero manuale.

Il renderer è caricato localmente dalla build; l'import WebGPU è dinamico.
I compilatori opzionali GLSL → SPIR-V → WGSL della distribuzione Babylon sono
in `public/vendor/babylon/9.38.1`, con URL e SHA-256 nel manifest di provenienza.
Gli shader standard Babylon usano WGSL nativo; i compilatori opzionali non sono
richiesti dal percorso normale. Non servono CDN durante il gioco.
Riferimenti: [WebGPU Babylon](https://doc.babylonjs.com/setup/support/webGPU),
[distribuzione locale](https://doc.babylonjs.com/setup/frameworkPackages/CDN),
[release ufficiali](https://github.com/BabylonJS/Babylon.js/releases).

## Verifica e limiti

- 107 test automatici passati, compresi selezione del backend, annullamento,
  timeout shader, geometria, superfici OSM e regressioni di guida.
- Build TypeScript/Vite completata. Resta l'avviso sui bundle oltre 500 kB.
- Chrome locale: WebGPU effettivamente attivo, avvio, accelerazione, reset e
  pausa verificati. Confronto della stessa scena diurna a luce fissa in WebGPU
  e WebGL: materiali visibili anche in lontananza, con piccole differenze nelle ombre.
- `scripts/graphicsCheck.html?city` ripete il confronto; aggiungere
  `&renderer=webgl` per WebGL. Senza `city` legge i nove livelli mipmap di una
  pavimentazione. La luce diagnostica non modifica l'orario reale del gioco.
- Il precedente annerimento osservato durante l'integrazione non si riproduce
  nel confronto finale a luce fissa; non è stata isolata una causa unica.
- Nessun benchmark FPS comparativo o verifica su tutte le GPU/browser effettuato.
  WebGPU da solo non aggiunge dettaglio geografico: edifici, incroci e quote
  restano limitati dai dati e dai modelli descritti in `map-method.md`.
