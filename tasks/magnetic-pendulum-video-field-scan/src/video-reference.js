import {referenceTools} from '../shared/bench-metrology.js';
import {videoReadView,videoMeterView,videoControlsView,videoPendulumView,videoGapView,
 videoCalibrationView,videoCameraView,videoProbeView,videoCassetteView} from './video-geometry.js';

// Reduction of PUBLIC, selected image positions only. No access to the specimen,
// torque model, stored frame arrays, live mechanical angle, or answer target.
export function createVideoPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const plateName=p=>p==='solid'?'Solid Plate':'Slotted Plate';
 const frameText=f=>`Frame ${f.index}, t = ${f.time.toFixed(5)} s, u = ${f.u.toFixed(1)} px, v = ${f.v.toFixed(1)} px`;
 const fit=points=>{
  const mx=points.reduce((s,p)=>s+p[0],0)/points.length,my=points.reduce((s,p)=>s+p[1],0)/points.length;
  const slope=points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/points.reduce((s,p)=>s+(p[0]-mx)**2,0);
  return {slope,intercept:my-slope*mx};
 };
 function* photo(name,caption,pose){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* goPhoto(name,caption,pose){yield front();yield* photo(name,caption,pose);}
 function reading(){
  const r=readDisplay(),f=r.frame,c=r.calibration;
  if(f.index===null) throw Error('Select a recorded frame, not the live image');
  // The reference reads the visible red optical dot from the same rendered
  // camera footage; no projected point or stored mechanical angle is used.
  const image=renderer.videoPixels();let x=0,y=0,n=0;
  for(let v=560;v<730;v++)for(let u=450;u<830;u++){
   const k=(v*image.width+u)*4,R=image.data[k],G=image.data[k+1],B=image.data[k+2];
   if(R>65&&R>G*1.6&&R>B*1.35){x+=u+.5;y+=v+.5;n++;}
  }
  if(n<8)throw Error('Optical dot not resolved in rendered footage');
  const u=Math.round(x/n*10)/10,v=Math.round(y/n*10)/10;
  return {index:f.index,time:f.time,u,v,
   amplitude:Math.atan2(u-c.pivotU,v-c.pivotV)*180/Math.PI};
 }
 function* frame(index){
  const n=Math.max(0,Math.min(readDisplay().frameCount-1,Math.round(index)));
  yield* turnTo('frame',n,()=>readDisplay().frameIndex,120);
  return reading();
 }
 function* peakNear(center,span=32){
  // A manually operated viewer: coarse jogs, then individual adjacent frames.
  // The wider late-time bracket allows period drift and first-period pixel rounding.
  const samples=new Map();
  function* sample(n){const r=yield* frame(n);samples.set(r.index,r);return r;}
  function best(){
   const maxU=Math.max(...[...samples.values()].map(r=>r.u));
   const tied=[...samples.values()].filter(r=>r.u===maxU).sort((a,b)=>a.index-b.index);
   return tied[Math.floor(tied.length/2)];
  }
  for(const dx of [-span,0,span]) yield* sample(center+dx);
  for(let step=Math.ceil(span/2);step>=1;step=Math.floor(step/2)){
   const b=best();yield* sample(b.index-step);yield* sample(b.index+step);
  }
  let chosen,before,after;
  for(let i=0;i<12;i++){
   chosen=best();before=yield* sample(chosen.index-1);after=yield* sample(chosen.index+1);
   if(chosen.u>=before.u && chosen.u>=after.u) break;
  }
  chosen=yield* frame(chosen.index);
  if(chosen.u<before.u || chosen.u<after.u) throw Error('Adjacent frames do not bracket the observed maximum at '+chosen.index);
  return {...chosen,neighbors:[before,after]};
 }
 function* firstPeriod(){
  const fps=readDisplay().calibration.fps,samples=[];
  // Broadly scan the first return; no mechanical frequency is supplied to the policy.
  for(let n=Math.round(.75*fps);n<=1.5*fps;n+=10) samples.push(yield* frame(n));
  const best=samples.sort((a,b)=>b.u-a.u)[0];
  return yield* peakNear(best.index,6);
 }
 function* measurement(plate,tap){
  const name=`video-${plate}-tap${tap}`;
  yield front();yield camera.hit('reset','press');
  if(readDisplay().plate!==plate) yield camera.hit('plate','press');
  yield* turnTo('field',tap,()=>readDisplay().tap,4);
  if(!readDisplay().magnet) yield camera.hit('magnet','press');
  yield* turnTo('probe',140,()=>readDisplay().probeMm,20);yield wait(4);
  const cal=readDisplay(),B=(cal.hallV-cal.calibration.hallZeroV)/cal.calibration.hallSensitivityVPerMT;
  if(cal.probeStatus!=='IN GAP') throw Error('Field calibration requires an inserted Hall probe');
  yield* photo(name+'-hall',`${plateName(plate)}, current setting ${tap}. Read the Hall voltage of ${cal.hallV.toFixed(4)} V and coil current of ${cal.currentA.toFixed(3)} A. The nameplate offset and sensitivity give an air-gap field of ${B.toFixed(2)} mT.`,videoMeterView());
  if(plate==='solid'&&tap===0) yield* goPhoto('video-hall-in',`The ${plateName(plate)} has been clamped; the Hall probe travel is ${cal.probeMm.toFixed(1)} mm, with the sensitive surface located at the center of a 16 mm air gap. The probe must be fully retracted before releasing the pendulum plate.`,videoProbeView());
  yield front();yield* turnTo('probe',0,()=>readDisplay().probeMm,20);
  yield camera.hit('record','press');yield camera.hit('release','press');
  if(!readDisplay().recording) throw Error('External-trigger camera did not start');
  note(name+'-motion',`Let ${plateName(plate)} swing freely at ${B.toFixed(2)} mT and record marker coordinates u and v in pixels at 120 frames/s. Waiting advances simulation time t in seconds. The saved video allows turning points to be identified afterward.`,false,2.4);
  // Real evolving frames at 0.1 s intervals illustrate the motion; the remaining
  // acquisition can run unattended, without any wall-clock reaction requirement.
  yield wait(32);
  if(readDisplay().frameCount!==3841 || readDisplay().recording) throw Error('32 s frame memory incomplete');
  yield front();if(!readDisplay().crop) yield camera.hit('crop','press');
  yield* photo(name+'-start',`${plateName(plate)} at a field of ${B.toFixed(2)} mT. ${frameText(reading())}. Frame 0 shows release from rest. Use the marker coordinates and frame times to find turning points and determine the decay rate.`,videoReadView());
  const initial=yield* frame(0),first=yield* firstPeriod(),T=first.time-initial.time;
  if(!(T>.7&&T<1.5)) throw Error('The observed return period is not resolved');
  const preliminary=Math.log(initial.amplitude/first.amplitude)/T;
  const endTime=Math.min(20,Math.log(initial.amplitude/4.8)/Math.max(.0001,preliminary));
  let cycles=Math.max(3,Math.floor(endTime/T));
  let last=yield* peakNear(first.index*cycles);
  while(last.amplitude<4.15 && cycles>3){cycles--;last=yield* peakNear(first.index*cycles);}
  const peaks=[initial,first,last].sort((a,b)=>a.time-b.time);
  if(peaks.some(p=>p.amplitude<4||p.amplitude>12)) throw Error('Use only observed amplitudes in the 4–12 degree window '+JSON.stringify({plate,tap,peaks}));
  const gamma=-fit(peaks.map(p=>[p.time,Math.log(p.amplitude)])).slope;
  // Re-show a widely separated observed turning frame for the illustrated reading.
  yield* frame(last.index);
  note(name+'-reading',`${plateName(plate)} at a field of ${B.toFixed(2)} mT. ${frameText(last)}. Select turning frames between 4° and 12°, compute amplitude using atan2(u−u0, v−v0), and fit ln(A) against t. The amplitude decay rate is ${gamma.toFixed(5)} s^-1.`,false,5);
  const record={plate,tap,hallV:cal.hallV,currentA:cal.currentA,fieldMT:B,
   clip:readDisplay().selectedClip+1,peaks,gamma};summary.readings.push(record);
  return record;
 }
 function* actions(){
  note('video-overview',`The current clamping is ${plateName(readDisplay().plate)}. This device uses multi-magnetic field recording to compare solid plates with grooved plates: observe the changes in marked coordinates u, v (px) over time t (s), and calibrate the air-gap magnetic field with a Hall probe (mT).`,false,4);
  yield* photo('video-calibration','Reading the calibration values of the camera and Hall elements.',videoCalibrationView());
  yield front();yield camera.hit('reset','press');yield* turnTo('launch',11.8,()=>readDisplay().launchDeg,1);
  yield* photo('video-controls',`The launch limit of ${plateName(readDisplay().plate)} is ${readDisplay().launchDeg.toFixed(2)}°. REC is ready for recording. RELEASE to release, BRAKE to brake, but recording will be retained. FRAME JOG to view coordinates (px) and time (s) frame by frame. The Hall probe must be retracted to 0 mm before releasing.`,videoControlsView());
  const scans={};
  for(const plate of ['solid','slotted']){
   scans[plate]=[];for(const tap of [0,3]) scans[plate].push(yield* measurement(plate,tap));
  }
  // Separate fitted intercepts preserve the unequal zero-field backgrounds.
  const solid=fit(scans.solid.map(r=>[(r.fieldMT/1000)**2,r.gamma]));
  const slot=fit(scans.slotted.map(r=>[(r.fieldMT/1000)**2,r.gamma]));
  const Bstar=readDisplay().prescribedFieldMT/1000,decay=(solid.slope-slot.slope)*Bstar**2;
  summary.fieldFits={solid,slotted:slot,fieldUnit:'T',rateUnit:'s^-1'};
  yield* goPhoto('video-field-fit',`The solid plate and grooved plate are fitted to the equation gamma(B) = intercept + k B², where B is measured in T and the amplitude decay rate is measured in s^-1. Two sets of zero-field recordings are used to constrain the respective backgrounds. The magnetic field additional decay is calculated at the B* = ${readDisplay().prescribedFieldMT.toFixed(1)} mT specified on the plate.`,videoCalibrationView());
  yield* goPhoto('video-final-frame',`Final video recording of the slotted screen: ${frameText(reading())}. You can continue to check each frame. Using CLIP, you can also retrieve previous solid-screen and slotted-screen recordings. Compare the marker coordinates (px) and frame time (s).`,videoMeterView());
  note('video-result',`At B*, the field-induced increase in amplitude decay rate is larger for the solid plate than for the slotted plate by (k_solid−k_slotted)B*² = ${decay.toFixed(5)} s^-1. The energy decay rate changes twice as fast.`,true,7);
  yield {action:'answer',decay};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
