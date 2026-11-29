// Array reference: numerical inputs come ONLY from the last actually rendered
// readable surface. The world reader is deliberately not a parameter here.
import {referenceTools} from '../shared/bench-metrology.js';
import {opticalViews,OPT} from './optical-geometry.js';
import {arrayViews} from './optical-array-geometry.js';
import {liftFromScale} from './optical-physics.js';
import {baselineFromSides,receiverPoint} from './optical-metrology.js';

export function trapezoidTemperature(samples,positions,L) {
 if(samples.length!==positions.length || positions[0]!==0 || positions.at(-1)!==L)
  throw Error('Incomplete spatial interval in transcribed marks');
 let integral=0;
 for(let i=1;i<samples.length;i++)integral+=(positions[i]-positions[i-1])*(samples[i-1]+samples[i])/2;
 return integral/L;
}
export function createArrayPolicy(state,renderer,view) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 if(typeof renderer.readNative!=='function')throw Error('Missing renderer-bound native facade');
 let elapsed=0,selected=null;const calibration={};
 function take(name,keys) {
  const presented=renderer.readNative(),out={};
  for(const key of keys) {
   if(presented[key]===undefined)throw Error('Native reading not currently visible: '+key+'; visible: '+Object.keys(presented).join(','));
   out[key]=structuredClone(presented[key]);
  }
  summary.readings.push({kind:name,timeSeconds:elapsed,...out});return out;
 }
 function* aim(pose) {
  if(pose.zoom>view().zoom*10+1e-9)
   yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,view().zoom*10);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* photo(name,caption,pose) {
  yield* aim(pose);note(name,caption,false);
 }
 function* measure(name,caption,pose,keys) {
  yield* aim(pose);
  const reading=take(name,keys);
  note(name,typeof caption==='function'?caption(reading):caption,false);
  return reading;
 }
 function* blocks(n) {
  // Controlled time only; no unobserved settling or hidden sensor polling.
  for(let i=0;i<n;i++){yield wait(30);elapsed+=30;}
 }
 function* choose(channel) {
  yield front();
  if(selected===null)yield camera.hit('temperatureSelector','turn',-20); // real lower stop
  const current=selected??0;
  if(current!==channel)yield camera.hit('temperatureSelector','turn',(channel-current)/9);
  // Do not assume the command is a measurement; the LCD must confirm it.
 }
 function* temperature(name,channel) {
  yield* choose(channel);
  const r=yield* measure(name,r=>`CH ${r.temperatureChannel+1}: ${r.temperatureC.toFixed(1)} °C`,
   opticalViews.temperature(),['temperatureChannel','temperatureC']);
  if(r.temperatureChannel!==channel)throw Error('Visible channel does not match requested detent');
  selected=r.temperatureChannel;return r.temperatureC;
 }
 const z=()=>50+calibration.L0mm-.35;
 const footPose=(target,h=0,v=82,zoom=24)=>({horizontal:h,vertical:v,zoom,target});
 function receiverPose(s,zoom) {
  return {horizontal:-90,vertical:-calibration.receiverPitchDeg,zoom,
   target:receiverPoint([-430+calibration.distanceMm,100,z()],calibration.receiverPitchDeg,s)};
 }
 function* scale(name) {
  yield front();
  // The wide image supports only a whole-mm coarse reading. That PRESENTED
  // value, not an oracle spot coordinate, guides the ordinary next look.
  const coarse=yield* measure(name+'-full','Overview of the receiving scale with millimeter divisions',receiverPose(45,4.8),['scaleCoarseMm']);
  const fine=yield* measure(name,r=>`Reflected light spot: ${r.scaleMm.toFixed(1)} mm`,receiverPose(coarse.scaleCoarseMm,12),['scaleMm']);
  return fine.scaleMm;
 }
 function* sample(name) {
  const temperatures=[];
  for(let k=0;k<calibration.channelPositionsMm.length;k++)temperatures.push(yield* temperature(name+'-ch'+(k+1),k));
  const s=yield* scale(name+'-spot');
  const sample={L0mm:calibration.L0mm,referenceC:calibration.referenceC,baselineMm:calibration.baselineMm,
   distanceMm:calibration.distanceMm,receiverPitchDeg:calibration.receiverPitchDeg,scaleMm:s,
   temperatureC:trapezoidTemperature(temperatures,calibration.channelPositionsMm,calibration.L0mm)};
  summary.readings.push({kind:name+'-reduction',timeSeconds:elapsed,temperatures,...sample});
  return {...sample,temperatures};
 }
 function* actions() {
  note('overview','optical lever, fixed temperature channel, and receiving scale',false);
  Object.assign(calibration,yield* measure('dimensions','Check the L₀ and T₀ nameplate values and the units on the three-foot gauge.',
   {horizontal:0,vertical:80,zoom:6.5,target:[-442,3,29.2]},['L0mm','referenceC']));
  yield front();
  yield* photo('tripod-rules','Three-legged lever and AC, BC, AB measuring rods',footPose([-450,100,z()+12],0,82,7.2));
  yield front();
  const ac=yield* measure('ac-index',r=>`AC end index = ${r.ACIndexMm.toFixed(1)} mm`,
   footPose([-433.3,52.7,z()+7.52],35),['ACIndexMm']);
  yield front();
  const bc=yield* measure('bc-index',r=>`BC end index = ${r.BCIndexMm.toFixed(1)} mm`,
   footPose([-433.3,147.3,z()+7.52],-35),['BCIndexMm']);
  yield front();
  const ab0=yield* measure('ab-origin','AB ruler zero line',footPose([-426,55,z()+19.52],90),['ABZeroMm']);
  yield front();
  const ab=yield* measure('ab-index',r=>`End point of AB: ${r.ABIndexMm.toFixed(1)} mm`,
   footPose([-426,145,z()+19.52],90),['ABIndexMm']);
  // Already presented endpoint readings give a coarse camera location for
  // C. The actual zero indices are then viewed before the final reduction.
  const aimB=baselineFromSides({ACmm:ac.ACIndexMm,BCmm:bc.BCIndexMm,ABmm:ab.ABIndexMm-ab0.ABZeroMm});
  const half=(ab.ABIndexMm-ab0.ABZeroMm)/2,leg=Math.hypot(aimB,half);
  yield front();
  const origin=yield* measure('rule-origins','Zero marks of the two diagonal scales at foot C',
   footPose([-430-aimB-half/leg*5.05,100-aimB/leg*5.05,z()+7.85],-90,72,22),['ACZeroMm','BCZeroMm']);
  calibration.footSidesMm={ACmm:ac.ACIndexMm-origin.ACZeroMm,BCmm:bc.BCIndexMm-origin.BCZeroMm,ABmm:ab.ABIndexMm-ab0.ABZeroMm};
  calibration.baselineMm=baselineFromSides(calibration.footSidesMm);
  yield front();
  Object.assign(calibration,yield* measure('selector-map','Position readout by channel (x in mm)',
   arrayViews.selector(),['channelPositionsMm']));
  yield front();
  // Ordinary homing/travel; the result is still read from the rail, not
  // calculated from commanded turns or obtained before the readable view.
  yield camera.hit('distance','turn',20);
  yield camera.hit('distance','turn',-2);
  Object.assign(calibration,yield* measure('distance',r=>`Rail index reading = ${r.distanceMm.toFixed(0)} mm`,
   {horizontal:0,vertical:82,zoom:8,target:[670,-55,29.2]},['distanceMm']));
  yield front();
  const pitchPose={horizontal:0,vertical:0,zoom:14,target:[-430+calibration.distanceMm+9,37,z()+9]};
  const before=yield* measure('initial-receiver-pitch',r=>`Receiving scale angle = ${r.receiverPitchDeg.toFixed(1)}°`,pitchPose,['receiverPitchDeg']);
  yield camera.hit('receiverPitch','turn',(20-before.receiverPitchDeg)/10);
  Object.assign(calibration,yield* measure('receiver-pitch',r=>`Receiving scale angle = ${r.receiverPitchDeg.toFixed(1)}°`,pitchPose,['receiverPitchDeg']));
  yield front();
  const leverPose={horizontal:50,vertical:42,zoom:8,target:[-430,100,z()]};
  yield* photo('lever-contact','Identify the two rear pivot feet, the front foot in contact with the rod end, and the mirror.',leverPose);
  yield front();yield camera.hit('target','turn',-20);
  yield* blocks(20); // 600 s controlled low-setting interval; not a stability oracle
  const cold=yield* sample('cold');
  yield front();yield camera.hit('target','turn',.5*OPT.targetTravelTurns);
  const beforeHeat=yield* temperature('heating-start',3);
  yield* blocks(3);
  const trial=yield* temperature('heating-response',3);
  // Unknown initial power is resolved by an ACTUALLY VIEWED thermal response,
  // not by reading a private switch bit or confusing the heater lamp with it.
  if(trial-beforeHeat<1) {
   yield front();yield camera.hit('power','press');yield* blocks(20);
  } else yield* blocks(17);
  const middle=yield* sample('middle');
  yield front();yield camera.hit('target','turn',20);yield* blocks(20);
  const hot=yield* sample('hot');
  yield front();yield* photo('hot-lever-contact','Hot-state three-legged contact and mirror surface; the support displacement is not exaggerated.',leverPose);
  yield* scale('final-spot');
  // Simultaneously infer local linear and quadratic strain from three actual
  // spatial temperature/optical readings; no material coefficient enters.
  const moment=r=>{
   let q=0;const x=calibration.channelPositionsMm,T=r.temperatures.map(t=>t-calibration.referenceC);
   for(let i=1;i<T.length;i++)q+=(x[i]-x[i-1])*(T[i-1]**2+T[i-1]*T[i]+T[i]**2)/3;
   return q/calibration.L0mm;
  };
  const displacement=r=>1e6*liftFromScale(r.scaleMm,r.distanceMm,r.baselineMm,r.receiverPitchDeg)/r.L0mm;
  const a=middle.temperatureC-cold.temperatureC,b=moment(middle)-moment(cold),
   c=hot.temperatureC-cold.temperatureC,d=moment(hot)-moment(cold),
   u=displacement(middle)-displacement(cold),v=displacement(hot)-displacement(cold),
   alpha=(u*d-v*b)/(a*d-c*b),curvature=(a*v-c*u)/(a*d-c*b);
  summary.readings.push({kind:'local-strain-fit',alpha,curvature,middleMoment:moment(middle),hotMoment:moment(hot)});
  note('result','Final state receiver scale and reflected light spot; measurement recording completed',true,5.5);
  yield {action:'answer',alpha};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
