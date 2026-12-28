import type { WidthSource } from "./roadWidths";
export type Point = [number, number]; // east, south in metres
export interface Terrain {
  origin: Point; // geographic origin, must match City.origin
  x: number;
  z: number;
  step: number;
  columns: number;
  rows: number;
  datum: number; // subtract this absolute elevation for local scene Y
  heights: number[]; // row-major relative metres, north to south
  source: string;
}
export interface Road {
  surface?: string;
  id: number;
  name: string;
  points: Point[];
  width: number;
  widthSource?: WidthSource;
  highway?: string;
  drivable: boolean;
  bridge?: boolean;
}
export interface Building {
  roof?: { shape: 'flat' | 'gabled' | 'hipped'; height: number;
    heightSource: 'roof:height' | 'estimated'; orientation: 'along' | 'across' };
  heightSource?: import("./buildingDimensions").HeightSource;
  buildingType?: string;
  name?: string;
  holes?: Point[][];
  id: number;
  points: Point[];
  height: number;
}
export interface Area {
  vegetation?: 'park' | 'wood';
  surface?: string;
  parking?: boolean;
  name?: string;
  holes?: Point[][];
  id: number;
  points: Point[];
  kind: "green" | "square" | "water";
}
export interface City {
  treeRows?: {id:number; points:Point[]}[];
  streetDetails?: import("./streetDetails").StreetDetails;
  terrain?: Terrain;
  name: string;
  real: boolean;
  origin: [number, number];
  roads: Road[];
  buildings: Building[];
  areas: Area[];
  spawn: { x: number; z: number; yaw: number };
  bounds: [number, number, number, number];
  generatedAt?: string;
}
