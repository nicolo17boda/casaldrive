import { readFileSync } from 'node:fs';
import { terrainHeight, buildingFoundation } from '../src/geo/terrain';
import type { City } from '../src/geo/types';
const city: City = JSON.parse(readFileSync('public/data/city.json', 'utf8'));
city.terrain = JSON.parse(readFileSync('public/data/terrain.json', 'utf8'));
const count = (values: string[]) => Object.fromEntries([...new Set(values)].sort().map(key =>
  [key, values.filter(value => value === key).length]));
const roadGrades = city.roads.map(road => {
  let maxGrade = 0;
  for (let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const samples=Math.max(1,Math.ceil(length/5));
    let previous=terrainHeight(city,...a);
    for(let j=1;j<=samples;j++) {
      const y=terrainHeight(city,a[0]+(b[0]-a[0])*j/samples,a[1]+(b[1]-a[1])*j/samples);
      if(length>0) maxGrade=Math.max(maxGrade,Math.abs(y-previous)/(length/samples));
      previous=y;
    }
  }
  return {id:road.id,name:road.name,width:road.width,source:road.widthSource,
    bridge:!!road.bridge,maxGradePercent:Math.round(maxGrade*1000)/10};
});
console.log(JSON.stringify({
  note:'Diagnostics of the bundled model, not ground measurements. Grades sampled every <=5 m from the coarse DEM.',
  roads:city.roads.length, buildings:city.buildings.length,
  widthSources:count(city.roads.map(r=>r.widthSource??'unknown')),
  heightSources:count(city.buildings.map(b=>b.heightSource??'unknown')),
  terrain:{step:city.terrain!.step,datum:city.terrain!.datum,source:city.terrain!.source},
  steepestRoads:roadGrades.sort((a,b)=>b.maxGradePercent-a.maxGradePercent).slice(0,20),
  foundationsToReview:city.buildings.map(b=>{
    const {base,bottom}=buildingFoundation(city,b);
    return {id:b.id,name:b.name,relief:Math.round((base-bottom-0.1)*100)/100};
  }).filter(b=>b.relief>2).sort((a,b)=>b.relief-a.relief),
},null,2));
