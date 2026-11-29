import {referenceTools} from '../shared/bench-metrology.js';
import {S,scatteringScreenView,scatteringControlView,scatteringOpticsView} from './light-scattering-geometry.js';

export function createScatteringPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Whitelist the numbers printed on the LCD. In particular no field, RNG,
 // specimen parameters, seed, model correlation or fitted quantity is read.
 const read=()=>{
  const {power,shutter,angleDeg,wavelengthNm,mediumIndex,periodMs,apertureUs,
   cursorA,cursorB,a,b,sampleCount,capacity,acquisitionS,meanV,recording,clipped}=readDisplay();
  return {power,shutter,angleDeg,wavelengthNm,mediumIndex,periodMs,apertureUs,
   cursorA,cursorB,a,b,sampleCount,capacity,acquisitionS,meanV,recording,clipped};
 };
 const set=(id,key,x,pitch)=>turnTo(id,x,()=>read()[key],pitch);
 function* photo(name,caption,pose=scatteringScreenView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* finishRecord() {
  while(read().sampleCount<read().capacity) {
   const r=read();yield wait(Math.min(2.048,(r.capacity-r.sampleCount)*r.periodMs*.001));
  }
  if(read().recording)throw Error('Acquisition clock did not hold at capacity');
 }
 function* measure() {
  yield* set('cursorA','cursorA',1,S.cursor.pitch);
  const start=read().a.excess;
  if(!(start>.1) || read().clipped>20)throw Error('Insufficient unsaturated homodyne signal');
  // Select a usable range by observed contrast, not a hidden relaxation time.
  let left=1,right=128;
  for(const n of [2,4,8,16,32,64,128]) {
   yield* set('cursorA','cursorA',n,S.cursor.pitch);
   left=n;if(read().a.excess<.78*start)break;
  }
  for(const n of [2,4,8,16,32,64,128].filter(n=>n>left)) {
   yield* set('cursorB','cursorB',n,S.cursor.pitch);
   right=n;if(read().b.excess<.28*start)break;
  }
  if(right<=left)throw Error('Decay is outside the selected sampling window');
  const rows=[];
  for(let i=0;i<5;i++) {
   const n=Math.round(left+(right-left)*i/4);
   yield* set('cursorB','cursorB',n,S.cursor.pitch);
   const r=read(),p=r.b;
   if(!(p.excess>0) || p.pairs<100000)throw Error('Insufficient finite intensity pairs');
   rows.push({angleDeg:r.angleDeg,lag:n,tauS:p.tauMs*.001,excess:p.excess,pairs:p.pairs});
  }
  summary.readings.push(...rows);
  const mx=rows.reduce((s,r)=>s+r.tauS,0)/rows.length;
  const my=rows.reduce((s,r)=>s+Math.log(r.excess),0)/rows.length;
  const rate=-rows.reduce((s,r)=>s+(r.tauS-mx)*(Math.log(r.excess)-my),0)
   /rows.reduce((s,r)=>s+(r.tauS-mx)**2,0);
  const r=read(),q=4*Math.PI*r.mediumIndex/(r.wavelengthNm*.001)*Math.sin(r.angleDeg*Math.PI/360);
  const result={kind:'measured log-slope',angleDeg:r.angleDeg,acquisitionS:r.acquisitionS,
   meanV:r.meanV,ratePerS:rate,qPerUm:q,diffusion:rate/(2*q*q)};
  summary.readings.push(result);return result;
 }
 function* actions() {
  note('dls-overview','Read the scattering angle, vacuum wavelength, and refractive index of the medium. Record scattered-light intensity for dynamic light scattering.',false);
  yield* photo('dls-optical-path','Laser illumination along a fixed axis is applied to a dilute monodisperse suspension. The radial receiving arm collects the scattered light. No reference beam is used, and 16 spatial speckles are used for detection.',scatteringOpticsView());
  yield front();if(!read().power)yield camera.hit('power','press');
  if(!read().shutter)yield camera.hit('shutter','press');
  yield* set('angle','angleDeg',60,S.angle.pitch);
  yield* set('period','periodMs',.25,S.period.pitch);
  yield* photo('dls-controls','The angle encoder drives the receiving arm, and Δt determines the sampling clock; A/B only selects the relevant delay, and TRC PAGE is used to review the original sampling.',scatteringControlView());
  yield front();yield camera.hit('record','press');
  yield wait(.032);
  yield* photo('dls-intensity-early','The first 128 samples: The fluctuations below CH 01 and the 16 speckle patterns are derived from the detection voltage of the true random field. The sampling interval is 0.250 ms.');
  yield front();yield wait(.032);
  yield* photo('dls-intensity-later','After another 32 ms, the measured intensity is displayed. The clock is advancing, and the waveform is changing. The relevant functions converge gradually with limited samples.');
  yield front();yield* finishRecord();
  const first=yield* measure();
  yield* photo('dls-decay-60',`At 60°, collect 32768 samples per channel over ${first.acquisitionS.toFixed(4)} s. Fit ln(g₂−1) to five positive correlation values to obtain a decay slope of ${first.ratePerS.toFixed(2)} s⁻¹.`);
  yield front();yield* set('angle','angleDeg',90,S.angle.pitch);
  yield* photo('dls-angle-90','Turning to 90°: Both the receiving axis and the scattering vector change simultaneously; changing the geometry will clear the old cache, and it is not possible to mix the intensity records of the two angles.',scatteringOpticsView());
  yield front();yield camera.hit('record','press');yield wait(.064);
  yield* photo('dls-second-acquisition','Re-measure another scattering angle under the same sampling clock, and observe a faster intensity-related decay.');
  yield front();yield* finishRecord();
  const second=yield* measure();
  yield* photo('dls-decay-90',`90°: The slope of the curve is calculated using five finite sample correlation points, resulting in a slope of ${second.ratePerS.toFixed(2)} s⁻¹. Both the curve and the number are derived from the second set of measured records.`);
  const ratio=second.ratePerS/first.ratePerS,expected=(second.qPerUm/first.qPerUm)**2;
  summary.readings.push({kind:'angle cross-check',observedRateRatio:ratio,geometryQSquaredRatio:expected});
  yield front();
  yield* photo('dls-q-check',`The measured slope ratio at the two angles is ${ratio.toFixed(3)}. The wavelength, refractive index, and scattering angles give a q² ratio of ${expected.toFixed(3)}. For homodyne intensity correlations, the decay rate is 2Dq².`);
  const diffusion=(first.diffusion+second.diffusion)/2;
  note('dls-answer',`Convert λ₀ to µm and calculate D = slope/(2q²) at each angle. The two estimates are ${first.diffusion.toFixed(4)} and ${second.diffusion.toFixed(4)}, with mean ${diffusion.toFixed(4)} µm²/s.`);
  yield {action:'answer',diffusion};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
