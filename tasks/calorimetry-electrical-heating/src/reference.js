// Public-control witness, not an image-agent. Geometry is used ONLY for rays
// and collision-safe routes; calculation inputs are rounded native instruments.
import {referenceTools} from '../shared/bench-metrology.js';
import {estimateSpecificHeat} from './physics.js';
import {HOT,CUP,PLAQUE} from './geometry.js';
import {createBathStartPolicy} from './mixing-legacy-reference.js';
export function createCalorimetryPolicy(s,renderer,getView,readDisplay) {
 // A visible starting placement selects the handling plan, never a material or k.
 if(Math.hypot(s.specimen.pose.x-HOT.x,s.specimen.pose.y-HOT.y)<.1&&Math.abs(s.specimen.pose.z-HOT.rack-16)<.1)return createBathStartPolicy(s,renderer,getView,readDisplay);
 const {camera,summary,note,front,wait}=referenceTools(s,renderer,getView),rows=[];
 const analog=s.instrument.thermometer==='analog';
 const meter=()=>camera.lookAt([0,-158.1,42],0,analog?14:0,4.2);
 const thermometer=()=>analog?camera.lookAt([CUP.x+46,CUP.y+1.6,95],0,0,25):meter();
 note('mix-overview','Inspect the initial setup for the method of mixtures. Identify specimen X, thermostatic bath H, water calorimeter C, thermometers, and stopwatch.',false,4);
 function* photo(name,caption,point,vertical=45,zoom=4) {
  yield front();note(name,caption);yield camera.lookAt(point,0,vertical,zoom);
 }
 function* moveTo(to) {
  for(let n=0;n<12;n++) {
   const p=s.specimen.pose,d=to.map((v,i)=>v===null?0:v-p[['x','y','z'][i]]),L=Math.hypot(...d);
   if(L<.015)return;
   const f=Math.min(1,220/L);yield {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};
  }
  throw Error('Public transfer blocked; no pose correction is permitted');
 }
 function* sample() {
  let t;
  if(analog){yield front();yield meter();t=readDisplay().t;yield thermometer();}
  const r=readDisplay();rows.push({t:t??r.t,T:r.T});
 }
 function* actions() {
  yield front();const roomNative=readDisplay().ambient;
  yield* photo('mix-calibration','Calibration Chart: X net mass, water mass, known heat capacity of the calorimeter cup and water\'s specific heat capacity.',PLAQUE.face,68,5.6);
  const cert=readDisplay(),inputs={tailSpan:160,resolution:cert.resolution,mass:cert.mass,waterMass:cert.waterMass,cupCapacity:cert.cupCapacity,ambient:roomNative};
  summary.readings.push({kind:'calibration',...inputs});yield front();
  const p=s.specimen.pose;
  if(Math.hypot(p.x-HOT.x,p.y-HOT.y)>.1||p.z>HOT.rack+17||p.z<HOT.rack+15) {
   note('mix-lift-bench','Lifting X from the countertop, first crossing the container\'s edge; the operation itself does not advance the thermal time.');yield camera.hit('specimen','pick');
   yield* moveTo([null,null,150]);yield* moveTo([HOT.x,HOT.y,150]);yield {action:'release'};
  }
  yield camera.hit('speed','turn',(600-readDisplay().rpm)/100);
  if(!readDisplay().motorOn)yield camera.hit('motor','press');
  yield* photo('mix-bath-contact','X is actually submerged on a heat bath support; heat must be transferred through surface contact and conduction within the sample.',[HOT.x,HOT.y,62],58,4.6);
  for(let i=0;i<120;i++)yield wait(2);
  yield front();note('mix-hot-reading','Read the bath thermometer. It measures the temperature of the bath surrounding the metal.');
  yield analog?camera.lookAt([HOT.x+46,HOT.y+1.6,174],0,0,13.5):meter();
  if(analog)yield camera.lookAt([HOT.x+46,HOT.y+1.6,174],0,0,25);
  inputs.hot=readDisplay().hot;
  yield front();if(analog)yield meter();yield thermometer();inputs.initial=readDisplay().T;
  summary.readings.push({kind:'transfer initial',...inputs});
  yield front();note('mix-transfer','Lift the object over the support, move it above the calorimeter cup, and then release it onto the actual support surface.');yield camera.hit('specimen','pick');
  yield* moveTo([null,null,150]);yield* moveTo([null,-55,150]);yield* moveTo([CUP.x,-55,150]);yield* moveTo([CUP.x,CUP.y,150]);yield {action:'release'};
  yield* photo('mix-cup-contact','The X bottom is supported by a platform inside the cup, ensuring that the stirring rod at the bottom of the cup and the side-mounted low-temperature measuring end are avoided.',[CUP.x,CUP.y,59],61,5.5);
  yield front();yield camera.hit('resetClock','press');yield camera.hit('clock','press');yield meter();
  if(analog)yield thermometer();
  rows.push({t:0,T:inputs.initial});
  const stride=analog?3:1;
  for(let i=0;i<120;i+=stride) {
   for(let j=0;j<stride;j++)yield wait(2);
   yield* sample();
   if(i=== (analog?3:5))note('mix-local-rise','Read the calorimeter thermometer. Its low-mounted probe has a finite response time, so early readings are local and precede thermal equilibrium.',false,4);
  }
  const fit=estimateSpecificHeat(rows,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));
  summary.calculation={...fit,...inputs};
  note('mix-settled-reading','The actual final reading after stirring; the cup and the sample continue to dissipate heat at room temperature, and the peak value cannot be used to represent the energy balance.',false,4);
  yield front();yield meter();yield camera.hit('clock','press');
  note('mix-result','The temperature–time integral and late-time cooling correction give c_X ≈ '+fit.c.toFixed(2)+' J/(kg K).',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
