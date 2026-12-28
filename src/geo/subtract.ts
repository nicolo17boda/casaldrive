import type { Point } from './types';

// Clockwise convex footprints in X/Z. Split on each edge of the mask, keeping
// the outside fragments and passing only the remaining interior to the next edge.
function hasArea(polygon: Point[]) {
  if (polygon.length < 3) return false;
  const [x,z] = polygon[0];
  let area = 0;
  for (let i=2;i<polygon.length;i++) {
    const [a,b]=polygon[i-1], [c,d]=polygon[i];
    area += (a-x)*(d-z)-(b-z)*(c-x);
  }
  return Math.abs(area)>1e-8;
}

export function subtract(subject: Point[], mask: Point[]): Point[][] {
  let inside = subject;
  const pieces: Point[][] = [];
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i], b = mask[(i+1)%mask.length];
    const distance = (p: Point) => (p[0]-a[0])*(b[1]-a[1]) - (p[1]-a[1])*(b[0]-a[0]);
    const next: Point[] = [], outside: Point[] = [];
    for (let j = 0; j < inside.length; j++) {
      const p = inside[j], q = inside[(j+1)%inside.length];
      const d = distance(p), e = distance(q);
      if (d >= 0) next.push(p);
      if (d <= 0) outside.push(p);
      if (d*e < 0) {
        const t = d/(d-e);
        const hit: Point = [p[0]+t*(q[0]-p[0]), p[1]+t*(q[1]-p[1])];
        next.push(hit);
        outside.push(hit);
      }
    }
    if (!hasArea(next)) return [subject];
    if (hasArea(outside)) pieces.push(outside);
    inside = next;
  }
  return pieces;
}

