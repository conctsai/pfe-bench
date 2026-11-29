import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,cellView,scaleView,legendView} from './geometry.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setX=x=>turnTo('path',x,()=>readDisplay().xMm,G.travel.pitchMm);
 const setF=f=>turnTo('frequency',f,()=>readDisplay().frequencyMHz,G.frequency.pitchMHz);
 function reading() {
  const r=readDisplay();
  if(!r.power||!r.locked||r.mode!=='ABS'||!Number.isFinite(r.phaseDeg))
   throw Error('Stable absolute phase panel readings');
  const row={xMm:r.xMm,frequencyMHz:r.frequencyMHz,phaseDeg:r.phaseDeg,signalMv:r.signalMv};
  summary.readings.push(row);return row;
 }
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('Overview','Modulating the envelope phase difference by changing the two-way optical path in a uniform medium to determine the propagation speed.',false);
  yield* photo('optical path','The emission and reception occur at the same end; move the immersed folding mirror, and the light travels back and forth twice within the medium.',cellView(state));
  yield front();
  yield* photo('Calibration','Reading the nameplate: The optical path change results in a displacement of twice; the unit of the encoder is millimeters, the unit of frequency is megahertz, and the unit of phase is degrees.',legendView(state));
  yield front();
  if(!readDisplay().power)yield camera.hit('power','press');
  if(readDisplay().mode!=='ABS')yield camera.hit('zero','press');
  yield* setF(90);
  const a=60,b=G.layouts[state.variant].cell.maxMm-20;
  const rows=[];
  for(const [i,x] of [a,(a+b)/2,b].entries()) {
   if(i)yield front();
   yield* setX(x);yield wait(2);
   const r=reading();rows.push(r);
   yield* photo(['starting point','midpoint','end point'][i],
    `Group ${i+1}: Displacement of ${r.xMm.toFixed(1)} mm, frequency of ${r.frequencyMHz.toFixed(2)} MHz, phase of ${r.phaseDeg.toFixed(1)}°.`,meterView(state));
  }
  yield front();
  yield* photo('Travel scale','Verify the position of the moving mirror and the millimeter ruler; the displacement of the screen is a one-way distance, not a round-trip optical path.',scaleView(state));
  // Unwrap adjacent OBSERVED phase readings, not an unquantized model value.
  const unwrapped=[rows[0].phaseDeg];
  for(let i=1;i<rows.length;i++) {
   let d=rows[i].phaseDeg-rows[i-1].phaseDeg;
   while(d<=-180)d+=360;while(d>180)d-=360;
   if(d<=0||d>=175)throw Error('The phase step does not meet the unambiguous measurement condition.');
   unwrapped.push(unwrapped[i-1]+d);
  }
  const lengths=rows.map(r=>G.passes*r.xMm/1000);
  const meanL=lengths.reduce((s,v)=>s+v,0)/3,meanP=unwrapped.reduce((s,v)=>s+v,0)/3;
  const slope=lengths.reduce((s,l,i)=>s+(l-meanL)*(unwrapped[i]-meanP),0)/lengths.reduce((s,l)=>s+(l-meanL)**2,0);
  const speed=360*rows[0].frequencyMHz*1e6/slope;
  const residual=Math.max(...lengths.map((l,i)=>Math.abs(unwrapped[i]-(meanP+slope*(l-meanL)))));
  if(residual>.3)throw Error('The phase readings at three points are not collinear. Please wait for stabilization or check the loopback.');
  yield front();
  yield* photo('calculation',`The slope of phase versus round-trip path length gives a propagation speed of about ${speed.toExponential(3)} m/s. The three-point residual is ${residual.toFixed(2)}°.`,meterView(state));
  note('Result','The propagation speed of the modulated envelope in a medium is not the speed of light in a vacuum, nor is it the phase velocity of the optical carrier wave.',true,5);
  yield {action:'answer',speed};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
