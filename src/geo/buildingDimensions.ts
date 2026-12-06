import { metres } from './roadWidths';
import type { Building } from './types';

export type HeightSource = 'height' | 'building:levels' | 'estimated:type' | 'estimated';

/** Heights include the roof. Defaults are illustrative, never surveyed heights. */
export function buildingDimensions(tags: Record<string, string>) {
  const measured = metres(tags.height);
  const levels = /^\d+(?:\.\d+)?$/.test(tags['building:levels'] ?? '')
    ? Number(tags['building:levels']) : 0;
  const roof = metres(tags['roof:height']) ?? 0;
  const low = ['garage', 'garages', 'shed', 'kiosk'].includes(tags.building);
  const industrial = ['industrial', 'warehouse'].includes(tags.building);
  const heightSource: HeightSource = measured ? 'height' : levels > 0 && levels <= 100
    ? 'building:levels' : low || industrial ? 'estimated:type' : 'estimated';
  const height = measured ?? (heightSource === 'building:levels' ? levels * 3.1 + roof
    : low ? 3.1 : industrial ? 6.2 : 9.3);
  const shape = tags['roof:shape'];
  // Unsupported directions stay flat rather than silently using the wrong axis.
  const roofHeight = metres(tags['roof:height']);
  const supported = !tags['roof:direction'] && ['flat', 'gabled', 'hipped'].includes(shape)
    && (roofHeight === undefined || roofHeight < height);
  const roofModel: Building['roof'] = supported ? {
    shape: shape as NonNullable<Building['roof']>['shape'],
    height: shape === 'flat' ? 0 : roofHeight ?? Math.min(3, height * 0.25),
    heightSource: roofHeight ? 'roof:height' : 'estimated',
    orientation: tags['roof:orientation'] === 'across' ? 'across' : 'along',
  } : undefined;
  return { height, heightSource, buildingType: tags.building, roof: roofModel };
}
