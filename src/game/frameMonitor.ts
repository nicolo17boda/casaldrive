/** Observe wall time, independently of the physics delta clamp. Ignore pauses,
 * adapt only after sustained pressure and recover resolution more slowly. */
export class FrameMonitor {
  private last:number|undefined;
  private intervals:number[]=[];
  private elapsed=0;
  private low=0;
  private high=0;
  scale=1;
  reset() {
    this.last=undefined;
    this.intervals.length=this.elapsed=this.low=this.high=0;
  }
  sample(now:number) {
    const last=this.last;
    this.last=now;
    if(last===undefined || now<=last)return;
    const dt=now-last;
    this.intervals.push(dt);
    this.elapsed+=dt;
    if(this.elapsed<2000)return;
    const sorted=this.intervals.sort((a,b)=>a-b);
    const fps=1000*sorted.length/this.elapsed;
    const p95=sorted[Math.floor(sorted.length*0.95)];
    const slow=sorted.filter(t=>t>50).length;
    const worst=sorted[sorted.length-1];
    this.low=fps<38 && p95>26 ? this.low+1 : 0;
    this.high=fps>54 && p95<22 ? this.high+1 : 0;
    const previous=this.scale;
    if(this.low>=2){this.scale=Math.max(0.7,Math.round(this.scale*10-1)/10);this.low=0;}
    if(this.high>=5){this.scale=Math.min(1,Math.round(this.scale*10+1)/10);this.high=0;}
    this.intervals.length=this.elapsed=0;
    return {fps,p95,slow,worst,scale:this.scale,changed:this.scale!==previous};
  }
}
