import { memo } from 'react';
import { stages, type StartupStatus } from '../game/startup';
import type { City } from '../geo/types';

const RoadMap = memo(function RoadMap({city}: {city: City}) {
  const {x,z} = city.spawn;
  const span = Math.min(3600, city.bounds[2]-city.bounds[0]);
  const paths = ['', ''];
  for (const road of city.roads) {
    if (!road.drivable || road.points.length<2) continue;
    const main = ['primary','secondary','tertiary'].includes(road.highway ?? '');
    paths[main ? 1 : 0] += 'M' + road.points.map(([u,v]) =>
      Math.round(u)+','+Math.round(v)).join(' ');
  }
  return <svg className="boot-map" aria-hidden="true" fill="none"
    viewBox={`${x-span*0.5} ${z-span*0.3} ${span} ${span*0.6}`} preserveAspectRatio="xMidYMid slice">
    <path d={paths[0]} stroke="#72998b" strokeWidth={span/1800} />
    <path d={paths[1]} stroke="#ecad79" strokeWidth={span/950} />
  </svg>;
});

const steps = Object.keys(stages);
export default function LoadingScreen({status,city}: {status: Exclude<StartupStatus,'ready'>; city?:City}) {
  const current = steps.indexOf(status);
  return <section className="boot" aria-label="Avvio di CasalDrive">
    {city && <RoadMap city={city} />}
    <div className="boot-panel">
      <div className="brand">casal<span>drive</span></div>
      {status === 'failed' ? <div role="alert">
        <p>Impossibile avviare la scena 3D. Verifica l’accelerazione grafica del browser.</p>
        <button className="start" onClick={()=>window.location.reload()}>Riprova <span>↻</span></button>
      </div> : <>
        <div className="boot-track" role="progressbar" aria-label="Caricamento"
          aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={current}
          aria-valuetext={`Fase ${current+1} di ${steps.length} · ${stages[status]}`}>
          {steps.map((key,i)=><i key={key} className={i<current?'done':i===current?'active':''} />)}
        </div>
        <div className="boot-phase" role="status">
          {stages[status]}…
          <span aria-hidden="true">0{current+1} / 0{steps.length}</span>
        </div>
      </>}
    </div>
    {city && <div className="boot-location">
      <strong>{city.name}</strong>
      {city.real && <small>© OpenStreetMap contributors · ODbL</small>}
    </div>}
  </section>;
}
