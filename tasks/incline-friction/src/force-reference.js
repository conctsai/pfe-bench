import {referenceTools} from '../shared/bench-metrology.js';
import {scopeView,probeView,forceTrackView,tractionBlockView} from './traction-geometry.js';

export function createForcePolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function* photo(name,caption,pose=scopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* cursor(t) {
  yield* turnTo('cursor',t,()=>read().cursor?.t??0,.1);
  return structuredClone(read().cursor);
 }
 function* actions() {
  note('HF-overview','The same inclined plane has a pin locked at 0°; a force measurement probe is connected in series with a limited stiffness traction chain, and an independent encoder records the slider displacement.',false);
  yield* photo('HF-specimen','The original contact shoe and 40 mm flag piece are retained; the new optical scale reading x is added, and the traction line remains horizontal at a fixed height.',tractionBlockView(state));
  yield front();
  const initial=read();
  if(initial.angleDeg!==0||Math.abs(initial.forceN)>.01)throw Error('Need a horizontal, unloaded tow probe');
  summary.readings.push({kind:'normal-load calibration',massG:initial.massG,normalN:initial.normalN,g:initial.g,angleDeg:initial.angleDeg,forceZeroN:initial.forceN});
  yield* photo('HF-normal','Read the support force N after the track weight has been tared, and record the measured total mass M. Use the measured force for the normal load.');
  yield front();
  yield* turnTo('speed',60,()=>read().speedSettingMmS,10);
  yield camera.hit('clear','press');yield camera.hit('record','press');yield camera.hit('motor','press');
  yield wait(.25);
  yield* photo('HF-ramp','Launch speed drive. When the slider has not moved, the flexible chain gradually extends, and the force increases due to real elastic and viscous responses.',probeView(state));
  yield front();for(let i=0;i<3;i++)yield wait(.25);
  yield* photo('HF-transition','At 200 Hz, the peak value before slip and the subsequent decline were recorded; the curve does not represent a preset trajectory of constant force or uniform motion.');
  yield front();for(let i=0;i<18;i++)yield wait(.25);
  yield camera.hit('record','press');yield camera.hit('motor','press');yield wait(.6);
  yield* photo('HF-acquired','Freeze the true F–t data; stop the motor without clearing the acquisition, nor resetting the slider.');
  const r=read(),peakTime=r.peakTime,peakN=r.peakN;
  if(!(peakN>0&&peakTime>0&&r.recordedSeconds>=5))throw Error('Incomplete force acquisition');
  const before=yield* cursor(Math.max(0,peakTime-.01));
  const after=yield* cursor(peakTime+.10);
  if(Math.abs(before.xMm-initial.rulerMm)>.2||after.xMm-before.xMm<.3)throw Error('Peak must bracket actual static-to-sliding transition');
  yield* cursor(peakTime);
  summary.readings.push({kind:'sampled onset',peakN,peakTime,before,after});
  yield* photo('HF-peak',`Peak value maintained at ${peakN.toFixed(3)} N; independent scales before and after starting to slide were measured to be ${before.xMm.toFixed(1)} → ${after.xMm.toFixed(1)} mm.`);
  const points=[];
  for(const t of [2,3,4,5])points.push(yield* cursor(t));
  const velocities=points.slice(1).map((p,i)=>(p.xMm-points[i].xMm)/((p.t-points[i].t)*1000));
  if(points.some(p=>p.contact!=='FREE')||Math.min(...velocities)<=0||Math.max(...velocities)-Math.min(...velocities)>.002)
   throw Error('Independent displacement check did not establish steady sliding');
  const mean=points.reduce((sum,p)=>sum+p.forceN,0)/points.length,N=initial.normalN;
  const mu_s=peakN/N,mu_k=mean/N;
  summary.readings.push({kind:'steady raw force and displacement',points,velocitiesMS:velocities,normalN:N});
  yield* photo('HF-steady',`The equally spaced scale readings give a speed of ${velocities.map(v=>(v*1000).toFixed(1)).join(', ')} mm/s. After confirming constant speed, read the mean plateau force of ${mean.toFixed(3)} N.`);
  yield front();yield* photo('HF-travel','A traction chain with a finite stroke, the same specimen, and true elongation; the encoder verifies the slider speed, not the motor setting value.',forceTrackView());
  note('HF-result',`With measured normal load N = ${N.toFixed(3)} N, μ_s = F_peak/N ≈ ${mu_s.toFixed(3)} and μ_k = F_mean/N ≈ ${mu_k.toFixed(3)}.`,true,5);
  yield {action:'answer',mu_s,mu_k};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
