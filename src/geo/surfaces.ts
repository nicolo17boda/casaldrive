import type { City, Road } from './types';

export type SurfaceKind = 'asphalt' | 'paving' | 'stone' | 'gravel' | 'earth' | 'grass' | 'concrete' | 'wood';

/** Preserve the original tag separately; these are visual families, not surveys. */
export function surfaceKind(tag: string | undefined, fallback: SurfaceKind): SurfaceKind {
  switch (tag) {
    case 'asphalt': return 'asphalt';
    case 'paving_stones': case 'stepping_stones': return 'paving';
    case 'sett': case 'cobblestone': case 'unhewn_cobblestone': return 'stone';
    case 'gravel': case 'fine_gravel': case 'pebblestone': return 'gravel';
    case 'earth': case 'dirt': case 'ground': case 'unpaved': case 'sand': return 'earth';
    case 'grass': case 'grass_paver': return 'grass';
    case 'concrete': case 'concrete:plates': case 'concrete:lanes': return 'concrete';
    case 'wood': return 'wood';
    default: return fallback;
  }
}

export function roadSurface(city: City, road: Road): SurfaceKind {
  return surfaceKind(road.surface ?? city.streetDetails?.roads[road.id]?.surface,
    road.drivable ? 'asphalt' : ['path', 'track', 'bridleway'].includes(road.highway ?? '') ? 'earth' : 'paving');
}

export function paintableSurface(kind: SurfaceKind) {
  return kind === 'asphalt' || kind === 'concrete' || kind === 'paving' || kind === 'stone';
}
