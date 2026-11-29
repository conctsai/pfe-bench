import {THREE,cameraFor,project} from '../shared/stage.js';
import {fitManualSeries,fitOpticalCalibration,referenceTimebase} from './damping-fit.js';
import {TRACE_POSITION} from './optical-trace.js';

export function createDampingPolicy(s,renderer,view){
 const chapters=[];
 const click=(action,id,extra={})=>{
  const p=renderer.controlPoint(id,view());
  if(!p)throw Error('Occluded '+id);
  return {action,...p,...extra};
 };
 const note=name=>chapters.push({name,step:s.action_index,duration:2.5});
 const read=()=>{const r=renderer.readTrace();if(!r)throw Error('Trace not held');return r;};
 function* scopeView(){
  yield {action:'front'};
  const p=project(view(),[TRACE_POSITION[0],TRACE_POSITION[1],421]);
  yield {action:'look',zoom:3,focus_x:p.x,focus_y:p.y};
 }
 function* capture(seconds){
  yield click('press','trace:arm');
  while(seconds>1e-8){const t=Math.min(2,seconds);yield {action:'wait',seconds:t};seconds-=t;}
 }
 function* cursorRows(step){
  const rows=[read()];
  for(let i=step;i<=400;i+=step){yield click('turn','trace:cursor',{turns:step/10});rows.push(read());}
  return rows;
 }
 function* scaleView(){
  yield {action:'front'};
  // Keep the optical axis through the pivot: the taut thread then lies on
  // the same angular graduation on every rear arc, without focus parallax.
  yield {action:'look',zoom:3};
 }
 function* heldReading(){
  yield* scaleView();const angle=renderer.readScale();
  yield* scopeView();yield* capture(1.2);
  const rows=yield* cursorRows(100);
  return {angle,volts:rows.reduce((sum,r)=>sum+r.volts,0)/rows.length};
 }
 // Manipulation uses the rendered bob centre, rounded to image pixels. The
 // ray/plane intersection is a pointing aid, not a source of the answer.
 function pointOnPlane(axis){
  const p=renderer.controlPoint('bob',view());if(!p)throw Error('Bob not visible');
  const x=Math.round(p.x*1280)/1280,y=Math.round(p.y*720)/720;
  const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(2*x-1,1-2*y),cameraFor(view()));
  const normal=new THREE.Vector3();normal.setComponent(axis,1);
  return ray.ray.intersectPlane(new THREE.Plane(normal,0),new THREE.Vector3()).toArray();
 }
 function* align(axis,tolerance=.8){
  for(let i=0;i<4;i++){
   const p=pointOnPlane(axis===0?1:0),d=-p[axis];
   if(Math.abs(d)<tolerance)return;
   yield {action:'move',right:axis===0?d:0,down:axis===1?d:0,lift:0,frame:'world'};
  }
 }
 function* run(){
  yield* scopeView();
  yield click('turn','trace:range',{turns:.3});
  yield click('turn','trace:time',{turns:.1});
  yield* capture(1.2);const ground=read().volts;
  yield click('turn','trace:channel',{turns:.1});
  yield* capture(1.2);const positive=read().volts;
  yield click('turn','trace:channel',{turns:.1});
  yield* capture(1.2);const negative=read().volts;
  const gain=(positive-negative)/2;
  note('Raw DC calibration');
  yield click('turn','trace:channel',{turns:.1});
  yield click('turn','trace:time',{turns:.2});
  yield* capture(5.7);
  const calibration=yield* cursorRows(8);
  const rate=referenceTimebase(calibration,ground);
  note('Raw oscillator trace');
  yield {action:'front'};
  yield click('pick','bob');
  yield* align(0);
  yield {action:'look',horizontal:90};
  yield* align(1);
  yield {action:'front'};
  yield* align(0);
  yield {action:'move',right:0,down:0,lift:-200,frame:'world'};
  const center=renderer.controlPoint('bob',view());
  yield {action:'look',zoom:4,focus_x:center.x,focus_y:center.y};
  yield* align(0,.1);
  yield {action:'move',right:0,down:0,lift:-5,frame:'world'};
  yield {action:'front'};
  const zeroPose=pointOnPlane(1),length=Math.round(1000-zeroPose[2]);
  yield* scopeView();
  yield click('turn','trace:channel',{turns:.1});
  yield click('turn','trace:time',{turns:-.2});
  const rest=yield* heldReading(),points=[];
  for(const degrees of [-18,-12,-6,6,12,18]){
   yield {action:'front'};
   const angle=degrees*Math.PI/180,to=[length*Math.sin(angle),0,1000-length*Math.cos(angle)];
   for(let i=0;i<6;i++){
    const p=pointOnPlane(1),right=to[0]-p[0],lift=to[2]-p[2];
    if(Math.max(Math.abs(right),Math.abs(lift))<.8)break;
    yield {action:'move',right:Math.max(-240,Math.min(240,right)),down:0,lift:Math.max(-240,Math.min(240,lift)),frame:'world'};
   }
   yield {action:'move',right:5*Math.sin(angle),down:0,lift:-5*Math.cos(angle),frame:'world'};
   points.push(yield* heldReading());
   note('Held scale and raw voltage '+degrees);
  }
  const normalize=p=>({...p,volts:(p.volts-ground)/gain});
  const angleFromVoltage=fitOpticalCalibration(points.map(normalize),normalize(rest));
  note('Planar release geometry');
  yield* scopeView();
  yield click('turn','trace:time',{turns:.4});
  yield {action:'release'};
  yield* capture(22.3);
  const raw=yield* cursorRows(10);
  note('Manual waveform cursor');
  const rows=raw.map(r=>({t:r.t/rate,angle:angleFromVoltage((r.volts-ground)/gain)}));
  const fit=fitManualSeries(rows);
  s.referenceSummary={chapters,rawDc:{ground,positive,negative},clockRecords:calibration,measuredRate:rate,rest,heldAnglesAndVoltages:points,rawTrace:raw,angleTrace:rows,fit};
  yield {action:'answer',gamma:fit.gamma};
 }
 const it=run();return {next:()=>it.next().value??null};
}
