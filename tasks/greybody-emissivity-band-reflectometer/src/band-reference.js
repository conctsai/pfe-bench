import {referenceTools} from '../shared/bench-metrology.js';
import {B} from './band-geometry.js';
import {nativeMonitor,fitNativeTransfer,fitNativeOptics,nativeReflectance,
 fitNativeTransmission,fitNativeReturn,nativeTransmission} from './band-metrology.js';
export function createBandPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 delete summary.readings;
 const marked={},markedT={};
 const lift=x=>turnTo('lift',x,()=>read().liftSetMM,B.liftPitch);
 function* photo(name,caption,pose=B.views.meter) {
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* marking(id,name='mark'+id) {
  const r=read(),s=B.stations.find(s=>s.id===id),gold=id==='GOLD';
  if(Math.abs(r.slideMM-s.x)<110)throw Error('Reference marking is beneath the sphere');
  const target=[B.sphereCenter[0]+r.slideMM-s.x,B.sphereCenter[1]+(gold?B.goldTag.rowsY[1]:-27.5),
   B.portZ-B.liftMax+r.liftMM-2.8];
  yield front();
  note(name,'Read the physical reference marking.');
  yield camera.lookAt(target,0,79,5);
  marked[id]=gold?B.bands.map(b=>Number(b.goldRho.toFixed(3))):Number(s.rho.toFixed(2));
  if(s.tau!==undefined)markedT[id]=Number(s.tau.toFixed(2));
 }
 function* station(wanted) {
  if(read().station===wanted&&read().seated)return;
  yield front();yield* lift(0);yield wait(4.2);
  const goal=B.stations.find(s=>s.id===wanted).x;
  for(let i=0;Math.abs(read().slideSetMM-goal)>.01;i++) {
   if(i>=B.stations.length)throw Error('Cassette did not reach requested coupon');
   yield camera.hit('slide','press');
  }
  yield wait(Math.abs(read().slideMM-goal)/B.slideSpeedMMS+.2);
  yield* lift(12);yield wait(12);
  if(!read().seated)throw Error('Coupon did not fill the flush port');
 }
 function* capture(name,caption) {
  yield front();yield camera.hit('capture','press');
  yield* photo(name,caption);
  const r=read();if(r.overload||r.readingBand==='BETWEEN'||!r.hasReading)throw Error('Unusable native voltage');
  return r;
 }
 function* cap(x) {
  yield front();yield* turnTo('cap',x,()=>read().capSetMM,B.capPitchMM);yield wait(14);
 }
 function* channel(wanted,settle=true) {
  if(read().channel!==wanted){yield front();yield camera.hit('channel','press');if(settle)yield wait(12);}
 }
 function* run() {
  note('overview','Physical references and manually held native voltages.',false);
  yield front();if(!read().sourceOn)yield camera.hit('power','press');
  yield* turnTo('drive',40,()=>read().driveW,B.drivePitch);
  if(read().station!=='SAMPLE')yield* station('SAMPLE');
  for(const id of ['GOLD','S10','S30','S50'])yield* marking(id);
  yield* station('GOLD');
  for(const id of ['S70','S90','M30','M70','T10','T30','T50','T70','T90','RT'])yield* marking(id);
  yield front();
  for(let j=0;j<4;j++)yield wait(120);
  const estimates=[];
  for(const i of [2]) {
   yield front();yield* turnTo('filter',i*120,()=>read().filterSetDeg,B.filterPitchDeg);
   yield* turnTo('frequency',[13.7,21.1,28.3][i],()=>read().frequencySetHz,B.chopperPitchHz);
   yield* turnTo('phase',[-37,57,113][i],()=>read().phaseDeg,B.phasePitchDeg);
   yield* channel('UP');
   if(read().station!=='GOLD'||!read().seated)yield* station('GOLD');
   yield* cap(42);
   if(!read().shutterOpen){yield front();yield camera.hit('shutter','press');yield wait(12);}
   const pickup=yield* capture('pickup'+i,'Open-cap mirror: native illuminated pickup reference.');
   yield* cap(0);
   const mirrors=[{rho:marked.GOLD[i],reading:yield* capture('gold'+i,'Closed-cap gold reference.')}];
   yield* channel('DOWN');
   const lowerZero=yield* capture('lowerZero','Opaque reference: lower native pickup voltage.');
   yield* channel('UP',false); // The following cassette seating supplies the settling interval.
   const rows=[];
   for(const id of ['S10','S30','S50','S70','S90']) {
    yield* station(id);
    rows.push({rho:marked[id],reading:yield* capture('standard'+i+id,'Manual diffuse-reference voltage.')});
   }
   yield* station('SAMPLE');
   const closed=yield* capture('sample'+i,'Closed-cap sample voltage.');
   for(const id of ['M30','M70']) {
    yield* station(id);
    mirrors.push({rho:marked[id],reading:yield* capture('mirror'+i+id,'Manual mirror-reference voltage.')});
   }
   yield* channel('DOWN');
   const transmissionRows=[];
   for(const id of ['T10','T30','T50','T70','T90']) {
    yield* station(id);
    transmissionRows.push({tau:markedT[id],reading:yield* capture('transmission'+id,'Native transmission-reference voltage.')});
   }
   yield* station('RT');
   const rtLower=yield* capture('rtLower','Lower voltage of the two-property reference.');
   yield* channel('UP');
   const rtUpper=yield* capture('rtUpper','Upper voltage of the same physical reference.');
   yield* cap(42);
   const openDiffuse=[];
   for(const id of ['S30','S50','S90']) {
    yield* station(id);
    openDiffuse.push({rho:marked[id],reading:yield* capture('openStandard'+i+id,'Open-cap diffuse-reference voltage.')});
   }
   yield* station('SAMPLE');
   const open=yield* capture('escapeSample'+i,'Open-cap sample voltage.');
   yield* cap(0);
   const upperAgain=yield* capture('upperAgain','Repeated closed-cap sample voltage.');
   yield* channel('DOWN');
   const lowerSample=yield* capture('lowerSample','Lower sample voltage.');
   const referenceM=Math.hypot(...nativeMonitor(pickup));
   for(const r of [...rows,...mirrors,...openDiffuse].map(r=>r.reading)
    .concat([closed,open,lowerZero,...transmissionRows.map(r=>r.reading),rtLower,rtUpper,upperAgain,lowerSample]))
    if(Math.abs(Math.hypot(...nativeMonitor(r))/referenceM-1)>.004
     ||Math.abs(r.readingHeadC-pickup.readingHeadC)>.2)throw Error('Reference conditions drifted');
   const transfer=fitNativeTransfer(rows,pickup),optics=fitNativeOptics(mirrors,openDiffuse,transfer);
   const rho=nativeReflectance(closed,open,transfer,optics);
   if(!(rho>0&&rho<1))throw Error('Non-passive sample estimate');
   const lowerTransfer=fitNativeTransmission(transmissionRows,lowerZero);
   const returnFit=fitNativeReturn({upper:rtUpper,lower:rtLower,tau:markedT.RT},
    transfer,lowerTransfer,optics.kc,marked.T10);
   const tau=nativeTransmission(upperAgain,lowerSample,transfer,lowerTransfer,optics.kc,returnFit);
   if(!(tau>0&&rho+tau<1))throw Error('Non-passive sample transmission');
   estimates.push(1-rho-tau);
  }
  const emissivity=estimates.reduce((a,b)=>a+b,0)/estimates.length;
  note('answer','Submission from independently measured raw references.',true,7);
  yield {action:'answer',emissivity};
 }
 const it=run();return {next(){
  while(true){const a=it.next().value??null;if(!a)return null;
   const v=view(),f=B.views.front;
   if(a.action==='front'&&Math.abs(v.horizontal-f.horizontal)<1e-8&&Math.abs(v.vertical-f.vertical)<1e-8&&Math.abs(v.zoom-f.zoom)<1e-8
    &&v.target.every((x,i)=>Math.abs(x-f.target[i])<1e-8))continue;
   return a;
  }
 }};
}
