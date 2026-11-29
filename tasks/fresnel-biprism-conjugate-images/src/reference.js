import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {distanceView,meterView,prismView} from './render.js';

// Interpolation is only for the scanner's explicitly displayed Y/I samples.
function peaks(points) {
 const found=[];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1];
  if(b.intensity<.24||b.intensity<a.intensity||b.intensity<=c.intensity)continue;
  const denom=a.intensity-2*b.intensity+c.intensity;
  const shift=denom<0 ? .5*(a.intensity-c.intensity)/denom : 0;
  found.push(b.y+shift*(c.y-b.y));
 }
 return found;
}

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front}=referenceTools(state,renderer,view);
 const scanTo=y=>turnTo('scan',y,()=>state.scanY,G.scanPitch);
 const read=()=>{
  const m=readDisplay();
  if(!m.power||m.status!=='OK')
   throw Error('Reference requires a powered, in-range indication: '+m.status);
  return m;
 };
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','Measure the wavelength of monochromatic light from the interference fringes of a Fresnel biprism.',false);
  yield* turnTo('prism',190,()=>state.prismX,G.prismPitch);
  yield* turnTo('screen',720,()=>state.screenX,G.screenPitch);
  yield* photo('prism','Reading the Refractive Index of a Double Prism and a Small Angle on One Side',prismView(state));
  const prism=readDisplay();
  yield front();
  yield* photo('rail','Reading the distance from the slit to the double prism and detection surface from the optical bench or position meter.',distanceView(state));
  const rail=readDisplay();
  yield front();
  if(!state.power)yield camera.hit('power','press');
  let first,last,intervals;
  if(state.variant==='scanner'){
   const points=[];
   yield* scanTo(-1.25);
   yield* photo('field','Using a detector to measure the light intensity at each point along the transverse direction.',meterView(state));
   for(let k=-25;k<=25;k++){
    yield* scanTo(k*.05);
    const m=read();
    points.push({y:m.scanY,intensity:m.photodiode});
   }
   const locations=peaks(points);
   if(locations.length<4)throw Error('Insufficient visible fringes');
   first=locations[0]; last=locations.at(-1); intervals=locations.length-1;
   summary.readings.push({points});
  }else{
   yield* photo('field','Read the positions (0.01 mm) and number of intervals N of the L and R bright streaks in the calibrated field of view.',meterView(state));
   const m=read();
   ({first,last,intervals}=m);
   summary.readings.push(m);
   yield front();
  }
  const spacing=(last-first)/intervals;
  const angle=G.apexDeg*Math.PI/180;
  const d=2*prism.prismX*Math.tan(Math.asin(G.glassIndex*Math.sin(angle))-angle);
  const lambda=1e6*d*spacing/rail.screenX;
  summary.readings.push({first,last,intervals,spacing});
  yield* photo('spacing','Across '+intervals+' fringe spacings, the mean spacing is '+spacing.toFixed(3)+' mm',meterView(state));
  note('result','The monochromatic wavelength is approximately '+lambda.toFixed(1)+' nm',true,5.5);
  yield {action:'answer',lambda};
 }
 const it=actions();
 return {next:()=>it.next().value??null};
}
