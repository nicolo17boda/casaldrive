import { inside, moveVehicle, type MovingBody } from "./collision";
export { inside } from "./collision";
import type { Building, City } from "../geo/types";
import { buildingBounds } from './spatialIndex';
import { A45S } from './vehicleSpecs';
import { EngineModel } from './engineModel';
import { drivingPose } from '../geo/roadElevation';
export const TOP_SPEED_KMH = A45S.topSpeedKmh;
// Arcade handling: independent steering grip keeps braking turns controllable.
export const HANDLING = {
  wheelbase: A45S.wheelbase,
  maxSteeringAngle: 0.48,
  lateralAcceleration: 14.5,
  yawResponse: 12,
};
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
export const steeringAngle = (steering: number, speed: number) =>
  steering * HANDLING.maxSteeringAngle / (1 + Math.abs(speed) * 0.035);

export interface VehicleState {
  y: number;
  pitch: number;
  roll: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  vx: number;
  vz: number;
  steering: number;
  yawRate: number;
  engine: EngineModel;
  longitudinalAcceleration: number;
  lateralAcceleration: number;
  distance: number;
  collision: boolean;
}
export interface Controls {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}
export const emptyControls = (): Controls => ({
  throttle: false,
  brake: false,
  left: false,
  right: false,
  handbrake: false,
});
export const createVehicle = (spawn: City["spawn"], city: Pick<City, 'terrain'> & Partial<Pick<City, 'roads'|'streetDetails'>> = {}): VehicleState => ({
  ...spawn,
  ...drivingPose(city, spawn.x, spawn.z, spawn.yaw),
  speed: 0,
  vx: 0,
  vz: 0,
  steering: 0,
  yawRate: 0,
  engine: new EngineModel(),
  longitudinalAcceleration: 0,
  lateralAcceleration: 0,
  distance: 0,
  collision: false,
});
export function collides(
  x: number,
  z: number,
  buildings: Building[],
  radius = 2.25,
): boolean {
  return buildings.some((b) => {
    const [minX, minZ, maxX, maxZ] = buildingBounds(b);
    if (
      x < minX - radius ||
      z < minZ - radius ||
      x > maxX + radius ||
      z > maxZ + radius
    )
      return false;
    if(b.groundParts)return collides(x,z,b.groundParts,radius);
    if (inside(x, z, b.points) && !(b.holes ?? []).some(h => inside(x,z,h))) return true;
    return [b.points, ...(b.holes ?? [])].some(ring => ring.some((a, i) => {
      const c = ring[(i + 1) % ring.length],
        dx = c[0] - a[0],
        dz = c[1] - a[1];
      const t = Math.max(
        0,
        Math.min(
          1,
          ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1),
        ),
      );
      return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < radius;
    }));
  });
}
export function stepVehicle(
  s: VehicleState,
  c: Controls,
  dt: number,
  city: City,
  traffic: MovingBody[] = [],
) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const steer = Number(c.left) - Number(c.right);
  s.steering += (steer - s.steering) * (1 - Math.exp(-16 * dt));
  const previousSpeed = s.speed;
  const slope = drivingPose(city, s.x, s.z, s.yaw, s.y);
  const gravity = -9.81 * Math.sin(slope.pitch);
  s.engine.update(s.speed, c, dt);
  const reversing = s.speed < -0.3 || (s.speed <= 0.3 && c.brake && !c.throttle);
  const braking = (c.brake && s.speed > 0.3) || (c.throttle && s.speed < -0.3) || (c.brake && c.throttle);
  // S retains the existing brake-then-reverse control scheme; no reverse torque
  // is applied in the tick which stops a forward-moving car.
  const drive = braking || c.handbrake ? 0 : s.engine.driveForce * (reversing ? -1 : 1);
  const brakingAcceleration = (braking ? A45S.brakeDeceleration : 0) + (c.handbrake ? 4 : 0);
  // Longitudinal braking retains its own tire limit. Arcade steering has an
  // independent lateral budget, so a held brake cannot disable cornering.
  const longitudinalLimit = 9.81 * A45S.grip;
  const tireAcceleration = clamp(drive / A45S.mass - Math.sign(s.speed) *
    (brakingAcceleration + s.engine.engineBrakeForce / A45S.mass), longitudinalLimit);
  const resistance = 0.5 * 1.225 * A45S.dragArea * s.speed * s.speed / A45S.mass +
    A45S.rollingResistance * 9.81;
  let nextSpeed = s.speed + tireAcceleration * dt;
  nextSpeed = Math.sign(nextSpeed) * Math.max(0, Math.abs(nextSpeed) - resistance * dt);
  if ((braking || c.handbrake || drive === 0) && nextSpeed * previousSpeed < 0) nextSpeed = 0;
  // Gravity is independent of engine/brake torque. The parking brake can hold
  // on a grade; without it the car can roll backwards after an uphill stop.
  const held = (braking || c.handbrake) && Math.abs(nextSpeed) < 0.1 && Math.abs(gravity) <= brakingAcceleration;
  if (held) nextSpeed = 0;
  else nextSpeed += gravity * dt;
  s.speed = Math.max(-A45S.reverseLimit, Math.min(TOP_SPEED_KMH / 3.6, nextSpeed));
  s.longitudinalAcceleration = (s.speed - previousSpeed) / dt;
  const lateralLimit = HANDLING.lateralAcceleration * (c.handbrake ? 0.55 : 1);
  // Space allows sliding, but still rotates the nose into the requested turn.
  const yawLimit = HANDLING.lateralAcceleration / Math.max(Math.abs(s.speed), 1);
  const targetYawRate = clamp(s.speed / HANDLING.wheelbase *
    Math.tan(steeringAngle(s.steering, s.speed)), yawLimit);
  s.yawRate += (targetYawRate - s.yawRate) * (1 - Math.exp(-HANDLING.yawResponse * dt));
  s.yawRate = clamp(s.yawRate, yawLimit);
  // Avoid rotating on the spot after stopping. Reverse naturally reverses yaw.
  if (Math.abs(s.speed) < 0.05) s.yawRate = 0;
  const turn = s.yawRate * dt;
  const desiredYaw = s.yaw + turn;
  // Apply longitudinal acceleration along the current chassis, retaining momentum.
  s.vx -= Math.sin(s.yaw) * (s.speed - previousSpeed);
  s.vz -= Math.cos(s.yaw) * (s.speed - previousSpeed);
  const sin = Math.sin(desiredYaw), cos = Math.cos(desiredYaw);
  const lateralSpeed = s.vx * cos - s.vz * sin;
  const correction = clamp(-lateralSpeed * (1 - Math.exp(-(c.handbrake ? 3 : 20) * dt)), lateralLimit * dt);
  s.vx += cos * correction;
  s.vz -= sin * correction;
  s.lateralAcceleration = correction / dt;
  const moved = moveVehicle(s, s.vx * dt, s.vz * dt, turn, city, traffic);
  if (moved.collision && dt > 0) {
    s.vx = (moved.x - s.x) / dt;
    s.vz = (moved.z - s.z) / dt;
    s.yawRate = (moved.yaw - s.yaw) / dt;
  }
  s.speed = -Math.sin(moved.yaw) * s.vx - Math.cos(moved.yaw) * s.vz;
  s.x = moved.x;
  s.z = moved.z;
  s.yaw = moved.yaw;
  Object.assign(s, drivingPose(city, s.x, s.z, s.yaw, s.y));
  s.collision = moved.collision;
  s.distance += moved.distance;
}
