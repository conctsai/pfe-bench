import {referenceTools} from '../shared/bench-metrology.js';
import {C,currentScopeView,currentScreenView,currentSourceView,currentSpecimenView} from './current-geometry.js';

// Only cursor digits, front-panel settings, and engraved calibrations are read.
// In particular: no seed, material, full trace, target, or dynamical state access.
export function createCurrentPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,value,key,pitch)=>turnTo(id,value,()=>readDisplay()[key],pitch);
 function* photo(name,caption,pose=currentScopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* choice(id,key,value,limit=8) {
  for(let i=0;readDisplay()[key]!==value;i++){
   if(i>=limit)throw Error('Cannot set public control '+id);
   yield camera.hit(id,'press');
  }
 }
 function* point(index) {
  yield* set('cursor',index,'cursor',C.cursor.pitch);
  const r=readDisplay();
  if(!r.ready||r.overload||r.acquisition.kind!=='cycle'||r.acquisition.ground||!Number.isFinite(r.X))throw Error('A digitized bipolar cycle is required');
  return {index:r.cursor,X:r.X,U:r.U,Q:r.Q,tMS:r.timeMS};
 }
 function* intercept(axis,a,b) {
  while(b.index-a.index>1&&a[axis]!==0&&b[axis]!==0){
   const mid=yield* point(Math.floor((a.index+b.index)/2));
   if(a[axis]*mid[axis]<=0)b=mid;else a=mid;
  }
  const other=axis==='X'?'Q':'X';
  const value=a[axis]===0?a[other]:b[axis]===0?b[other]:a[other]+(b[other]-a[other])*(-a[axis])/(b[axis]-a[axis]);
  return {axis,value,a,b,near:Math.abs(a[axis])<Math.abs(b[axis])?a:b};
 }
 function* center(tag,shots) {
  yield* choice('page','page','charge');yield* choice('yScale','qScale',5);
  yield* set('qZero',0,'qZeroUC',C.qZero.pitch);
  const drift=readDisplay().driftUC;
  if(!readDisplay().closed)yield camera.hit('close','press');
  const plus=yield* point(C.intervals/4),minus=yield* point(3*C.intervals/4);
  if(Math.abs(plus.X+minus.X)>.003)throw Error('Bipolar voltage extrema are not zero calibrated');
  const qZeroUC=Number((-(plus.Q+minus.Q)/2).toFixed(3));
  yield* set('qZero',qZeroUC,'qZeroUC',C.qZero.pitch);
  const centeredPlus=yield* point(C.intervals/4),centeredMinus=yield* point(3*C.intervals/4);
  if(Math.abs(centeredPlus.Q+centeredMinus.Q)>.003)throw Error('Independent charge-origin closure failed');
  yield* choice('yScale','qScale',2);
  summary.readings.push({stage:tag+' charge origin',driftUC:drift,biasUA:readDisplay().biasUA,plus,minus,qZeroUC,centeredPlus,centeredMinus});
  if(shots){
   yield* photo('origin'+tag,`Use the cycle-averaged current to remove integration drift. Set Q0 = ${qZeroUC.toFixed(3)} µC from the half-sum of the positive and negative saturation peak charges, giving peaks of equal magnitude and opposite sign.`);
   yield front();
  }
 }
 function* measure(tag,shots=false) {
  const r=readDisplay();if(r.page!=='charge'||r.clipped)throw Error('Use an in-range integrated charge display');
  const coarse=[];for(let i=0;i<=C.intervals;i+=64)coarse.push(yield* point(i));
  const values={X:[],Q:[]};
  for(const axis of ['X','Q']){
   const other=axis==='X'?'Q':'X',brackets=new Map();
   for(let j=1;j<coarse.length;j++){
    const a=coarse[j-1],b=coarse[j];
    if(a[axis]*b[axis]<=0&&(a[axis]!==0||b[axis]!==0))brackets.set(Math.sign(a[other]+b[other]),[a,b]);
   }
   if(brackets.size!==2)throw Error('Both branches must cross each calibrated axis');
   for(const [sign,[a,b]] of brackets){
    const cross=yield* intercept(axis,a,b);values[axis].push(cross.value);
    summary.readings.push({stage:tag,...cross});
    if(shots){
     yield* point(cross.near.index);
     const name=(axis==='X'?'pr':'ec')+(sign>0?'Positive':'Negative');
     yield* photo(name,axis==='X'?`Interpolate near zero field. At X = 0, Q ≈ ${cross.value.toFixed(3)} µC. Use half the difference between the two loop branches and the electrode area to obtain the polarization.`:
      `After correcting the charge, interpolate near Q = 0 to obtain X ≈ ${cross.value.toFixed(3)} V. Convert to field strength using the differential divider ratio and specimen thickness.`,currentScreenView());
     yield front();
    }
   }
  }
  const k=readDisplay().engraving,half=xs=>(Math.max(...xs)-Math.min(...xs))/2;
  return {Pr:100*half(values.X)/k.areaMM2,Ec:k.divider*half(values.Q)/(100*k.thicknessMM)};
 }
 function* currentPhoto(tag) {
  yield* choice('page','page','current');
  if(readDisplay().clipped)yield* choice('yScale','iScale',2);
  const readings=[];
  for(const j of [0,32,64,96,128,256])readings.push(yield* point(j));
  const peak=readings.reduce((a,b)=>Math.abs(a.U)>Math.abs(b.U)?a:b);
  yield* point(peak.index);summary.readings.push({stage:tag+' sampled current',readings});
  yield* photo('raw'+tag,'The transimpedance voltage U = Rt I shows the switching-current peaks. The blue trace includes dielectric and leakage currents.',currentScreenView());
  yield front();
 }
 function* actions() {
  note('overview','Measure current and leakage, correct the integration drift and charge offset independently, then read the intercepts of the two hysteresis branches.',false);
  yield* photo('specimen','Read electrode area A and thickness t on the sample carrier. The return lead connects to a virtual-ground transimpedance amplifier with Rt = 2.000 kΩ. This setup uses no series reference capacitor.',currentSpecimenView());
  summary.readings.push({stage:'engraving',...readDisplay().engraving});yield front();
  if(readDisplay().hold)yield camera.hit('hold','press');
  yield* choice('page','page','current');
  if(!readDisplay().ground)yield camera.hit('ground','press');yield wait(.04);
  if(!readDisplay().ready)throw Error('Acquire a grounded zero first');
  for(const [id,key] of [['trimX','X'],['trimI','U']]){
   for(let i=0;Math.abs(readDisplay()[key])>.0005;i++){
    if(i>3)throw Error('Input zero failed to converge');yield camera.hit(id,'turn',-readDisplay()[key]/C[id].pitch);
   }
  }
  yield* photo('zero','Ground the inputs and set X ZERO and I ZERO to 0.000 V. The ferroelectric domains retain their state through grounding and HOLD.');
  yield front();yield camera.hit('ground','press');
  if(!readDisplay().power)yield camera.hit('power','press');
  yield* choice('xScale','xScale',1);yield* choice('yScale','iScale',.5);
  yield* set('frequency',C.referenceHz,'frequencyHz',C.frequency.pitch);
  yield* set('amplitude',300,'amplitudeV',C.amplitude.pitch);
  yield* choice('mode','mode','dc+');yield wait(.08);const plus=readDisplay();
  if(!plus.ready||plus.overload||plus.acquisition.kind!=='dc')throw Error('Need a settled positive DC reference');
  summary.readings.push({stage:'DC+',X:plus.X,U:plus.U});
  yield* photo('leakPositive',`Apply positive DC and wait for the switching current to decay. At X = ${plus.X.toFixed(3)} V and U = ${plus.U.toFixed(3)} V, the steady current is predominantly leakage.`,currentScreenView());
  yield front();yield* choice('mode','mode','dc-');yield wait(.08);const minus=readDisplay();
  if(!minus.ready||minus.overload||minus.acquisition.kind!=='dc')throw Error('Need a settled negative DC reference');
  const k=minus.engraving;
  const conductanceNS=Number((1e9*(plus.U-minus.U)/(k.transimpedanceOhm*k.divider*(plus.X-minus.X))).toFixed(1));
  summary.readings.push({stage:'DC-',X:minus.X,U:minus.U,conductanceNS});
  yield* photo('leakNegative',`At negative DC, read X = ${minus.X.toFixed(3)} V and U = ${minus.U.toFixed(3)} V after the switching transient. The two-point slope gives a leakage conductance G ≈ ${conductanceNS.toFixed(1)} nS.`,currentScreenView());
  yield front();yield* set('leakage',conductanceNS,'conductanceNS',C.leakage.pitch);
  yield* choice('mode','mode','sine');yield* set('amplitude',45,'amplitudeV',C.amplitude.pitch);yield wait(.8);
  yield* photo('minor','Restore bipolar sinusoidal drive and observe the history-dependent minor loop at low amplitude. LEAK G subtracts GV during integration and leaves the measured current intact.');yield front();
  yield* set('amplitude',360,'amplitudeV',C.amplitude.pitch);yield wait(.8);yield camera.hit('hold','press');
  yield* currentPhoto('360');yield* center('360',true);const before=yield* measure('360 Vpk');
  yield* photo('saturation','Measure the major-loop intercepts at 5.0 Hz and 360 Vpk. Increase the amplitude and compare the intercepts to check for saturation.');yield front();
  yield camera.hit('hold','press');yield* set('amplitude',C.referenceAmplitudeV,'amplitudeV',C.amplitude.pitch);yield wait(.8);
  yield* photo('drive','Use a bipolar drive of 420 Vpk at 5.0 Hz for the final cycle. Use the measured differential voltage on the horizontal axis to determine the field.',currentSourceView());
  yield front();yield camera.hit('hold','press');yield* currentPhoto('420');yield* center('420',true);
  const final=yield* measure('420 Vpk',true);
  if(Math.abs(final.Pr-before.Pr)>.7||Math.abs(final.Ec-before.Ec)>.15)throw Error('Amplitude comparison does not establish a stable major loop');
  summary.readings.push({stage:'saturation comparison',before,final});
  yield* photo('major','The intercepts are stable as the amplitude increases. Subtract leakage and retain the linear dielectric displacement when finding the coercive field at measured Q = 0.');
  const Pr=Number(final.Pr.toFixed(2)),Ec=Number(final.Ec.toFixed(3));
  note('result',`Use the integrated charge, measured voltage, electrode area A, and thickness t to convert the intercepts to Pr ≈ ${Pr.toFixed(2)} µC/cm² and Ec ≈ ${Ec.toFixed(3)} kV/cm.`,true,5.5);
  yield {action:'answer',Pr,Ec};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
