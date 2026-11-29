import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {rad} from './physics.js';
import {meterView,coordinateView,depthView,standardView,weightView,pathView,controlsView} from './render.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 function* photo(name,caption,pose=meterView(state)) {
  yield front();note(name,caption,true);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function visibleVoltage() {
  const r=read();
  if(r.voltageA===null||r.voltageB===null)throw Error('No displayed voltage record');
  return [r.voltageA-r.darkA,r.voltageB-r.darkB];
 }
 function* capture(source) {
  if(read().source!==source)yield camera.hit('source','turn',(G.sources.indexOf(source)-G.sources.indexOf(read().source))/10);
  yield camera.hit('armScope','press');yield wait(3);
  yield* turnTo('cursor',0,()=>read().cursorS,G.cursorPitch);
  return visibleVoltage();
 }
 function* actions() {
  yield* photo('X Ruler','Read the bearing witness marks against the physical millimetre ruler.',coordinateView(state));
  const d=(read().xBmm-read().xAmm)/1000;
  yield* photo('Y Ruler A','Read the A bearing depth witness mark on its physical ruler.',depthView(state,0));
  const yA=read().yAmm;
  yield* photo('Y Ruler B','Read the B bearing depth witness mark on its physical ruler.',depthView(state,1));
  const h=(read().yBmm-yA)/1000;
  yield* photo('Foil Standard','Read the marked mass on a supported physical foil.',weightView(state));
  const mass=read().foilMassG/1000;
  yield* photo('Path Standard','Read the physical path wheel step.',pathView(state));
  const pitch=4*read().referenceStepMm/1000;
  yield* photo('Mechanical Origin','Manually latch both pendulums at the vertical strain origin.',controlsView(state));
  yield camera.hit('latch','press');
  yield* turnTo('angleA',0,()=>read().setA,G.angle.pitch);
  yield* turnTo('angleB',0,()=>read().setB,G.angle.pitch);
  for(const id of ['brakeA','brakeB'])if(!read()[id])yield camera.hit(id,'press');
  if(!read().connected)yield camera.hit('coupling','press');
  yield camera.hit('arm','turn',20);
  const a=read().armMm/1000,b=read().armBMm/1000;
  const rest=Math.hypot(d,h,a-b);
  yield wait(30);
  yield* photo('Path References','Manually acquire each physical path-reference position.');
  yield camera.hit('span','turn',-G.scopeSpans.indexOf(read().spanS)/10);
  yield camera.hit('range','turn',(2-G.scopeRanges.indexOf(read().voltsPerDiv))/10);
  const refs=[];
  for(const source of ['R0','R1','R2','R3']) {
   const v=yield* capture(source);refs.push(v);
   note(source,`Displayed raw A ${read().voltageA.toFixed(3)}, B ${read().voltageB.toFixed(3)}, DA ${read().darkA.toFixed(3)}, DB ${read().darkB.toFixed(3)} V.`,true);
  }
  const v0=refs[0].map((x,i)=>(x-refs[2][i])/2);
  const v90=refs[1].map((x,i)=>(x-refs[3][i])/2);
  const det=v90[0]*v0[1]-v0[0]*v90[1];
  if(Math.abs(det)<.1)throw Error('Invalid visible quadrature calibration');
  const phase=v=>Math.atan2((v[0]*v0[1]-v[1]*v0[0])/det,(v90[0]*v[1]-v90[1]*v[0])/det);
  yield* photo('Unhook','Manually unhook the specimen for a separate flexure loading measurement.',controlsView(state));
  yield camera.hit('coupling','press');
  yield* photo('Unloaded Record','Manually acquire the tared termination origin.');
  let previous=phase(yield* capture('MOUNT')),unwrapped=0;
  let forceTravel=0,travelSquared=0;
  for(let count=1;count<=4;count++) {
   yield* photo('Foil Load','Turn the weight selector by one visible position.',standardView(state));
   yield camera.hit('load','turn',.1);
   yield* photo('Loaded Record','Trigger and read the raw loaded-termination voltages.');
   const now=phase(yield* capture('MOUNT'));
   const delta=Math.atan2(Math.sin(now-previous),Math.cos(now-previous));
   if(Math.abs(delta)>Math.PI*.8)throw Error('Ambiguous loading increment');
   unwrapped+=delta;previous=now;
   const u=unwrapped*pitch/(2*Math.PI),force=read().loadCount*mass*9.80665/2;
   forceTravel+=force*u;travelSquared+=u*u;
   note('Loaded Reading',`Selector ${read().loadCount}; raw A ${read().voltageA.toFixed(3)}, B ${read().voltageB.toFixed(3)}, DA ${read().darkA.toFixed(3)}, DB ${read().darkB.toFixed(3)} V.`,true);
  }
  const mountStiffness=forceTravel/travelSquared;
  yield* photo('Unload','Return the foil standards to their individual supports.',standardView(state));
  yield camera.hit('load','turn',-.4);
  yield* photo('Hook','Reconnect the specimen at the mechanical origin.',controlsView(state));
  yield camera.hit('coupling','press');yield wait(30);
  yield* photo('Origin Record','Acquire the raw specimen strain origin.');
  previous=phase(yield* capture('MOUNT'));unwrapped=0;
  const pairs=[];
  // Phase is followed only through individually acquired and displayed records.
  const positions=[...Array.from({length:5},(_,i)=>(i+1)*.1),
   ...Array.from({length:10},(_,i)=>(4-i)*.1)];
  for(const target of positions) {
   yield* photo('Axial Increment','Set the next mechanical angle using the visible scale.',controlsView(state));
   yield* turnTo('angleA',target,()=>read().setA,G.angle.pitch);
   yield wait(15);
   yield* photo('Relaxed Record','Manually trigger and read the raw flexure-path quadrature voltages.');
   const first=yield* capture('MOUNT');
   yield* turnTo('cursor',1.998,()=>read().cursorS,G.cursorPitch);
   const last=visibleVoltage();
   const now=phase(first.map((x,i)=>(x+last[i])/2));
   const delta=Math.atan2(Math.sin(now-previous),Math.cos(now-previous));
   if(Math.abs(delta)>Math.PI*.8)throw Error('Manual phase increment exceeds an unambiguous fringe interval');
   unwrapped+=delta;previous=now;
   const u=unwrapped*pitch/(2*Math.PI);
   const q=rad(read().setA),qb=rad(read().setB);
   const total=Math.hypot(d+b*Math.sin(qb)-a*Math.sin(q),h,a*Math.cos(q)-b*Math.cos(qb))-rest;
   const x=total-u,F=mountStiffness*u;
   if(Math.abs(read().setA)>=.15-1e-8) {
    pairs.push({x,F});
    note('Displayed Static Pair',`A setting ${read().setA.toFixed(2)} degrees; cursor ${read().cursorS.toFixed(3)} s; raw A ${read().voltageA.toFixed(3)}, B ${read().voltageB.toFixed(3)}, DA ${read().darkA.toFixed(3)}, DB ${read().darkB.toFixed(3)} V.`,true);
   }
  }
  let s0=0,s1=0,s2=0,f0=0,f1=0;
  for(const {x,F} of pairs) {
   const t=x*x/1e-5;
   s0+=x*x;s1+=x*x*t;s2+=x*x*t*t;f0+=x*F;f1+=x*F*t;
  }
  const stiffness=(f0*s2-f1*s1)/(s0*s2-s1*s1);
  note('Result',`Relaxed zero-extension axial stiffness ${stiffness.toFixed(3)} N/m from displayed mechanical settings and calibrated raw phase readings.`,true,6);
  yield {action:'answer',stiffness};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
