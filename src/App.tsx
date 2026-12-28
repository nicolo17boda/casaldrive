import { departurePoints } from './geo/region';
import type { Landmark } from './world/landmarks';
import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import GameCanvas from "./components/GameCanvas";
import LoadingScreen from "./components/LoadingScreen";
import type { StartupStatus } from "./game/startup";
import HUD from "./components/HUD";
import { loadCity, testWorld } from "./geo/loaders";
import type { City } from "./geo/types";
import { createVehicle, TOP_SPEED_KMH, type VehicleState } from "./game/physics";
import { bindInput } from "./game/input";
class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="loading">
        <h1>Impossibile avviare la scena 3D.</h1>
        <p>Verifica WebGL e ricarica la pagina.</p>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  const [world, setWorld] = useState<{
    city: City;
    vehicle: VehicleState;
  } | null>(null);
  const starts=useMemo(()=>world?departurePoints(world.city):[],[world]);
  const [departure,setDeparture]=useState(0);
  const [status, setStatus] = useState<StartupStatus>("map");
  const ready = status === "ready";
  const [paused, setPaused] = useState(true);
  const [started, setStarted] = useState(false);
  const [cameraMode, setCameraMode] = useState(3);
  const [landmark, setLandmark] = useState<Landmark>();
  useEffect(() => {
    if (cameraMode !== 3) setLandmark(undefined);
  }, [cameraMode]);
  const [cameraDistance, setCameraDistance] = useState(11);
  const [engineVolume, setEngineVolume] = useState(0.65);
  const [dayNightEnabled, setDayNightEnabled] = useState(true);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    let active = true;
    loadCity()
      .catch(() => {
        if (active) setFallback(true);
        return testWorld();
      })
      .then((city) => {
        if (active) setWorld({ city, vehicle: createVehicle(city.spawn, city) });
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(
    () => {
      if (!ready || !started) return;
      return bindInput((key) => {
        if (key === "Escape") {
          setPaused((v) => !v);
          (document.activeElement as HTMLElement)?.blur();
        }
        if (key === "blur") setPaused(true);
        if (key === "KeyC") setCameraMode((v) => (v + 1) % 4);
        if (key === "KeyR" && world)
          Object.assign(world.vehicle, createVehicle(starts[departure].spawn, world.city));
      });
    },
    [world, ready, started, starts, departure],
  );
  if (!world) return <LoadingScreen status="map" />;
  return (
    <ErrorBoundary>
      <main>
        <GameCanvas
          onStatus={setStatus}
          {...world}
          paused={paused}
          cameraMode={cameraMode}
          landmark={landmark}
          cameraDistance={cameraDistance}
          engineVolume={engineVolume}
          dayNightEnabled={dayNightEnabled}
        />
        {!ready && <LoadingScreen status={status} city={world.city} />}
        <div hidden={!ready}>
          <HUD
            paused={paused}
            {...world}
            cameraMode={cameraMode}
            landmark={landmark}
            onLandmark={value => {
              setLandmark(value);
              (document.activeElement as HTMLElement)?.blur();
            }}
            onPause={() => setPaused(true)}
            onOverview={() => {
              setCameraMode(mode => mode === 3 ? 0 : 3);
              (document.activeElement as HTMLElement)?.blur();
            }}
          />
        </div>
        {ready && paused && (
          <div className="menu-backdrop">
            <section className="menu">
              <span className="eyebrow">
                CASALDRIVE / {started ? "IN PAUSA" : "VOLUME 01"}
              </span>
              <h2>
                {started ? (
                  <>
                    Una piccola
                    <br />
                    sosta.
                  </>
                ) : (
                  <>
                    La strada
                    <br />è tua.
                  </>
                )}
              </h2>
              <p>
                {world.city.real
                  ? starts.length>1 ? "Esplora Casale e le colline del Monferrato · 159 km² in scala 1:1." : "Esplora Casale Monferrato in scala 1:1."
                  : "Un circuito di prova per prendere confidenza con la guida."}
              </p>
              {fallback && (
                <div className="notice">
                  Dati OSM locali assenti: stai entrando nella pista
                  dimostrativa.
                </div>
              )}
              {starts.length>1 && <label className="departure">
                {started?'Spostati a':'Partenza'}
                <select value={departure} onChange={event=>{
                  const next=Number(event.target.value);
                  setDeparture(next);
                  Object.assign(world.vehicle,createVehicle(starts[next].spawn,world.city));
                  if(started)setCameraMode(0);
                  event.target.blur();
                }}>
                  {starts.map((s,i)=><option key={s.name} value={i}>{s.name}</option>)}
                </select>
              </label>}
              <button
                className="start"
                onClick={() => {
                  setCameraMode(mode => started ? mode : 0);
                  setStarted(true);
                  setPaused(false);
                  (document.activeElement as HTMLElement)?.blur();
                }}
              >
                {started ? "Riprendi il viaggio" : "Gioca"}{" "}
                <span>↗</span>
              </button>
              {!started && <button className="preview-city" onClick={() => {
                setStarted(true);
                setCameraMode(3);
                setPaused(false);
                (document.activeElement as HTMLElement)?.blur();
              }}>Esplora dall’alto <span>◎</span></button>}
              <div className="settings">
                <div>
                  <button
                    className="day-night-toggle"
                    aria-pressed={dayNightEnabled}
                    onClick={() => setDayNightEnabled(enabled => !enabled)}
                  >
                    Notte/giorno <span>{dayNightEnabled ? 'Attivo' : 'Disattivato'}</span>
                  </button>
                  <p>{dayNightEnabled ? 'Luce secondo l’orario reale.' : 'Illuminazione diurna fissa.'}</p>
                </div>
                <label>
                  Motore AMG A 45 S <span>{engineVolume === 0 ? 'Disattivato' : `${Math.round(engineVolume * 100)}%`}</span>
                  <input
                    aria-label="Volume motore"
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={Math.round(engineVolume * 100)}
                    onChange={(e) => setEngineVolume(+e.target.value / 100)}
                  />
                </label>
                <label>
                  Distanza camera <span>{cameraDistance} m</span>
                  <input
                    aria-label="Distanza camera"
                    type="range"
                    min="7"
                    max="20"
                    value={cameraDistance}
                    onChange={(e) => setCameraDistance(+e.target.value)}
                  />
                </label>
                <div>
                  Velocità massima <strong>{TOP_SPEED_KMH} km/h</strong>
                  <p>Automatico a 8 marce · Rev match in scalata</p>
                </div>
              </div>
              <div className="menu-controls">
                <kbd>W / ↑</kbd> accelera <kbd>S / ↓</kbd> frena / retro
                <br />
                <kbd>A D / ← →</kbd> sterza <kbd>C</kbd> camera
                <br />
                <kbd>SPACE</kbd> freno a mano <kbd>R</kbd> riposiziona
              </div>
              <small>Prototipo desktop · tastiera richiesta</small>
            </section>
          </div>
        )}
      </main>
    </ErrorBoundary>
  );
}
