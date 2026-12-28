import type { City } from '../geo/types';
import { isCivicTower } from './civicTower';
import { isCastle, isDuomo } from './historicCentre';

export const landmarks = {
  roma: {name:'Via Roma',place:'Portici Lunghi e Corti',detail:'Vetrine e colonnati',available:(c:City)=>c.roads.some(r=>r.id===81073846)},
  tower: {name:'Torre Civica',place:'Via Aurelio Saffi',detail:'60 m · Orologio sull’ora di Casale',available:(c:City)=>c.buildings.some(isCivicTower)},
  castle: {name:'Castello dei Paleologi',place:'Piazza Castello',detail:'Portale orientale e cortili',available:(c:City)=>c.buildings.some(isCastle)},
  piazza: {name:'Piazza Castello',place:'Centro storico',detail:'Vista verso il Castello',available:(c:City)=>c.areas.some(a=>a.id===4703602)},
  duomo: {name:'Duomo di Sant’Evasio',place:'Piazza Duomo',detail:'Facciata e torri laterali',available:(c:City)=>c.buildings.some(isDuomo)},
};
export type Landmark=keyof typeof landmarks;
export const views={
  roma:[-142.3,1.65,50,2.4,1.3,-21],
  castle:[-479,6,-29,133,61,39],
  piazza:[-370,0,-12,88,124,57],
  duomo:[-6,11,-13,-45,16,-7],
};
