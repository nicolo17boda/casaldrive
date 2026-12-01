import { createVehicle, emptyControls, stepVehicle } from '../src/game/physics';
import { testWorld } from '../src/geo/loaders';

const city = { ...testWorld(), buildings: [], bounds: [-1e6, -1e6, 1e6, 1e6] as [number, number, number, number] };
const results = [60, 120, 240].map(hz => {
  const state = createVehicle({ x: 0, z: 0, yaw: 0 });
  let zeroTo100 = 0, zeroTo200 = 0;
  const gears = new Set<number>();
  for (let i = 0; i < hz * 60; i++) {
    stepVehicle(state, { ...emptyControls(), throttle: true }, 1 / hz, city);
    gears.add(state.engine.gear + 1);
    if (!zeroTo100 && state.speed >= 100 / 3.6) zeroTo100 = (i + 1) / hz;
    if (!zeroTo200 && state.speed >= 200 / 3.6) zeroTo200 = (i + 1) / hz;
  }
  const topSpeed = state.speed * 3.6;
  for (let i = 0; i < hz * 5; i++) {
    stepVehicle(state, emptyControls(), 1 / hz, city);
    gears.add(state.engine.gear + 1);
  }
  const cruiseGear = state.engine.gear + 1;
  Object.assign(state, createVehicle({ x: 0, z: 0, yaw: 0 }), { speed: 100 / 3.6, vz: -100 / 3.6 });
  let brakingSeconds = 0;
  while (state.speed > 0.3 && brakingSeconds < 10) {
    stepVehicle(state, { ...emptyControls(), brake: true }, 1 / hz, city);
    brakingSeconds += 1 / hz;
  }
  return { hz, zeroTo100, zeroTo200, topSpeed, gearsVisited: [...gears], cruiseGear,
    braking100ToNearZeroMetres: state.distance, brakingSeconds };
});
console.log(JSON.stringify({ date: '2026-12-01', scenario: 'A45S-dry-flat-v1', results,
  limitations: 'Simulation calibration, not real-car measurements. Full throttle launch from idle, no rollout; braking ends below 0.3 m/s. Flat dry road; estimated tire, clutch, torque-curve and aero parameters. No rendering/FPS measurement.' }, null, 2));
