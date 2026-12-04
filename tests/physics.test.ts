import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createVehicle,
  emptyControls,
  stepVehicle,
  collides,
  HANDLING,
  steeringAngle,
} from "../src/game/physics";
import { testWorld } from "../src/geo/loaders";
import { project, ORIGIN } from "../src/geo/coordinates";
import { EngineModel } from '../src/game/engineModel';
const city = testWorld();
function drive(input: Partial<ReturnType<typeof emptyControls>>, seconds = 1) {
  const s = createVehicle(city.spawn);
  for (let i = 0; i < seconds * 120; i++)
    stepVehicle(s, { ...emptyControls(), ...input }, 1 / 120, city);
  return s;
}
test("one world unit is one metre, north is negative Z", () => {
  assert.deepEqual(project(...ORIGIN), [0, -0]);
  const north = project(ORIGIN[0], ORIGIN[1] + 0.001);
  assert.ok(Math.abs(north[1] + 111.319) < 0.01);
});
test("forward follows negative Z; reverse follows positive Z", () => {
  assert.ok(drive({ throttle: true }).z < city.spawn.z);
  assert.ok(drive({ brake: true }).z > city.spawn.z);
});
test("left steering turns toward negative X", () => {
  assert.ok(drive({ throttle: true, left: true }, 2).x < 0);
  assert.ok(drive({ throttle: true, right: true }, 2).x > 0);
});
test("braking stops faster than coasting", () => {
  const a = drive({ throttle: true }, 2),
    b = { ...a, engine: Object.assign(new EngineModel(), a.engine) };
  for (let i = 0; i < 60; i++) {
    stepVehicle(a, emptyControls(), 1 / 120, city);
    stepVehicle(b, { ...emptyControls(), brake: true }, 1 / 120, city);
  }
  assert.ok(b.speed < a.speed);
});
test("forward speed limit is enforced", () => {
  const large = {
    ...city,
    buildings: [],
    bounds: [-10000, -10000, 10000, 10000] as [number, number, number, number],
  };
  const s = createVehicle(city.spawn);
  for (let i = 0; i < 10000; i++)
    stepVehicle(s, { ...emptyControls(), throttle: true }, 1 / 120, large);
  assert.ok(s.speed <= 270 / 3.6);
  assert.ok(s.speed > 74.9);
});
test("footprint collisions include edges and stop a moving vehicle", () => {
  assert.equal(collides(40, -30, city.buildings), true);
  assert.equal(collides(29, -30, city.buildings), true);
  assert.equal(collides(0, 0, city.buildings), false);
  const s = createVehicle({ x: 40, z: 0, yaw: 0 });
  for (let i = 0; i < 600; i++)
    stepVehicle(s, { ...emptyControls(), throttle: true }, 1 / 120, city);
  assert.ok(s.z >= -17.9);
  assert.ok(s.collision);
});
test("handbrake dissipates speed", () => {
  const a = drive({ throttle: true }, 2),
    b = { ...a, engine: Object.assign(new EngineModel(), a.engine) };
  for (let i = 0; i < 60; i++) {
    stepVehicle(a, emptyControls(), 1 / 120, city);
    stepVehicle(b, { ...emptyControls(), handbrake: true }, 1 / 120, city);
  }
  assert.ok(Math.abs(b.speed) < Math.abs(a.speed));
});

test('reverse speed remains limited', () => {
  const s = createVehicle(city.spawn);
  const open = {...city, buildings: [], bounds: [-10000,-10000,10000,10000] as [number,number,number,number]};
  for(let i=0;i<2400;i++) stepVehicle(s,{...emptyControls(),brake:true},1/120,open);
  assert.ok(s.speed >= -8);
  assert.ok(s.speed < -7);
});

const openRoad = { ...city, buildings: [], bounds: [-10000, -10000, 10000, 10000] as [number, number, number, number] };
function moving(speed: number) {
  return { ...createVehicle({ x: 0, z: 0, yaw: 0 }), speed, vz: -speed };
}

test('high-speed steering has a wider turning radius and bounded lateral demand', () => {
  const slow = moving(8), fast = moving(50);
  for (let i = 0; i < 120; i++) {
    for (const s of [slow, fast]) {
      stepVehicle(s, { ...emptyControls(), left: true }, 1 / 120, openRoad);
      assert.ok(Math.abs(s.yawRate * s.speed) <= HANDLING.lateralAcceleration + 0.01);
    }
  }
  assert.ok(Math.abs(fast.speed / fast.yawRate) > Math.abs(slow.speed / slow.yawRate) * 5);
  assert.ok(steeringAngle(1, 50) < steeringAngle(1, 8));
});

test('turn reversal retains yaw inertia and eventually turns the opposite way', () => {
  const s = moving(15);
  for (let i = 0; i < 120; i++) stepVehicle(s, { ...emptyControls(), left: true }, 1 / 120, openRoad);
  assert.ok(s.yawRate > 0);
  stepVehicle(s, { ...emptyControls(), right: true }, 1 / 120, openRoad);
  assert.ok(s.yawRate > 0);
  for (let i = 0; i < 120; i++) stepVehicle(s, { ...emptyControls(), right: true }, 1 / 120, openRoad);
  assert.ok(s.yawRate < 0);
});

test('tire forces dissipate lateral sliding within the grip limit; handbrake reduces grip', () => {
  const normal = moving(0);
  normal.vx = 20;
  const handbrake = { ...normal, engine: Object.assign(new EngineModel(), normal.engine) };
  stepVehicle(normal, emptyControls(), 1 / 120, openRoad);
  stepVehicle(handbrake, { ...emptyControls(), handbrake: true }, 1 / 120, openRoad);
  assert.ok(normal.vx < handbrake.vx && handbrake.vx < 20);
  assert.ok((20 - normal.vx) * 120 <= HANDLING.lateralAcceleration + 1e-9);
  assert.equal(normal.vz, 0);
});

test('steering at rest does not rotate the car; reverse turns the opposite way', () => {
  const stopped = moving(0), reverse = moving(-5);
  for (let i = 0; i < 120; i++) {
    stepVehicle(stopped, { ...emptyControls(), left: true }, 1 / 120, openRoad);
    stepVehicle(reverse, { ...emptyControls(), left: true }, 1 / 120, openRoad);
  }
  assert.equal(stopped.yaw, 0);
  assert.ok(reverse.yaw < 0 && reverse.x < 0);
});

test('handling converges across simulation steps and remains finite under alternating inputs', () => {
  const replay = (hz: number) => {
    const s = moving(30);
    for (let i = 0; i < hz * 6; i++) {
      const second = Math.floor(i / hz);
      stepVehicle(s, { ...emptyControls(), throttle: second < 3, brake: second >= 4,
        left: second < 2, right: second >= 2 && second < 4, handbrake: second === 3 }, 1 / hz, openRoad);
      assert.ok(Object.values(s).every(value => typeof value !== 'number' || Number.isFinite(value)));
    }
    return s;
  };
  const a = replay(60), b = replay(120), c = replay(240);
  assert.ok(Math.hypot(b.x - c.x, b.z - c.z) < 1);
  assert.ok(Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z));
  assert.ok(Math.abs(b.yaw - c.yaw) < 0.03);
});

test('zero or invalid time steps leave the entire vehicle unchanged', () => {
  const s = moving(20), before = { ...s };
  for (const dt of [0, -1, NaN, Infinity]) stepVehicle(s, { ...emptyControls(), left: true }, dt, openRoad);
  assert.deepEqual(s, before);
});

test('service braking reduces actual travel speed while steering in either direction', () => {
  const open = {...city, buildings: [], bounds: [-2000,-2000,2000,2000] as [number,number,number,number]};
  for (const direction of ['left','right'] as const) {
    const s = createVehicle({x:0,z:0,yaw:0});
    s.speed=25; s.vz=-25;
    for(let i=0;i<120;i++) stepVehicle(s,{...emptyControls(),brake:true,[direction]:true},1/120,open);
    assert.ok(Math.hypot(s.vx,s.vz)<19, 'actual velocity must decrease, not just displayed speed');
    assert.ok(direction==='left' ? s.x < -4 : s.x > 4, 'trajectory must turn while braking');
    assert.ok(Math.abs(s.yaw)>0.5);
    assert.ok(!s.collision);
  }
});
