import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,lightView,cellView,emitterView,plateView,loadView} from './geometry.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setLoad=r=>turnTo('load',r,()=>read().loadOhm,G.loadPitch);
 const setLight=e=>turnTo('lamp',e,()=>read().luxSet,G.luxPitch);
 const records=[];let voltageZero=0;
 function measured(stage) {
  const d=read();
  if(d.voltageV===null||d.currentMA===null) throw Error('Meter overrange');
  const V=d.voltageV-voltageZero;const I=d.loadOhm>0?1000*V/d.loadOhm:null;
  const p={stage,R:d.loadOhm,V,I,rawV:d.voltageV,rawI:d.currentMA,E:d.lux,P:d.loadOhm>0?1000*V*V/d.loadOhm:0};
  records.push(p);summary.readings.push({...p});return p;
 }
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* sample(r,stage) {
  r=Math.round(Math.max(G.loadMin,Math.min(G.loadMax,r))/G.loadQuantum)*G.loadQuantum;
  yield* setLoad(r);yield wait(G.stableAfterS+.1);
  return measured(stage);
 }
 function bracket(points) {
  points.sort((a,b)=>a.R-b.R);
  const best=points.reduce((b,p)=>p.P>b.P?p:b);
  const i=points.indexOf(best);
  return [points[Math.max(0,i-1)].R,points[Math.min(points.length-1,i+1)].R];
 }
 function* actions() {
  note('Overview','Prewired Si cell, fixed LED source, coplanar reference and passive load.',false);
  yield* photo('Cell and reference','Inspect the front grid, rear contact tab, reference diffuser and wiring.',cellView(state));
  yield front();
  yield* photo('Conditions','Read the required illuminance, fixed-spectrum calibration and cell temperature.',plateView(state));
  const required=read().requiredLux;
  yield front();
  if(!read().lampOn) yield camera.hit('power','press');
  yield* setLight(required);yield wait(4.5);
  // Adjust illumination from the independent reference photometer. Neither
  // the dial-to-lamp gain nor any meter bias is read from the forward model.
  for(let j=0;j<4;j++){
   const q=read();if(Math.abs(q.lux-required)<=2)break;
   const proposal=Math.round(q.luxSet*required/Math.max(1,q.lux));
   yield* setLight(proposal);yield wait(4.5);
  }
  yield* setLoad(0);yield wait(4);
  yield* photo('Electrical datum','Measure the terminal voltage with a shorted passive load.',meterView(state));
  voltageZero=read().voltageV;
  summary.voltageDatum={R:read().loadOhm,rawV:voltageZero,rawI:read().currentMA};
  yield front();
  yield* photo('Illuminance',`Set LIGHT to ${required} lx; verify the measured reference illuminance after settling.`,lightView(state));
  summary.readings.push({stage:'Illuminance check',...read()});
  yield front();
  // The first public look moves below the head. Refocus its now-visible face;
  // no camera teleport or hidden geometry is needed to see the emitting dies.
  const led=emitterView(state);
  yield camera.lookAt(led.target,led.horizontal,led.vertical,led.zoom);
  yield* photo('LED emitter','The powered LED packages are visible beneath the protective output window.',led);
  yield front();
  const coarse=[];
  for(const r of [0,4,8,12,18,27,40,60,90,135,200,240]) {
   const p=yield* sample(r,'Coarse');coarse.push(p);
   if(r===18) {
    yield* photo('Coarse scan','Scan load resistance and record the native voltage, current and resistance. Measure the terminal voltage and the passive load.',meterView(state));
    yield front();
   }
  }
  let [lo,hi]=bracket(coarse);
  // Two local grids use only measured U and I; no cell law or hidden maximum.
  for(let pass=0;pass<2;pass++) {
   const grid=[];
   for(let j=0;j<=6;j++)grid.push(yield* sample(lo+(hi-lo)*j/6,'Fine '+(pass+1)));
   [lo,hi]=bracket(grid);
  }
  // Repeated short-circuit checks remove native voltage offset and bound drift.
  yield* setLoad(0);yield wait(4);const checkedZero=read().voltageV;
  voltageZero=(voltageZero+checkedZero)/2;
  for(const p of records){p.V=p.rawV-voltageZero;p.I=p.R>0?1000*p.V/p.R:null;p.P=p.R>0?1000*p.V*p.V/p.R:0;}
  const best=records.reduce((b,p)=>p.P>b.P?p:b);
  yield* setLoad(best.R);yield wait(4);
  yield* photo('Fine scan','Refine the peak from both sides. Read absolute resistance on R_L, not the multi-turn dial angle.',loadView(state));
  yield front();
  const final=measured('Recheck');
  yield* photo('Peak check',`Recheck: U_L=${final.V.toFixed(4)} V, I=${final.I.toFixed(3)} mA, R_L=${final.R.toFixed(1)} ohm.`,meterView(state));
  const power=Number(final.P.toFixed(3)),load=final.R;
  note('Result',`Measured peak: ${power.toFixed(3)} mW at ${load.toFixed(1)} ohm. The broad peak makes load uncertainty larger than one encoder step.`,true,5.5);
  yield {action:'answer',power,load};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
