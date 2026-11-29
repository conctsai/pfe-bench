import {referenceTools} from '../shared/bench-metrology.js';
import {G, meterView, measurementView, opticsView, cellsView, blendView} from './geometry.js';
import {calibratePhotometer, invertPhotometer, measuredSurface} from './physics.js';

export function createPolicy(state, renderer, view, readDisplay) {
 const {camera, note, front, wait} = referenceTools(state, renderer, view);
 let detectorCalibration = null;
 let valvePitch=null,compositionPitch=null;
 const stable = () => {
  const d = readDisplay();
  if (!Number.isFinite(d.angleDeg))
   throw Error('Reference requires powered screen digits');
  if (state.hardened) {
   if (!detectorCalibration || d.detectorMode !== 1 || d.pump)
    throw Error('Reference requires stopped flow and calibrated PHOTO readings');
   // Only the mV digits are observed. The field-image intensities are not
   // numerical observations and are never used by this policy.
   return {angleDeg: d.angleDeg, leftPct: invertPhotometer(d.leftMV, detectorCalibration[0]),
    rightPct: invertPhotometer(d.rightMV, detectorCalibration[1])};
  }
  return d;
 };
 function* driveTo(target) {
  for (let i = 0; i < 4; i++) {
   const error = target - readDisplay().angleDeg;
   if (Math.abs(error) < 0.005) break;
   const fine = Math.abs(error) <= 1.5, pitch = fine ? G.fineDegPerTurn : G.coarseDegPerTurn;
   yield camera.hit(fine ? 'fine' : 'coarse', 'turn', Math.max(-20, Math.min(20, error / pitch)));
  }
 }
 function* setAngle(target) {
  target = Math.round(target * 100) / 100;
  if (state.hardened) yield* driveTo(Math.max(G.angleMin, target - 0.35));
  yield* driveTo(target);
  yield wait(2);
 }
 function* photo(name, caption, pose) {
  yield front();
  note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function* instrument() {
  yield front();
  const pose = measurementView(state);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function* balance(cell) {
  yield* instrument();
  if(cell!==null)yield camera.hit(cell, 'press');
  let lo = G.angleMin, hi = G.angleMax;
  yield* setAngle(lo);
  if (stable().leftPct >= stable().rightPct) throw Error('Missing negative half-shade bracket');
  yield* setAngle(hi);
  if (stable().leftPct <= stable().rightPct) throw Error('Missing positive half-shade bracket');
  let best = null;
  for (let i = 0; i < 14; i++) {
   yield* setAngle((lo + hi) / 2);
   const d = stable(), difference = d.leftPct - d.rightPct;
   if (!best || Math.abs(difference) < Math.abs(best.leftPct - best.rightPct)) best = d;
   if (Math.abs(difference) <= 0.003 || hi - lo <= 0.01) break;
   if (difference > 0) hi = d.angleDeg; else lo = d.angleDeg;
  }
  yield* setAngle(best.angleDeg);
  const d = stable();
  if (Math.abs(d.leftPct - d.rightPct) > 0.006 || (!state.hardened && Math.max(d.leftPct, d.rightPct)>1))
   throw Error('No equal-brightness field was observed');
  const r = {cell, angleDeg: d.angleDeg};
  return r;
 }
 function* calibrateDetector() {
  const observations = [];
  for (const mode of [0, 3, 4, 2]) {
   yield camera.hit('detector', 'turn', mode - readDisplay().detectorMode);
   yield wait(20);
   const d = readDisplay();
   observations.push({mode, left: d.leftMV, right: d.rightMV});
   note('photometer-' + mode,
    `${d.detectorLabel}: L ${d.leftMV.toFixed(3)} mV; R ${d.rightMV.toFixed(3)} mV`,false);
  }
  detectorCalibration = ['left', 'right'].map(side => calibratePhotometer(
   observations[0][side], observations[1][side], observations[2][side]));
  detectorCalibration.forEach((c, i) => {
   const measured = observations[3][i ? 'right' : 'left'];
   if (Math.abs(invertPhotometer(measured, c) - 1) > 0.005)
    throw Error('Independent 1% photometer reference check failed');
  });
  yield camera.hit('detector', 'turn', 1 - readDisplay().detectorMode);
  yield wait(20);
 }
 function* refill(mode,opening=null,composition=null) {
  const previousMode = readDisplay().fillMode;
  const pumpRunning = readDisplay().pump;
  if(mode!==previousMode)yield camera.hit('fill', 'turn', mode - previousMode);
  if (!pumpRunning) yield camera.hit('pump', 'press');
  if(opening!==null) {
   opening=Math.round(opening*1000)/1000;
   composition=Math.round(composition*1000)/1000;
   yield {action:'look',zoom:.9/measurementView(state).zoom};
   const pose=blendView();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
   if(valvePitch===null) {
    const before=readDisplay().blendReading,previous=readDisplay().compositionReading;
    yield camera.hit('blend','turn',.5);yield camera.hit('composition','turn',.5);
    valvePitch=2*(readDisplay().blendReading-before);
    compositionPitch=2*(readDisplay().compositionReading-previous);
    if(Math.min(valvePitch,compositionPitch)<.01)throw Error('Unresolved valve screw travel');
   }
   yield camera.hit('blend','turn',(opening*100-readDisplay().blendReading)/valvePitch);
   yield camera.hit('composition','turn',(composition*100-readDisplay().compositionReading)/compositionPitch);
  }
  for(let i=0;i<(opening===null?1:2);i++)yield wait(120);
  let measured=null;
  if(opening!==null) {
   const d=readDisplay();
   const total=d.waterFlowMLS+d.stockFlowMLS+d.fructoseFlowMLS;
   measured={s:300*d.stockFlowMLS/total,f:300*d.fructoseFlowMLS/total,
    opening:d.blendReading/100,composition:d.compositionReading/100};
  }
  yield front();
  yield camera.hit('pump', 'press');
  const pose=measurementView(state);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  return measured;
 }
 function* fingerprint() {
  const values=[];
  for(const temperature of [10,50]) {
   yield camera.hit('temperature','turn',(temperature-readDisplay().jacketC)/2);
   yield wait(120);yield wait(120);
   const d=readDisplay();
   if(d.pump||d.temperaturesC.some(t=>Math.abs(t-temperature)>.02))
    throw Error('Reference requires observed uniform temperature and stopped flow');
   const s=stable();values.push(s.leftPct,s.rightPct);
  }
  return values;
 }
 function estimate(surface,observed,bounds,step=3) {
  let best={loss:Infinity,s:NaN,f:NaN};
  const loss=(s,f)=>surface(s,f).reduce((sum,v,k)=>sum+(v-observed[k])**2,0);
  for(let s=bounds[0];s<=bounds[1];s+=step)
   for(let f=bounds[2];f<=bounds[3];f+=step) {
    const l=loss(s,f);if(l<best.loss)best={loss:l,s,f};
   }
  for(let d=step;d>.002;d/=2) {
   for(let iter=0;iter<100;iter++) {
    let improved=false;
    for(const [ds,df] of [[-d,0],[d,0],[0,-d],[0,d],[-d,-d],[d,d],[-d,d],[d,-d]]) {
     const s=best.s+ds,f=best.f+df;
     if(s<bounds[0]||s>bounds[1]||f<bounds[2]||f>bounds[3])continue;
     const l=loss(s,f);
     if(l<best.loss){best={loss:l,s,f};improved=true;}
    }
    if(!improved)break;
   }
  }
  for(let iteration=0;iteration<30;iteration++) {
   const e=.00001,v=surface(best.s,best.f);
   const dx=surface(best.s+e,best.f).map((p,k)=>(p-v[k])/e);
   const dy=surface(best.s,best.f+e).map((p,k)=>(p-v[k])/e);
   const dot=(a,b)=>a.reduce((s,p,k)=>s+p*b[k],0);
   const residual=v.map((p,k)=>p-observed[k]);
   const xx=dot(dx,dx),xy=dot(dx,dy),yy=dot(dy,dy),det=xx*yy-xy*xy;
   if(Math.abs(det)<1e-20)break;
   const rx=dot(dx,residual),ry=dot(dy,residual);
   const ds=(xy*ry-yy*rx)/det,df=(xy*rx-xx*ry)/det;
   let improved=false;
   for(let scale=1;scale>.0001;scale/=2) {
    const s=best.s+scale*ds,f=best.f+scale*df;
    if(s<bounds[0]||s>bounds[1]||f<bounds[2]||f>bounds[3])continue;
    const l=loss(s,f);
    if(l<best.loss){best={s,f,loss:l};improved=true;break;}
   }
   if(!improved)break;
  }
  return best;
 }
 function settingsFor(points,target) {
  const surface=measuredSurface(points.map(p=>({...p,
   x:p.opening*150,y:p.composition*150,values:[p.s,p.f]})),2,'x','y');
  const best=estimate(surface,[target.s,target.f],[81,112.5,60,87],.75);
  return {opening:best.s/150,composition:best.f/150};
 }
 function* actions() {
  note('Instrument Overview',state.hardened?'Determine the combined sugar concentration from the standard solutions and temperature-dependent optical rotation.':'Measure sugar concentration by polarimetry. Find the dim equal-brightness setting for the blank, standard, and unknown.', false);
  if(!state.hardened)
   yield* photo('Tube rack and optical path', 'Move the three equal-length sample tubes onto the same optical axis using the tube rack.', cellsView(state));
  yield front();
  if (!readDisplay().power) yield camera.hit('power', 'press');
  yield wait(24);
  let concentration;
  if(state.hardened) {
   yield camera.hit('sample','press');
   yield* instrument();
   yield* calibrateDetector();
   const spectralMode=readDisplay().spectrumMode;
   yield front();
   yield camera.hit('spectrum','turn',1-spectralMode);
   const pose=measurementView(state);
   yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
   yield* setAngle(42);
   yield* refill(5);
   const observed=yield* fingerprint(),standards=[];
   for(const opening of [.54,.645,.75])for(const composition of [.40,.49,.58]) {
    const measured=yield* refill(6,opening,composition),values=yield* fingerprint();
    standards.push({...measured,values});
    note('Physical mixture',`Observed S ${measured.s.toFixed(3)} g/L and F ${measured.f.toFixed(3)} g/L; 10/50 C raw readings.`,true);
   }
   const initialEstimate=estimate(measuredSurface(standards,2),observed,[0,200,0,200]);
   const settings=settingsFor(standards,initialEstimate),local=[];
   note('Initial measured estimate',JSON.stringify({initialEstimate,settings}),false);
   for(const dm of [-.02,.02])for(const df of [-.03,.03]) {
    const measured=yield* refill(6,settings.opening+dm,settings.composition+df);
    local.push({...measured,values:yield* fingerprint()});
   }
   const grid=local.map(p=>({...p,x:p.opening*150,y:p.composition*150,
    values:[...p.values,p.s,p.f]}));
   const surface=measuredSurface(grid,1,'x','y');
   const bounds=[Math.min(...grid.map(p=>p.x)),Math.max(...grid.map(p=>p.x)),
    Math.min(...grid.map(p=>p.y)),Math.max(...grid.map(p=>p.y))];
   const fitted=estimate((x,y)=>surface(x,y).slice(0,4),observed,bounds,.025);
   note('Local measured estimate',JSON.stringify({fitted,bounds}),false);
   const matched=surface(fitted.s,fitted.f);
   concentration=matched[4]+matched[5];
   // Both target-temperature readings were already acquired before the standard grid.
   note('Measured concentration',`Thermal comparison of measured two-stock mixtures: ${concentration.toFixed(3)} g/L.`,true,5.5);
  } else {
   const blank=yield* balance('blank');
   yield* photo('Blank at equal brightness',`Equal-brightness angle for the blank = ${blank.angleDeg.toFixed(2)}°`,meterView(state));
   yield* photo('Half-shade view','Half-shade field at dim equal brightness',opticsView(state));
   const standard=yield* balance('standard');
   yield* photo('standard solution',`Equal-brightness angle for the standard = ${standard.angleDeg.toFixed(2)}°`,meterView(state));
   const sample=yield* balance('sample');
   yield* photo('solution to be tested',`Equal-brightness angle for the unknown = ${sample.angleDeg.toFixed(2)}°`,meterView(state));
   concentration=readDisplay().standardGL*(sample.angleDeg-blank.angleDeg)/(standard.angleDeg-blank.angleDeg);
   note('calculated result',`Differencing the blank and standard measurements gives ${concentration.toFixed(1)} g/L.`,true,5.5);
  }
  yield {action: 'answer', concentration};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
