export {SCOPE,SOURCE_A,SOURCE_B} from '../oscilloscope/geometry.js';
import {KNOBS as BASE} from '../oscilloscope/geometry.js';
import {THREE} from '../shared/stage.js';
export const KNOBS={...BASE,frequency:{...BASE.frequency,min:40,max:2500},frequencyFine:{...BASE.frequencyFine,min:40,max:2500},resistance:{p:[-95,25],r:6,label:'R ADD',min:0,max:1800,rate:100}};
delete KNOBS.phase;
export const ANALOG_KNOBS={...KNOBS,balance:{p:[-18,185],r:5,label:'CH2 BAL',min:0,max:1,rate:.25},compensation:{p:[-18,157],r:4.5,label:'LF COMP',min:0,max:1,rate:.25},rampSpan:{p:[205,29],r:5,label:'HALF-SPAN V',min:.6,max:1.4,rate:1.2,trim:true},rampCenter:{p:[244,29],r:5,label:'CENTRE V',min:-.4,max:.4,rate:1.2,trim:true},rampUp:{p:[283,29],r:5,label:'UP FRACTION',min:.3,max:.7,rate:.6,trim:true}};
export const scopeKnobs=(task,kind)=>task==='rlc'&&kind==='analog'?ANALOG_KNOBS:KNOBS;
export const SWITCHES={triggerSource:{p:[7,141],label:'TRIG SOURCE',values:['CH1','CH2']},coupling1:{p:[50,141],label:'CH1 CPL',values:['DC','GND']},coupling2:{p:[95,141],label:'CH2 CPL',values:['DC','GND']},trace:{p:[140,141],label:'TRACE',values:['CH1','CH2','DUAL']},triggerMode:{p:[7,111],label:'TRIGGER',values:['AUTO','NORMAL']},mode:{p:[50,111],label:'DISPLAY',values:['TIME','XY']},slope:{p:[95,111],label:'SLOPE',values:['+','−']},wave:{p:[140,25],label:'WAVE',values:['SINE','SQUARE']},channel2:{p:[-50,25],label:'CH2 POINT',values:['SENSE','CAP','INPUT']}};

// Cable ends meet the BNC front faces at y=-115.5. CH2's descending run is
// forward of the source lead, then returns behind CH1's low horizontal run.
export const SOURCE_CABLE=[[160,-115.5,38],[185,-150,38],[180,-185,14],[130,-191,12],[70,-193,12],[20,-192,12],[-8,-185,14],[-7,-135,68],[-25,-115.5,68]];
export const PROBE1_CABLE=[[-155,-115.5,112],[-181,-135,110],[-188,-162,55],[-170,-171,16],[-75,-173,14],[-28,-171,14],[-5,-150,16],[-5,-132,16],[-25,-115.5,16]];
export const PROBE2_CABLE=[[-30,-115.5,112],[-17,-138,101],[-13,-150,84],[-14,-151,31],[-27,-133,8],[-65,-132,8],[-70,-115.5,16]];
export const CAP_PROBE2_CABLE=[[-30,-115.5,112],[-46,-126,102],[-67,-136,72],[-78,-139,41],[-83,-130,26],[-70,-115.5,16]];
export const TERMINATED_PROBE2_CABLE=PROBE2_CABLE.map((p,i)=>i===0?[p[0],-125.5,p[2]]:[...p]);
export const CH2_INPUT_LABEL={p:[KNOBS.volts2.p[0],KNOBS.volts2.p[1]+20.5],size:[46,3.2],glyph:2};
export const SOURCE_CABLE_RADIUS=1.8;
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),sat=x=>Math.max(0,Math.min(1,x));
export function segmentDistance(p1,q1,p2,q2){
 const d1=sub(q1,p1),d2=sub(q2,p2),r=sub(p1,p2),a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r);let s=0,t=0;
 if(a<1e-20&&e<1e-20)return Math.hypot(...r);
 if(a<1e-20)t=sat(f/e);
 else {const c=dot(d1,r);if(e<1e-20)s=sat(-c/a);else{const b=dot(d1,d2),den=a*e-b*b;s=den>1e-20?sat((b*f-c*e)/den):0;t=(b*s+f)/e;if(t<0){t=0;s=sat(-c/a);}else if(t>1){t=1;s=sat((b-c)/a);}}}
 return Math.hypot(...r.map((v,i)=>v+s*d1[i]-t*d2[i]));
}
function leadAudit(paths){
 const centers=[];let bench=Infinity,front=Infinity;
 for(const points of paths){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  // TubeGeometry places its rings with getPointAt (arc-length sampling).
  centers.push(curve.getSpacedPoints(64).map(p=>p.toArray()));
  const mesh=new THREE.TubeGeometry(curve,64,SOURCE_CABLE_RADIUS,12,false),v=mesh.getAttribute('position');
  for(let j=0;j<v.count;j++){bench=Math.min(bench,v.getZ(j));front=Math.min(front,-113-v.getY(j));}mesh.dispose();
 }
 // Every native tube triangle lies inside its centerline-segment capsule.
 // Positive capsule separation therefore bounds actual mesh separation.
 let pairs=Infinity;const pairClearances={};
 for(let a=0;a<centers.length;a++)for(let b=a+1;b<centers.length;b++){
  let gap=Infinity;for(let i=1;i<centers[a].length;i++)for(let j=1;j<centers[b].length;j++)gap=Math.min(gap,segmentDistance(centers[a][i-1],centers[a][i],centers[b][j-1],centers[b][j])-2*SOURCE_CABLE_RADIUS);
  pairClearances[['source','ch1','ch2'][a]+'_'+['source','ch1','ch2'][b]]=gap;pairs=Math.min(pairs,gap);
 }
 return {minimum_cable_bench_clearance:bench,minimum_cable_pair_clearance:pairs,minimum_cable_front_fixture_clearance:front,cable_pair_clearances:pairClearances};
}
const rlcLeads=leadAudit([SOURCE_CABLE,PROBE1_CABLE,PROBE2_CABLE]),digitalLeads=rlcLeads,capLeads=leadAudit([SOURCE_CABLE,PROBE1_CABLE,CAP_PROBE2_CABLE]);
export function clearanceAudit(knobs=ANALOG_KNOBS,task='rlc'){
 const k=Object.entries(knobs).map(([id,v])=>({id,x:v.p[0],z:v.p[1],r:v.r+.7}));let minimum=Infinity;
 for(let i=0;i<k.length;i++)for(let j=i+1;j<k.length;j++)minimum=Math.min(minimum,Math.hypot(k[i].x-k[j].x,k[i].z-k[j].z)-k[i].r-k[j].r);
 const rects=[...Object.values(SWITCHES).map(v=>({p:v.p,half:[10.5,5]})),{p:[-95,180],half:[58,47]},{p:[80,55],half:[71.5,6.5]},{p:[-95,55],half:[62,6.5]},{p:[140,111],half:[12.5,5]},...(!knobs.balance?[{p:[-26,170],half:[12.5,5]}]:[]),{p:[-145,25],half:[10,5]}];
 for(const a of k)for(const b of rects)minimum=Math.min(minimum,Math.hypot(Math.max(0,Math.abs(a.x-b.p[0])-b.half[0]),Math.max(0,Math.abs(a.z-b.p[1])-b.half[1]))-a.r);
 const leads=task==='rlc-capacitor'?capLeads:knobs.balance?rlcLeads:digitalLeads,penetration=Math.max(0,-minimum,...Object.values(leads).filter(x=>typeof x==='number').map(x=>-x));
 return {minimum_control_clearance:minimum,...leads,max_penetration:penetration,max_recorded_penetration:penetration,mode:'fixed-fixtures-disjoint-rotating-envelopes',scope:'knob swept envelopes; actual native cable meshes vs bench and y=-113 front-fixture bound; pairwise native tube-capsule separation; intentional BNC end contacts excluded'};
}
