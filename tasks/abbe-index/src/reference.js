import {referenceTools} from '../shared/bench-metrology.js';
import {G,FRONT} from './geometry.js';
import {UPPER_ROW, LOWER_ROW} from './eyepiece.js';
import {meterView, prismView, scaleView, calibrationView, controlsView, driveView, pupilView, focusView} from './render.js';

// Only native rendered 8-bit pixels, not radiance/shaft/target state.
export function visibleEdge(pixels) {
 if (!pixels || pixels.length !== 512) throw Error('No native eyepiece image');
 const p = Array.from(pixels, code => 255 * (code / 255) ** 2.2);
 for (let x = 253; x <= 259; x++)
  p[x] = p[252] + (p[260] - p[252]) * (x - 252) / 8;
 const smoothed = p.map((_, x) => {
  let sum = 0;
  for (let j = -2; j <= 2; j++) sum += p[Math.max(0, Math.min(511, x + j))];
  return sum / 5;
 });
 const contrast = smoothed[24] - smoothed[487];
 // The deposited twin pupil transmits half the previous aperture flux.
 // Threshold is in actual quantized pixels, not a hidden optical intensity.
 if (contrast < 8) return null; // fixed exposure also falls as image distance grows
 let best = 0, index = -1;
 const drops = [];
 for(let x=16;x<496;x++) {
  const drop=smoothed[x-6]-smoothed[x+6];drops[x]=drop;
  // A second pupil edge can remain visible when the strongest one is clipped.
  if(x>=34&&x<=477&&drop>best){best=drop;index=x;}
 }
 if (best < 2 || index < 34 || index > 477) return null;
 let weightedX = 0, weights = 0;
 for (let x = Math.max(16, index - 24); x <= Math.min(495, index + 24); x++) {
  const w = Math.max(0, drops[x] - .92 * best);
  weightedX += w * x; weights += w;
 }
 return {offsetDeg: (weightedX / weights - 255.5) * 2 * G.fieldHalfDeg / 511,
  sharpness: best / Math.max(50, contrast)};
}

export function visibleBoundary(upperPixels,lowerPixels) {
 const upper=visibleEdge(upperPixels),lower=visibleEdge(lowerPixels);
 if(!upper||!lower)return null;
 const dv=(LOWER_ROW-UPPER_ROW)*2*G.fieldHalfDeg/511;
 const f=(255.5-UPPER_ROW)/(LOWER_ROW-UPPER_ROW);
 return {offsetDeg:upper.offsetDeg*(1-f)+lower.offsetDeg*f,
  sharpness:(upper.sharpness+lower.sharpness)/2,
  slope:(upper.offsetDeg-lower.offsetDeg)/dv};
}

export function createPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,front}=referenceTools(state,renderer,view);
 let cert,angleGain=1.6;
 function* photo(name,caption,pose){note(name,caption);yield front();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* turn(id,t){yield front();yield camera.hit(id,'turn',Math.max(-20,Math.min(20,t)));}
 function boundary(){return visibleBoundary(renderer.readEyepiece(UPPER_ROW),renderer.readEyepiece(LOWER_ROW))??visibleEdge(renderer.readEyepiece());}
 function* field(name){yield* photo(name,'Native eyepiece image and crosshair.',meterView(state));const b=boundary();summary.opticalReadings.push(b?{...b,scale:readDisplay()}:null);return b;}
 function* search(name){let b=yield* field(name);if(b)return b;
  yield* turn('angle',-20);b=yield* field(name);
  for(let j=0;!b&&j<14;j++){yield* turn('angle',1);b=yield* field(name);}if(!b)throw Error('No boundary in actual angular scan');return b;}
 function* center(b,name){
  for(let j=0;j<24;j++){
   if(!b)b=yield* search(name);
   if(Math.abs(b.offsetDeg)<.018)return b;
   const t=Math.max(-.9,Math.min(.9,b.offsetDeg/angleGain));
   yield* turn('angle',t);let next=yield* field(name);
   if(next){const g=(b.offsetDeg-next.offsetDeg)/t;if(g>.25&&g<4)angleGain=g;

   }b=next;
  }if(!b||Math.abs(b.offsetDeg)>.05)throw Error('Boundary not centred '+JSON.stringify({b,angleGain,tail:summary.opticalReadings.slice(-14)}));return b;
 }
 const angle=m=>m.variant==='encoder'?m.thetaDeg:Math.asin(m.n/cert.prismIndex)*180/Math.PI;
 function* scale(name){yield* photo(name,'Native angle/index scale.',scaleView(state));return {...readDisplay()};}
 function* actions(){
  summary.opticalReadings=[];note('overview','Liquid index measurement using a reference liquid.',false);
  if(!readDisplay().power)yield camera.hit('power','press');
  yield* photo('reference-data','Certified reference liquid and prism.',calibrationView());cert=renderer.readCertificate();
  if(!Number.isFinite(cert.referenceIndex)||!Number.isFinite(cert.prismIndex))throw Error('Reference certificate unreadable');
  yield* turn('cell',20);yield* turn('focus',-20);let b=yield* search('reference-search');
  // Empirical focus sweep. Compare only sharpness in native eyepiece pixels.
  let best={j:0,sharpness:b.sharpness};
  for(let j=1;j<=16;j++){yield* turn('focus',.5);b=yield* field('focus-scan');if(b&&b.sharpness>best.sharpness)best={j,sharpness:b.sharpness};}
  yield* turn('focus',-20);yield* turn('focus',best.j*.5);b=yield* search('focused');
  const ratio=cert.referenceIndex/cert.prismIndex,rollEstimate=b=>Math.asin(Math.max(-.99,Math.min(.99,-(b.slope??0)*ratio/Math.hypot(1,b.slope??0))))*180/Math.PI;
  let rollGain=2;
  for(let j=0;j<8;j++){if(!b)b=yield* search('reference-orientation');const gamma=rollEstimate(b);if(Math.abs(gamma)<.25)break;
   const t=-gamma/rollGain;yield* turn('roll',t);const q=yield* field('boundary-orientation');
   if(q){const g=(rollEstimate(q)-gamma)/t;if(g>.3&&g<5)rollGain=g;}b=q;
  }
  b=yield* center(b,'reference-aligned');const r=yield* scale('reference-scale');
  const thetaReference=angle(r),certifiedTheta=Math.asin(ratio)*180/Math.PI;
  yield* turn('cell',-20);b=yield* search('sample-search');b=yield* center(b,'sample-aligned');
  const m=yield* scale('sample-scale'),thetaSample=angle(m),correctedTheta=thetaSample+certifiedTheta-thetaReference;
  const n=cert.prismIndex*Math.sin(correctedTheta*Math.PI/180);
  summary.calibration={reference:r,sample:m,cert,thetaReference,thetaSample,certifiedTheta,correctedTheta,focusSweep:best};
  note('Result',`Measured index ${n.toFixed(5)}`,true,5);
  yield {action:'answer',n:Number(n.toFixed(5))};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
