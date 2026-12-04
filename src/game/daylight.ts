/** Approximate solar position from NOAA fractional-year equations.
 * Uses the computer's actual instant and the map coordinates, so DST/timezone
 * changes do not shift the sun incorrectly. No network or accelerated game clock.
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF */
export function daylight(date: Date, latitude: number, longitude: number) {
  const rad=Math.PI/180;
  const year=date.getUTCFullYear();
  const days=(Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86400000;
  const elapsed=(date.getTime()-Date.UTC(year,0,1))/86400000;
  const gamma=2*Math.PI/days*(elapsed-0.5);
  const eq=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
  const decl=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
  const minutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60;
  const hour=((minutes+eq+4*longitude)/4-180)*rad;
  const lat=latitude*rad;
  const east=-Math.cos(decl)*Math.sin(hour);
  const up=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(hour);
  const south=Math.sin(lat)*Math.cos(decl)*Math.cos(hour)-Math.cos(lat)*Math.sin(decl);
  const altitude=Math.asin(Math.max(-1,Math.min(1,up)))/rad;
  const smooth=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  return {altitude,direction:[-east,-up,-south] as [number,number,number],
    day:smooth(-7,8,altitude),night:1-smooth(-4,1,altitude),sun:smooth(-0.8,8,altitude)};
}
