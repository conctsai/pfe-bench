// Public-action reference: fit the local detector response in length and time.
// State is used for camera targeting and engraving positions, never EMF/drift.
import {createLegacyPotentiometerPolicy} from './reference-legacy.js';
import {project} from '../shared/stage.js';
import {G,tapContact} from './geometry.js';
import {STANDARD_EMF} from './physics.js';
import {detectorReading} from './detector.js';
export function createPotentiometerPolicy(s,renderer,getView){
 if(s.instrument.detector==='digital')return createLegacyPotentiometerPolicy(s,renderer,getView);
 const records=[];
 const hit=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 const wait=()=>({action:'wait',seconds:s.protected?1.5:1});
 function* length(to){
  const n=Math.min(10,Math.floor(to/G.span)),fine=to-n*G.span,y=G.tapY+n*G.tapPitch;
  if(Math.abs(y-s.tapY)>.005){yield hit('pick','tap');yield {action:'move',right:0,down:y-s.tapY,lift:0,frame:'world'};yield {action:'release'};}
  if(Math.abs(fine-s.fine)>.005){yield hit('pick','fine');while(Math.abs(fine-s.fine)>.005)yield {action:'move',right:Math.max(-250,Math.min(250,fine-s.fine)),down:0,lift:0,frame:'world'};yield {action:'release'};}
  yield wait();
 }
 const measured=()=>{const c=tapContact(s.tapY),r=detectorReading(s);if(!c)throw Error('Missed contact');return {length:c.index*G.span+Math.round(s.fine*2)/2,time:s.time,value:r.value,polarity:r.polarity};};
 function* inspect(){yield {action:'front'};let p=project(getView(),[330,58,68]);yield {action:'look',horizontal:0,vertical:82-getView().vertical,zoom:3,focus_x:p.x,focus_y:p.y};yield {action:'front'};p=project(getView(),[G.startX+s.fine,-155,28]);yield {action:'look',horizontal:0,vertical:82-getView().vertical,zoom:5,focus_x:p.x,focus_y:p.y};yield {action:'front'};}
 function* nullPoint(){
  if(!s.protected)yield hit('press','protect');
  let to=2000,lastVx=null;const diagnostics=[];
  for(let j=0;j<20;j++){
   yield* length(to);const a=measured();if(!s.protected&&a.value!==null&&Math.abs(a.value)<.18){yield* inspect();return measured();}yield wait();const b=measured();
   if(b.value===null){if(!s.protected){yield hit('press','protect');yield wait();continue;}to+=b.polarity>0?500:-500;to=Math.max(20,Math.min(5480,to));continue;}
   if(!s.protected&&Math.abs(b.value)<.08){yield* inspect();return measured();}
   if(s.protected&&Math.abs(b.value)<.04&&lastVx){const vt=(b.value-a.value)/(b.time-a.time);to=b.length-(b.value+vt)/lastVx;yield hit('press','protect');yield* length(to);const q=measured();if(q.value!==null&&Math.abs(q.value)<.18){yield* inspect();return measured();}continue;}
   const delta=s.protected?40:4;
   yield* length(Math.max(0,Math.min(5500,to+delta)));const c=measured();diagnostics.push({a,b,c,protected:s.protected});
   if(c.value===null){if(!s.protected)yield hit('press','protect');to-=delta;continue;}
   const vt=(b.value-a.value)/(b.time-a.time),vx=(c.value-b.value-vt*(c.time-b.time))/(c.length-b.length);
   if(!Number.isFinite(vx)||Math.abs(vx)<1e-5)throw Error('Native null slope unresolved');
   lastVx=vx;to=Math.max(0,Math.min(5500,c.length-(c.value+(s.protected?1.5:1)*vt)/vx));
  }
  throw Error('Native drifting null did not converge '+JSON.stringify(diagnostics));
 }
 function* actions(){
  yield {action:'front'};if(s.key)yield hit('press','key');if(s.power)yield hit('press','power');yield wait();
  const zero=detectorReading(s).value;if(zero===null)throw Error('No detector zero');yield hit('turn','zero',{turns:-zero});yield wait();
  yield hit('turn','rheostat',{turns:(20-s.rheostat)/480});yield hit('press','power');
  if(s.cell!=='standard')yield hit('press','cell');if(!s.key)yield hit('press','key');
  for(let i=0;i<3;i++){const r=yield* nullPoint();records.push({...r,cell:s.cell});if(i<2)yield hit('press','cell');}
  s.referenceReadings=records;s.referenceMeasurements=records;
  const [a,x,b]=records,k=(x.time-a.time)/(b.time-a.time),standard=a.length+(b.length-a.length)*k;
  yield {action:'answer',E:Number((STANDARD_EMF*x.length/standard).toFixed(5))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
