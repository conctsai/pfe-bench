// Public-control metrology only. This policy cannot see specimen glass/power.
// Image moments are computed from the SAME finite 8-bit raster on the screen;
// positions come from the actual 0.1 mm verniers and the engraved CAL plate.
import {referenceCamera} from '../shared/bench-reference.js';
import {focusFromImages} from './negative-focal.js';
import {CALIBRATION_POINT} from './lens-render.js';
import {scaleOffset,quantize} from './lens-design.js';

const names={conjugates:'Object and image distance method',collimated:'Focal-plane method with collimated light',autocollimation:'Autocollimation method'};
const range=(lo,hi,step)=>Array.from({length:Math.floor((hi-lo)/step+.001)+1},(_,i)=>quantize(lo+i*step));
export function createDesignPolicy(s,renderer,getView){
 const method=s.instrument.design,name=names[method],camera=referenceCamera(renderer,getView);
 const summary={chapters:[{name:method+'-setup',caption:name+'. Check the fixed lens, optical path, and principal-plane calibration plate before measuring effective focal length.',step:0,duration:4}],readings:[],measurements:[]};
 s.referenceSummary=summary;
 const front=()=>({action:'front'});
 function* turn(id,turns){
  while(Math.abs(turns)>1e-7){const delta=Math.max(-20,Math.min(20,turns));yield camera.hit(id,'turn',delta);turns-=delta;}
 }
 function* move(id,position,release=true){
  position=quantize(position);
  if(s.held!==id)yield camera.hit(id,'pick');
  let previous=null;
  for(let i=0;i<20;i++){
   const current=renderer.scaleReading(id),remaining=position-current;
   if(Math.abs(remaining)<.05)break;
   if(previous===current)throw Error('Physical stop before requested '+id+' cursor '+position);
   previous=current;
   yield {action:'move',right:Math.max(-240,Math.min(240,remaining)),down:0,lift:0,frame:'world'};
  }
  if(Math.abs(renderer.scaleReading(id)-position)>.05)throw Error('Unreached public cursor');
  if(release)yield {action:'release'};
 }
 function* scan(id,positions){
  const samples=[];
  for(const position of positions){
   yield* move(id,position,false);
   // Actually present every sampled image with a public camera action. The
   // raster reader is not allowed to substitute unseen virtual focus trials.
   yield camera.lookAt(renderer.imagePoint(),method==='autocollimation'?0:-90,0,method==='autocollimation'?13:10);
   const reading=renderer.screenReading();
   const row={step:s.action_index,id,position:renderer.scaleReading(id),...(reading??{rejected:'dark, clipped or saturated'})};
   summary.readings.push(row);
   if(reading)samples.push(row);
   yield front();
  }
  yield {action:'release'};
  if(samples.length<5)throw Error('Insufficient full-flux images for '+name);
  return samples;
 }
 function* focusScreen(positions){
  const coarse=yield* scan('screen',positions),center=focusFromImages(coarse);
  const fine=yield* scan('screen',range(center-6,center+6,3));
  const focus=focusFromImages(fine);yield* move('screen',focus);return focus;
 }
 function* focusReturn(positions){
  const coarse=yield* scan('source',positions);
  const best=coarse.reduce((a,b)=>a.secondMoment<b.secondMoment?a:b).position;
  const fine=yield* scan('source',range(Math.max(310,best-10),Math.min(480,best+10),2));
  const near=fine.reduce((a,b)=>a.secondMoment<b.secondMoment?a:b).position;
  const local=yield* scan('source',range(near-2,near+2,1));
  const focus=focusFromImages(local);yield* move('source',focus);return focus;
 }
 function* inspectCursor(id){
  yield front();
  const d=s.devices[id];
  yield camera.lookAt([d.x+scaleOffset(id),-62,26.66],0,70,9);
  yield {action:'wait',seconds:.5};yield front();
 }
 function* inspectImage(measurement,chapter){
  yield front();
  if(chapter)summary.chapters.push({name:method+'-measurement',caption:name+'. Read the focused image and scale. '+(method==='conjugates'?`u=${measurement.u.toFixed(2)} mm, v=${measurement.v.toFixed(2)} mm.`:method==='collimated'?`H2 to screen: ${measurement.f.toFixed(2)} mm; rear vertex to screen: ${measurement.backVertexFocalDistance.toFixed(2)} mm.`:`The distance from the target to H1 is ${measurement.f.toFixed(2)} mm; the distance to the front vertex is ${measurement.frontVertexFocalDistance.toFixed(2)} mm.`),step:s.action_index+1,duration:5});
  yield camera.lookAt(renderer.imagePoint(),method==='autocollimation'?0:-90,0,method==='autocollimation'?13:10);
  yield {action:'wait',seconds:1};yield front();
 }
 function* run(){
  // Mechanical alignment uses control states, not hidden optical parameters.
  for(const d of Object.values(s.devices)){
   const fixed=d.id==='lens'||(method==='collimated'&&d.id==='source');
   if(!fixed&&d.lock)yield* turn(d.id+':lock',-d.lock);
   if(method==='collimated'&&d.id==='source')continue;
   yield* turn(d.id+':lateral',-d.y);
   yield* turn(d.id+':height',(110-d.z)/(s.instrument.mount==='fine'?2:5));
   if(d.id==='mirror')for(const [key,axis]of [['pitch',1],['yaw',2]])yield* turn('mirror:'+key,-d.angles[axis]/.25);
  }
  if(!s.power)yield camera.hit('source:power','press');
  yield front();yield camera.lookAt(CALIBRATION_POINT,0,5,5.5);
  const calibration=renderer.calibrationReading();summary.calibration=calibration;
  yield {action:'wait',seconds:1};yield front();
  const C=renderer.scaleReading('lens'),H1=C+calibration.H1,H2=C+calibration.H2,V1=C+calibration.V1,V2=C+calibration.V2;
  if(method==='conjugates'){
   for(const [index,O]of [130,180].entries()){
    yield* move('source',O);
    const S=yield* focusScreen(range(C+80,C+590,85));
    const object=renderer.scaleReading('source'),screen=renderer.scaleReading('screen');
    const u=H1-object,v=screen-H2;
    const reading={step:s.action_index,O:object,S:screen,C,H1,H2,u,v,objectFromV1:V1-object,imageFromV2:screen-V2,f:u*v/(u+v),image:renderer.screenReading()};
    summary.measurements.push(reading);yield* inspectImage(reading,index===1);
    yield* inspectCursor('source');yield* inspectCursor('screen');
   }
  }else if(method==='collimated'){
   yield* focusScreen(range(C+70,C+280,35));
   const screen=renderer.scaleReading('screen');
   const reading={step:s.action_index,S:screen,C,H2,V2,f:screen-H2,backVertexFocalDistance:screen-V2,image:renderer.screenReading()};
   summary.measurements.push(reading);yield* inspectImage(reading,true);yield* inspectCursor('screen');
  }else{
   let last=null;
   for(const [index,mirror]of [850,970].entries()){
    yield* move('mirror',mirror);
    yield* focusReturn(last===null?range(C-240,C-70,15):range(last-8,last+8,4));
    const object=renderer.scaleReading('source');last=object;
    const reading={step:s.action_index,O:object,C,H1,V1,mirror:renderer.scaleReading('mirror'),f:H1-object,frontVertexFocalDistance:V1-object,image:renderer.screenReading()};
    summary.measurements.push(reading);yield* inspectImage(reading,index===1);yield* inspectCursor('source');
   }
  }
  yield* inspectCursor('lens');
  yield camera.lookAt(CALIBRATION_POINT,0,5,5.5);
  const f=Number((summary.measurements.reduce((a,row)=>a+row.f,0)/summary.measurements.length).toFixed(2));
  summary.chapters.push({name:method+'-answer',caption:name+`. The principal-plane readings give an effective focal length of ${f.toFixed(2)} mm. Vertex distance is a separate quantity.`,step:s.action_index+1,duration:5});
  yield {action:'answer',f};
 }
 const iterator=run();return {next:()=>iterator.next().value??null};
}
