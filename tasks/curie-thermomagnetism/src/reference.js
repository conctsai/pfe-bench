import {referenceTools} from '../shared/bench-metrology.js';
import {G,FRONT} from './geometry.js';
import {bridgeView,standardsView,shuntView,specimenView,axialView,thermalControlsView,furnaceView} from './render.js';

// Author replay only: native displays, ruler readings and component markings.
export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 delete summary.readings;
 let probeGains=null,demag=null;
 // Reference camera planning emits only public fine-grained actions.
 function* hit(id, action, turns) {
  let value;
  try { value=camera.hit(id,action,turns); }
  catch { yield front(); value=camera.hit(id,action,turns); }
  yield value;
 }
 function* focus(fn) {
  const v=fn(state); let action;
  try {action=camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);}
  catch {yield front();action=camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);}
  const current=view();
  if(action.horizontal || action.vertical || Math.abs(action.zoom-1)>1e-8
    || Math.hypot(...v.target.map((x,i)=>x-(current.target?.[i]??NaN)))>1e-6)
   yield action;
 }
 function* tune(id,position,current,pitch) {
  for(let i=0;Math.abs(position-current())>1e-6;i++){
   if(i===6)throw Error('Reference control could not reach requested position: '+id);
   yield* hit(id,'turn',Math.max(-20,Math.min(20,(position-current())/pitch)));
  }
 }
 const inversePt=R=>{
  const c=1-R/100,A=.0039083,B=-.0000005775;
  return 273.15-2*c/(A+Math.sqrt(A*A-4*B*c));
 };
 const subtract=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 const divide=(a,b)=>{
  const d=b[0]**2+b[1]**2;
  return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];
 };
 note('overview','Inspect the measuring instruments.',false);

 function* resistance(sensor) {
  for(let i=0;read().sensor!==sensor;i++){
   if(i===4)throw Error('Probe selector failed');
   yield* hit('sensor','press');
  }
  yield wait(1);const plus=read();
  yield* hit('polarity','press');
  yield wait(1);const minus=read();
  return 100*(plus.sensorMV-minus.sensorMV)/(plus.shuntMV-minus.shuntMV);
 }
 function* probeTemperatures() {
  yield* focus(thermalControlsView);
  const rt=yield* resistance('top'),rb=yield* resistance('bottom');
  const rc=yield* resistance('cold'),lead=yield* resistance('short');
  const cold=inversePt(rc-lead);
  return {top:inversePt(rt-lead),bottom:inversePt(rb-lead),cold};
 }
 function* thermalWait() {yield wait(120);yield wait(120);yield wait(120);}
 function* temperatures() {
  let t;
  if(probeGains===null){
   yield* focus(thermalControlsView);
   yield* tune('contact',4,()=>read().contactMM,2);
   yield* thermalWait();const small=yield* probeTemperatures(),ls=read().contactMM;
   yield* hit('contact','turn',3);
   yield* thermalWait();t=yield* probeTemperatures();const ll=read().contactMM;
   probeGains=['top','bottom'].map(key=>{
    const a=small[key]-small.cold,b=t[key]-t.cold;
    const lambda=ls*ll*(b-a)/(ll*a-ls*b);
    if(!(lambda>0&&lambda<3))throw Error('Contact-conductance measurements are unresolved');
    return ll/(ll+lambda);
   });
   note('contact','Determine the thermal conduction branch using two measured contact lengths and the original voltages at both ends.');
  }else t=yield* probeTemperatures();
  const top=t.cold+(t.top-t.cold)/probeGains[0];
  const bottom=t.cold+(t.bottom-t.cold)/probeGains[1];
  return {top,bottom,cold:t.cold,mean:(top+bottom)/2,difference:top-bottom};
 }
 function* trim(value) {
  yield* tune('trim',Math.round(value*10)/10,()=>read().trimW,G.controls.trim.pitch);
  yield* thermalWait();
 }
 function* magneticChannel(which) {
  for(let i=0;read().channel!==which;i++){
   if(i===4)throw Error('Magnetic selector failed');
   yield* hit('channel','press');
  }
  yield* focus(bridgeView);yield wait(14);
  const r=read();
  if(r.overload)throw Error('Lock-in overload');
  return [r.xMV,r.yMV];
 }
 function* response(cold) {
  const blank=yield* magneticChannel('reference');
  const c=yield* magneticChannel('calibration');
  const d=yield* magneticChannel('quadrature');
  const sample=yield* magneticChannel('sample');
  const u=subtract(c,blank),v=subtract(d,blank),a=subtract(sample,blank);
  const determinant=u[0]*v[1]-u[1]*v[0];
  if(Math.abs(determinant)<.002)throw Error('Induction standards are not resolved');
  const cWeight=(a[0]*v[1]-a[1]*v[0])/determinant;
  const dWeight=(u[0]*a[1]-u[1]*a[0])/determinant;
  // Marked component values of the connected physical standards.
  const standard=(R,L,nA)=>{
   const omega=2*Math.PI*200;
   const coupling=4e-7*Math.PI*nA*nA/(1.072330e-6);
   return divide([0,-omega*coupling],[R*(1+.0039*(cold-295)),omega*L]);
  };
  const cs=standard(12,.030,.154510),ds=standard(68,.006,.199471);
  const normalized=cs.map((x,i)=>cWeight*x+dWeight*ds[i]);
  return {chi:normalized,inverse:divide([1,0],normalized)[0]-demag};
 }
 function* nullField() {
  for(let i=0;i<4;i++){
   yield* focus(bridgeView);const hall=read().hallAm;
   if(Math.abs(hall)<=.015)return;
   yield* hit('bias','turn',Math.max(-20,Math.min(20,-hall/10)));
  }
  throw Error('DC field could not be nulled');
 }
 function* run() {
  yield* focus(furnaceView);
  note('standards','Read the nominal values marked on the reference components.');
  yield* focus(standardsView);
  yield* focus(shuntView);
  note('axial','Read the true axial main scale and vernier scale, and after eliminating the lead screw backlash, place the specimen at the center of the coil.');
  yield* focus(axialView);
  for(let i=0;i<5;i++){
   const axial=read().axialMM;
   // Separated scale planes permit coarse travel reads; fine alignment is read near zero.
   const z=Math.abs(axial)>1?Math.round(axial):axial;if(Math.abs(z)<.051)break;
   yield* hit('axial','turn',-z/2);yield* focus(axialView);
   if(i===4)throw Error('Axial centering failed');
  }
  yield* hit('winding','turn',5.6);
  yield* focus(specimenView);
  // Native 1280 x 720 ruler readings, with approximately .2 mm manual resolution.
  const length=27.4,diameter=6.8;
  const eccentricity=Math.sqrt(1-(diameter/length)**2);
  demag=(1-eccentricity**2)/(2*eccentricity**3)
   *(Math.log((1+eccentricity)/(1-eccentricity))-2*eccentricity);
  note('shape','Reading the contour of unmarked specimens and the actual millimeter scale.');
  yield* hit('winding','turn',-5.6);
  if(!read().heater)yield* hit('heater','press');
  if(read().range!=='fine')yield* hit('range','press');
  yield* focus(bridgeView);
  yield* tune('excitation',12,()=>read().acAm,G.controls.excitation.pitch);
  const points=[];let gradientPerW=null;
  for(const [i,setting] of [750,710,670].entries()){
   yield* focus(thermalControlsView);
   yield* tune('temperature',setting,()=>read().setpointK,20);
   yield* thermalWait();
   let t=yield* temperatures();
   if(gradientPerW===null){
    const before=read().trimW,old=t.difference;
    yield* trim(before-5);t=yield* temperatures();
    gradientPerW=(t.difference-old)/(read().trimW-before);
    if(!(gradientPerW>.3&&gradientPerW<3))throw Error('Thermal trim response is not resolved');
   }
   for(let n=0;n<3;n++){
    yield* trim(read().trimW-t.difference/gradientPerW);
    t=yield* temperatures();
    if(Math.abs(t.difference)<.2)break;
   }
   if(Math.abs(t.difference)>.3)throw Error('Specimen end temperatures remain unequal');
   note('temperature'+(i+1),`In temperature zone ${i+1}, recover both probe resistances from the forward and reverse voltages, measured shunt voltage, and shorted-lead reading. Correct for cold-end heat conduction and check temperature uniformity.`);
   yield* nullField();
   const measurement=yield* response(t.cold);
   note('sample'+(i+1),`Set ${i+1}. Record X and Y for B/C/D/A. Use the two independent closed windings to determine the nonorthogonal receiver matrix and recover the specimen’s complex response.`);
   points.push({T:t.mean,y:measurement.inverse});
   if(i===0){
    yield* focus(bridgeView);
    yield* tune('excitation',6,()=>read().acAm,2);
    yield wait(120);const low=yield* response(t.cold);
    if(Math.abs(low.inverse/measurement.inverse-1)>.025)throw Error('Weak-field check failed');
    note('fieldCheck','Change the AC current and repeat the four channel measurements to test the weak-field relation.');
    yield* focus(bridgeView);
    yield* tune('excitation',12,()=>read().acAm,2);
   }
  }
  const mx=points.reduce((a,p)=>a+p.T,0)/points.length;
  const my=points.reduce((a,p)=>a+p.y,0)/points.length;
  const slope=points.reduce((a,p)=>a+(p.T-mx)*(p.y-my),0)/points.reduce((a,p)=>a+(p.T-mx)**2,0);
  const temperature=mx-my/slope;
  const residual=Math.max(...points.map(p=>Math.abs(p.y-(my+slope*(p.T-mx)))));
  if(!(slope>0)||residual>.02*(points[0].y-points[2].y))throw Error('Upper branch is not linear');
  yield* focus(bridgeView);
  note('answer',`Use the measured temperatures and complex voltages to extrapolate the temperature-axis intercept. Submit ${temperature.toFixed(1)} K.`);
  yield {action:'answer',temperature:Number(temperature.toFixed(1))};
 }
 const iterator=run();
 return {next(){if(state.phase!=='active')return null;const next=iterator.next();return next.done?null:next.value;}};
}
