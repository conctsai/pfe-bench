import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,armsView,specimenView,calibrationView,transferView,guardView,schematicView} from './render.js';
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const div=(a,b)=>{const q=b[0]**2+b[1]**2;return [(a[0]*b[0]+a[1]*b[1])/q,(a[1]*b[0]-a[0]*b[1])/q];};
// Arithmetic conversion of a VISIBLE level; never a hidden linear readout.
const energy=m=>m.underRange?0:10**(m.levelDB/10)/1e6;
const level=m=>(m.underRange?'< '+m.lowLimitDB.toFixed(1):m.levelDB.toFixed(1))+' dBµV';
export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setting=id=>id==='r3'?'r3Ohm':'c4NF';
 const bounded=(id,v)=>nearest(Math.max(G[id].min,Math.min(G[id].max,v)),G[id].quantum);
 const set=(id,v)=>turnTo(id,bounded(id,v),()=>readDisplay()[setting(id)],G[id].pitch);
 let m,background=0;
 const amplitude=m=>Math.sqrt(Math.max(0,energy(m)-background));
 function reading(label) {
  const r=readDisplay();
  if(!r.power||r.overload||(!r.underRange&&r.levelDB===null)||r.inputMode!=='signal')throw Error('Real SIGNAL level indication');
  summary.readings.push({label,...r});return r;
 }
 function* photo(name,caption,pose) {yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* fine(prefix) {
  if(m.range==='coarse'&&amplitude(m)<3) {
   yield camera.hit('range','press');yield wait(5);m=reading(prefix+'Fine range');
   yield* photo(prefix+'Fine range',`${prefix}. The RMS level on the fine range is ${level(m)}.`,meterView(state));yield front();
  }
 }
 function* minimum(id,i,prefix) {
  const key=setting(id),spec=G[id],h=id==='r3'?(m.range==='fine'?5:200):(m.range==='fine'?1:4);
  const center=bounded(id,Math.max(spec.min+h,Math.min(spec.max-h,m[key])));
  if(Math.abs(center-m[key])>1e-6){yield* set(id,center);yield wait(5);m=reading(prefix+id+'center');}
  const middle=m;
  yield* set(id,center-h);yield wait(5);const left=reading(prefix+id+'Low side '+i);
  yield* set(id,center+h);yield wait(5);const right=reading(prefix+id+'High side '+i);
  const l=amplitude(left)**2,b=amplitude(middle)**2,r=amplitude(right)**2,curvature=l-2*b+r;
  // Wider coarse trials resolve curvature despite native log-level rounding.
  // If it is unresolved, keep the best observed physical setting and re-probe.
  const best=[left,middle,right].sort((a,b)=>amplitude(a)-amplitude(b))[0];
  const vertex=curvature>0?center+h*(l-r)/(2*curvature):best[key];
  yield* set(id,vertex);yield wait(5);m=reading(prefix+id+'Minimum '+i);
 }
 function* balance(prefix,bound) {
  for(let i=0;i<12;i++) {
   yield* fine(prefix);if(m.range==='fine'&&amplitude(m)<=bound)return;
   yield* minimum('r3',i,prefix);yield* fine(prefix);yield* minimum('c4',i,prefix);
  }
  throw Error(prefix+'The bridge difference amplitude is not sufficiently small to be resolved yet.');
 }
 function* coarse() {if(readDisplay().range!=='coarse')yield camera.hit('range','press');}
 function* actions() {
  note('Overview','Step 0: Bridge with manual guard potential and bipolar DUT/CHECK adapter, single-channel RMS level receiver.',false);
  yield* photo('Sample and Shielding','The P and X terminals of the DUT are connected to the G shield, and the independent Cs/Ck is connected to the S common bus.',specimenView(state));
  yield* photo('Calibration Certificate','Frequency, bridge arm standard, CHECK\'s Ck/loss and dBµV unit reference.',calibrationView(state));
  yield* photo('bridge wiring diagram','In the DUT equivalent wiring, Yg is connected to the guard G; CHECK: The two poles are disconnected, and Yg is isolated.',schematicView(state));
  yield* photo('Adapter','DUT/CHECK Bipolar Adapter maintains the original DUT unchanged.',transferView(state));
  yield* photo('Guard Switch','G entity switch: 0 represents the common terminal of the circuit, S represents the source node; not the ground input of the zero-checker GND.',guardView(state));
  yield front();if(!readDisplay().power)yield camera.hit('power','press');
  if(readDisplay().inputMode!=='gnd')yield camera.hit('input','press');
  yield wait(5);background=energy(readDisplay());
  summary.readings.push({label:'grounded detector',...readDisplay()});
  yield* photo('background','Reading the original level under the grounded input',meterView(state));yield front();
  yield camera.hit('input','press');yield* coarse();
  if(readDisplay().specimenMode!=='check')yield camera.hit('transfer','press');
  yield wait(5);m=reading('CHECK coarse range');
  yield* photo('CHECK coarse range',`CHECK / SIGNAL: ${level(m)}.`,meterView(state));yield front();
  yield* balance('CHECK',.030);const cal=m;
  yield* photo('CHECK Bridge Arm',`CHECK: R3 ${cal.r3Ohm.toFixed(1)} Ω, C4 ${cal.c4NF.toFixed(3)} nF; ${level(cal)}.`,armsView(state));
  const w=2*Math.PI*cal.frequencyHz,aK=w*cal.fixedOhm*cal.c4NF*1e-9,Dk=cal.checkTanDelta;
  const bK=(aK-Dk)/(1+aK*Dk),RK=cal.standardNF*cal.fixedOhm/cal.checkNF*(1+Dk**2)/(1+aK*Dk);
  const trim=RK-cal.r3Ohm,shunt=bK/(w*RK);
  yield front();yield* coarse();yield camera.hit('transfer','press');
  if(readDisplay().guardMode!=='return')yield camera.hit('guard','press');
  yield wait(5);m=reading('DUT G0');yield* balance('G0',.055);const ret=m;
  yield* photo('G0 Bridge Arm',`DUT / G:0: R3 ${ret.r3Ohm.toFixed(1)} Ω, C4 ${ret.c4NF.toFixed(3)} nF; ${level(ret)}.`,armsView(state));
  yield front();yield* coarse();yield camera.hit('guard','press');yield wait(5);m=reading('DUT GS');
  yield* photo('Switch the guard connection',`The same DUT has been switched to G:S; the current state is ${level(m)}.`,meterView(state));yield front();
  yield* balance('GS',.055);
  yield* photo('GS Zero Check',`DUT / G:S reads ${level(m)} on the raw level scale. Convert it before interpreting it as a linear voltage in mV.`,meterView(state));
  yield front();const c=m.c4NF;
  yield* set('c4',c+.2<=G.c4.max?c+.2:c-.2);yield wait(5);m=reading('GS Offset');
  yield* photo('Offset check',`After C4 offset of 0.200 nF: ${level(m)}.`,meterView(state));
  yield front();yield* set('c4',c);yield wait(5);m=reading('GS Recovery');
  if(amplitude(m)>.055||m.specimenMode!=='dut'||m.guardMode!=='source')throw Error('Failure to restore the same DUT/GS to zero position');
  yield* photo('GS Bridge Arm',`DUT / G:S: R3 ${m.r3Ohm.toFixed(1)} Ω, C4 ${m.c4NF.toFixed(3)} nF; ${level(m)}.`,armsView(state));
  // Infer admittances from only CHECK/RETURN/SOURCE native null settings.
  // No bridge solver, intrinsic DUT, true fixture values or phase is read.
  const ys=[0,w*cal.standardNF*1e-9];
  const terms=r=>{const y3=[1/(r.r3Ohm+trim),w*shunt],y4=[1/r.fixedOhm,w*r.c4NF*1e-9];return {M:div(mul(ys,y3),y4),k:div(ys,y4)};};
  const t0=terms(ret),ts=terms(m),yg=div(sub(ts.M,t0.M),add([1,0],t0.k));
  const zx=div([1,0],sub(ts.M,yg));
  const capacitance=Number((-1e9/(w*zx[1])).toFixed(3)),tanDelta=Number((zx[0]/-zx[1]).toFixed(6));
  note('Result','Use the CHECK calibration and both guard settings for the same DUT to determine and submit its intrinsic series capacitance and loss.',true,5.5);
  yield {action:'answer',capacitance,tanDelta};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
