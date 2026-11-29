import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G,detectorView,opticsView,specimenView} from './diffraction-geometry.js';

// Operate only on the same finite, quantised camera pixels and encoder values
// drawn on the monitor. No specimen dimensions or world-private field queries.
export function observedMinima(r){
 const p=r.profile,step=r.plotStepMm;
 const guard=4*r.wavelengthNm*1e-6*r.focalMm/(Math.PI*r.beamRadiusMm)+2*step;
 const smooth=p.map((v,i)=>(p[Math.max(0,i-1)].adu+v.adu+p[Math.min(p.length-1,i+1)].adu)/3);
 const positive=[],negative=[];
 for(let i=2;i<p.length-2;i++){
  if(Math.abs(p[i].x)<guard||smooth[i]>smooth[i-1]||smooth[i]>=smooth[i+1])continue;
  // A finite-ADC trough can have a flat bottom. Require a falling edge before
// the whole plateau, not a staircase on a rising shoulder, and read its centre.
  let first=i;while(first>1&&smooth[first-1]===smooth[i])first--;
  if(smooth[first-1]<=smooth[i])continue;
  const a=p[i-1].adu,b=p[i].adu,c=p[i+1].adu,den=a-2*b+c;
  const correction=den>0?Math.max(-.5,Math.min(.5,.5*(a-c)/den))*step:0;
  const x=first<i?(p[first].x+p[i].x)/2:p[i].x+correction;
  if(Math.abs(x)<guard)continue;
  (x>0?positive:negative).push(x);
 }
 positive.sort((a,b)=>a-b);negative.sort((a,b)=>b-a);
 return {positive,negative};
}

export function createDiffractionPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const target=(id,x)=>turnTo(id,x,()=>{
  const r=read();return id==='focus'?r.focusCommandMm:id==='wire'?r.wireCommandMm:r[id==='cursorA'?'A':'B'].x;
 },id==='focus'?G.focusPitch:id==='wire'?G.wirePitch:G.cursorPitch);
 function* photo(name,caption,pose=detectorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 note('overview','Measure wire diameter by diffraction using an expanded laser beam, a Fourier lens, and a focal-plane camera.',false);
 function* actions(){
  yield* photo('wire-mount','The thin wire is clamped vertically, with the optical axis passing through the middle section; the mechanical scale does not indicate the diameter of the wire.',specimenView());
  yield front();
  if(!read().power)yield camera.hit('laser','press');
  yield wait(.8);
  yield* photo('uncalibrated-plane','The initial detection surface is not at the rear focal plane, resulting in a diffraction pattern that changes with propagation distance. First, read the wavelength, focal length, and position scale.');
  yield front();
  yield* target('focus',read().focalMm);
  yield* target('wire',0);
  yield wait(.20);
  yield* photo('carriage-motion','The electric detector moves at real time; SET refers to the command, while L represents the actual distance between the lens and the detection surface.',opticsView());
  yield wait(1.8);yield wait(.6);
  yield front();
  yield* photo('calibrated-plane','The wavelength is 632.8 nm, the back focal length f = 500.00 mm, and the pixel width is 2.50 µm. Direct light may saturate the center. Exclude the narrow dips immediately beside it when numbering the diffraction minima.');
  let r=read(),minima=observedMinima(r),attempts=0;
  while(Math.min(minima.positive.length,minima.negative.length)<5){
   if(attempts++>5)throw Error('Too few resolved orders in the observed camera image');
   yield front();yield camera.hit('span','press');
   r=read();minima=observedMinima(r);
  }
  const pairs=[];
  for(const order of [2,3,4,5]){
   // Fit local pixel samples for placement, then read the moved real cursors.
   // The first broad-lobe minimum is order 1; exclude it from the final fit to
// reduce the finite-Gaussian illumination correction, without changing score.
   yield front();
   yield* target('cursorA',nearest(minima.negative[order-1],G.cursorResolution));
   yield* target('cursorB',nearest(minima.positive[order-1],G.cursorResolution));
   r=read();
   const pair={order,A:r.A.x,B:r.B.x,ADU_A:r.A.adu,ADU_B:r.B.adu,focalMm:r.focusMm,wavelengthNm:r.wavelengthNm};
   pairs.push(pair);summary.readings.push(pair);
   yield* photo('signed-order-'+order,'Order ±'+order+'-order dark fringe. A = '+r.A.x.toFixed(4)+' mm, B = '+r.B.x.toFixed(4)+' mm. Read both sides to cancel the center offset.');
   yield wait(.35);
  }
  const numerator=pairs.reduce((v,p)=>v+p.order*(p.B-p.A),0);
  const denominator=pairs.reduce((v,p)=>v+2*p.order*p.order,0);
  const slope=numerator/denominator;
  const D=Number((r.wavelengthNm*1e-6*r.focalMm/slope).toFixed(4));
  summary.readings.push({slopeMmPerOrder:slope,D});
  note('result','Fit y = y₀ + s m to several signed orders. The slope s = '+slope.toFixed(5)+' mm/order. At the Fourier back focal plane, D = λf/s, giving D = '+D.toFixed(4)+' mm.',true,6);
  yield {action:'answer',D};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
