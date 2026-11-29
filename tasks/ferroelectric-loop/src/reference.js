import {referenceTools} from '../shared/bench-metrology.js';
import {G,scopeView,sourceView,specimenView,recorderPlateView} from './geometry.js';
import {reconstructPoint,identifyResponse,identifyIsolated} from './response-reduction.js';

// Reads ONLY quantized Xo/Yo cursor voltages, captured frequency and visible
// operating/geometry markings. CAL identification and physical bridge voltages
// are arithmetic on observed data, never hidden circuit or material values.
export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,value,key,pitch)=>turnTo(id,value,()=>readDisplay()[key],pitch);
 function* photo(name,caption,pose=scopeView(state)) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* scale(id,value) {
  for(let i=0;readDisplay()[id]!==value;i++){
   if(i>4)throw Error('Cannot set scope range');
   yield camera.hit(id,'press');
  }
 }
 let samples=new Map(),identifiedResponse=null;
 const wrap=i=>(i%512+512)%512;
 function* outputPoint(index,force=false) {
  index=wrap(index);
  if(!force&&samples.has(index))return samples.get(index);
  yield* set('cursor',index,'cursor',G.cursor.pitch);
  const r=readDisplay();
  if(!r.ready||r.ground||r.clipped||!Number.isFinite(r.X)||!Number.isFinite(r.Y))throw Error('An acquired, in-range output trace is required');
  const p={index:r.cursor,X:r.X,Y:r.Y};samples.set(index,p);return p;
 }
 function* point(index) {
  if(!identifiedResponse||readDisplay().acquisition.calibration)throw Error('Identify the conditioner and acquire a bridge trace');
  const neighborhood=[],spacing=5;
  for(const k of [-2,-1,0,1,2])neighborhood.push(yield* outputPoint(index+k*spacing));
  const r=readDisplay(),p=reconstructPoint(neighborhood,r.acquisition.frequencyHz,spacing,identifiedResponse);
  return {index,...p,spacing,neighborhood};
 }
 function* intercept(axis,a,b) {
  while(b.index-a.index>1 && a[axis]!==0 && b[axis]!==0){
   const mid=yield* point(Math.floor((a.index+b.index)/2));
   if(a[axis]*mid[axis]<=0)b=mid;else a=mid;
  }
  const other=axis==='X'?'Y':'X';
  const value=a[axis]===0?a[other]:b[axis]===0?b[other]:a[other]+(b[other]-a[other])*(-a[axis])/(b[axis]-a[axis]);
  const near=Math.abs(a[axis])<Math.abs(b[axis])?a:b;
  return {axis,value,a,b,near};
 }
 function* measure(tag,shots=false) {
  samples=new Map(); // New complete acquisition; no unobserved samples cached.
  const coarse=[];
  for(let i=0;i<=512;i+=64)coarse.push(yield* point(i));
  const values={X:[],Y:[]};
  for(const axis of ['X','Y']){
   const other=axis==='X'?'Y':'X',brackets=new Map();
   for(let j=1;j<coarse.length;j++){
    const a=coarse[j-1],b=coarse[j];
    if(a[axis]*b[axis]<=0 && (a[axis]!==0||b[axis]!==0))brackets.set(Math.sign(a[other]+b[other]),[a,b]);
   }
   if(brackets.size!==2)throw Error('Both branches must cross each calibrated axis');
   for(const [sign,[a,b]] of brackets){
    const cross=yield* intercept(axis,a,b);values[axis].push(cross.value);
    summary.readings.push({stage:tag,...cross});
    if(shots){
     const raw=yield* outputPoint(cross.near.index,true);
     const name=(axis==='X'?'pr':'ec')+(sign>0?'Positive':'Negative');
     yield* photo(name,`Cursor ${raw.index} reads Xo = ${raw.X.toFixed(3)} V and Yo = ${raw.Y.toFixed(3)} V. Correct nearby samples for the measured nonlinearity and dynamic response to find the ${axis==='X'?'zero field':'zero charge'} intercept. The screen shows the uncorrected signals.`);
     yield front();
    }
   }
  }
  const k=readDisplay().engraving;
  const halfSpan=xs=>(Math.max(...xs)-Math.min(...xs))/2;
  return {Pr:100*k.seriesUF/k.areaMM2*halfSpan(values.X),Ec:k.divider/(100*k.thicknessMM)*halfSpan(values.Y)};
 }
 function* actions() {
  note('overview','A connected high-voltage source, Sawyer-Tower reference capacitance bridge, and X-Y recorder are used; the screen records the actual driving history of the test specimen.',false);
  yield* photo('initial','The recorder displays the measured voltage loop. The bottom row gives the drive conditions and acquisition ranges for the stored trace.');
  yield front();
  yield* photo('recorder','The bipolar LOG signal conditioner lists nominal RC values and tolerances, logarithmic slope K, the forward transfer relation, and the CAL input voltages. Measure the actual poles independently.',recorderPlateView());
  summary.readings.push({stage:'conditioner operating specifications',...readDisplay().conditioning});
  yield front();
  yield* photo('specimen','The test specimen has an electrode area of A and a thickness of t. The blue capacitor body is marked with Cs, and next to it is the differential attenuation module.',specimenView(state));
  summary.readings.push({stage:'engraving',...readDisplay().engraving});
  yield front();
  if(readDisplay().hold)yield camera.hit('hold','press');
  if(!readDisplay().ground)yield camera.hit('ground','press');
  yield wait(2.1/readDisplay().frequencyHz);
  if(!readDisplay().ready||!Number.isFinite(readDisplay().X)||!Number.isFinite(readDisplay().Y))throw Error('Acquire the grounded-input zero before trimming');
  for(const [id,axis,pitch] of [['trimX','X',G.trimX.pitch],['trimY','Y',G.trimY.pitch]]){
   for(let i=0;Math.abs(readDisplay()[axis])>.0005;i++){
    if(i>3)throw Error('Zero trim did not converge');
    yield camera.hit(id,'turn',-readDisplay()[axis]/pitch);
   }
  }
  yield* photo('zero','Ground the scope inputs downstream of the conditioner. Both channels read 0.000 V. Adjusting the electronic zero preserves the RC response and the ferroelectric domain state.');
  yield front();yield camera.hit('ground','press');
  if(!readDisplay().power)yield camera.hit('power','press');
  yield* set('frequency',G.referenceHz,'frequencyHz',G.frequency.pitch);
  // Safe for the printed knee range during the 4 V calibration input.
  yield* scale('xScale',1);yield* scale('yScale',1);
  if(!readDisplay().calibration)yield camera.hit('calibration','press');
  const isolated=[];
  for(const axis of ['x','y']){
   for(let j=0;readDisplay().calibrationAxis!==axis;j++){if(j>3)throw Error('Selector');yield camera.hit('calibrationAxis','press');}
   yield wait(.8);yield camera.hit('hold','press');
   yield* photo('cal-'+axis,'Apply a standard input to one channel and measure both outputs to determine cross-coupling.');
   samples=new Map();const points=[];
   for(const i of (axis==='x'?[224,4,8,12]:[224,10,20,30]))points.push(yield* outputPoint(i));
   isolated.push(points);yield front();yield camera.hit('hold','press');
  }
  const cr=readDisplay();identifiedResponse=identifyIsolated(...isolated,cr.acquisition.frequencyHz,cr.conditioning);
  summary.readings.push({stage:'isolated channel standards',observations:isolated,response:identifiedResponse});
  yield camera.hit('calibration','press');
  // One prescribed main-loop capture is sufficient; no comparison history.
  yield* set('amplitude',G.referenceAmplitudeV,'amplitudeV',G.amplitude.pitch);yield wait(.8);
  if(readDisplay().clipped){yield* scale('xScale',1);yield* scale('yScale',2);yield wait(.8);}
  yield* photo('drive','The source panel shows a specified 420 Vpk, 5 Hz, and the conditioner has returned to BRIDGE. The oscilloscope channel records the true LOG output voltage.',sourceView(state));
  yield front();yield camera.hit('hold','press');
  const final=yield* measure('420 Vpk',true);
  summary.readings.push({stage:'reconstructed physical main-loop intercepts',...final});
  yield* photo('major','HOLD retains the measured Xo–Yo loop at 420 Vpk and 5 Hz. Use the separate CAL measurements and samples near the crossings to recover the physical intercepts of the specified major loop.');
  const Pr=Number(final.Pr.toFixed(2)),Ec=Number(final.Ec.toFixed(3));
  note('result',`Use Cs, A, and t to convert the intercepts, then average the two branches. Pr ≈ ${Pr.toFixed(2)} µC/cm² and Ec ≈ ${Ec.toFixed(3)} kV/cm.`,true,5.5);
  yield {action:'answer',Pr,Ec};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
