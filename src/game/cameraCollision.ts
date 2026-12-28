import { nearbySides, sideContact } from '../geo/bridgeSides';
import { bridgeHeight, nearbyStructures, projectRoad, slabDepth, tunnelCeiling } from '../geo/roadElevation';
import type { City } from '../geo/types';
import { collides } from './physics';
import { buildingIndex } from './spatialIndex';
import { terrainHeight, buildingFoundation } from '../geo/terrain';

export interface CameraPoint { x: number; y: number; z: number }
// Larger than the camera near plane; conservative cylindrical clearance.
export const CAMERA_CLEARANCE = 0.4;

/** Shorten the camera boom from an anchor above the car, preserving courtyards. */
export function cameraTravelFraction(anchor: CameraPoint, desired: CameraPoint, city: City): number {
  const radius = CAMERA_CLEARANCE;
  const candidates = buildingIndex(city.buildings).query([
    Math.min(anchor.x, desired.x) - radius, Math.min(anchor.z, desired.z) - radius,
    Math.max(anchor.x, desired.x) + radius, Math.max(anchor.z, desired.z) + radius,
  ]);
  if (!candidates.length && !city.terrain && !city.roads?.length) return 1;
  const dx = desired.x - anchor.x, dy = desired.y - anchor.y, dz = desired.z - anchor.z;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = anchor.y + dy * t;
    const x = anchor.x + dx * t, z = anchor.z + dz * t;
    if(city.roads)for(const edge of nearbySides(city.roads,x,z))
      if(sideContact(edge,x,y-radius,z,radius+0.07,2*radius))return Math.max(0,(i-2)/steps);
    for(const road of nearbyStructures(city.roads??[],x,z)) {
      const p=projectRoad(road,x,z);
      if(p.distance>road.width/2+1+radius||Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)>radius)continue;
      const deck=road.tunnel?terrainHeight(city,x,z)+tunnelCeiling:bridgeHeight(city,road,x,z)+0.045;
      const wall=road.tunnel&&p.distance>=road.width/2+0.5-radius;
      if(y-radius<=deck+(road.tunnel?0.22:0)&&
        (wall||y+radius>=deck-(road.tunnel?0:slabDepth)))return Math.max(0,(i-2)/steps);
    }
    if ((city.terrain && y - radius <= terrainHeight(city, x, z)) || candidates.some(building => {
      const { base, bottom } = buildingFoundation(city, building);
      return y + radius >= bottom && y - radius <= base + building.height &&
        collides(x, z, [building], radius);
    })) {
      // Keep one additional sample of clearance to cover contacts between samples.
      return Math.max(0, (i - 2) / steps);
    }
  }
  return 1;
}
