// Author reference: aims at visible meshes and reads detector/engraved positions.
// It never reads the unknown EMF, wire resistance, drift or electrical node state.
import {project} from '../shared/stage.js';
import {G,tapContact} from './geometry.js';
import {STANDARD_EMF} from './physics.js';
import {detectorReading} from './detector.js';
export function createLegacyPotentiometerPolicy(s,renderer,getView){
 let started=false,queue=[],low=0,high=5500,trial=2750,stage='search',pass=0,iterations=0,rangeProbe=0,lastNumeric=null;const values=[];
 const rangeProbes=[.25,.75,.125,.375,.625,.875];
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 const press=id=>queue.push({kind:'press',id});
 function setLength(length){const n=Math.min(10,Math.floor(length/G.span)),fine=length-n*G.span,tapY=G.tapY+n*G.tapPitch;if(Math.abs(s.tapY-tapY)>.005)queue.push({kind:'pick',id:'tap'},{action:'move',right:0,down:tapY-s.tapY,lift:0,frame:'world'},{action:'release'});if(Math.abs(s.fine-fine)>.005){queue.push({kind:'pick',id:'fine'});let d=fine-s.fine;while(Math.abs(d)>1e-8){const step=Math.sign(d)*Math.min(250,Math.abs(d));queue.push({action:'move',right:step,down:0,lift:0,frame:'world'});d-=step;}queue.push({action:'release'});}queue.push({action:'wait',seconds:1.5});}
 function inspect(){queue.push({kind:'inspect',point:[330,58,68],zoom:3},{action:'front'},{kind:'inspect',point:[G.startX+s.fine,-155,28],zoom:5},{action:'front'},...(pass<2?[{kind:'inspect',point:[65,s.tapY,30],zoom:3},{action:'front'}]:[]));}
 function restart(){low=0;high=5500;trial=2750;iterations=0;rangeProbe=0;lastNumeric=null;stage='search';if(!s.protected)press('protect');setLength(trial);}
 return {next(){for(;;){
  if(!started){started=true;if(s.held)queue.push({action:'release'});if(s.key)press('key');if(s.power)press('power');queue.push({action:'wait',seconds:1.5},{kind:'zero'},{action:'wait',seconds:1.5},{kind:'rheostat'}, {kind:'press',id:'power'});if(s.cell!=='standard')press('cell');if(!s.protected)press('protect');press('key');setLength(trial);}
  if(queue.length){const q=queue.shift();if(q.action)return q;if(q.kind==='press')return click('press',q.id);if(q.kind==='pick')return click('pick',q.id);if(q.kind==='zero'){const reading=detectorReading(s);if(reading.value===null)throw Error('Detector zero is not readable');return click('turn','zero',{turns:-reading.value});}if(q.kind==='rheostat')return click('turn','rheostat',{turns:(20-s.rheostat)/480});if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:82-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}}
  if(stage==='search'){
   const reading=detectorReading(s);
   if(!reading.sourcePowered||!s.key){if(!reading.sourcePowered)press('power');if(!s.key)press('key');queue.push({action:'wait',seconds:1.5});continue;}
   if(reading.polarity===null){
    // OL is unsigned: keep BOTH bounds. First reduce sensitivity, then probe
    // fixed interior positions until the display supplies a numeric reading.
    if(!s.protected){press('protect');queue.push({action:'wait',seconds:1.5});continue;}
    if(rangeProbe===rangeProbes.length)throw Error('Detector remains over range with protection');
    trial=low+(high-low)*rangeProbes[rangeProbe++];setLength(trial);continue;
   }
   rangeProbe=0;const numeric={length:trial,value:reading.value,protected:s.protected};if(!s.protected&&reading.value!==null&&Math.abs(reading.value)<.25){trial=Math.round(trial*2)/2;setLength(trial);stage='capture';continue;}if(++iterations>20)throw Error('Null search did not converge');if(reading.polarity>0)low=trial;else high=trial;
   if(high-low<=.5){trial=Math.round((high+low));trial/=2;setLength(trial);stage='capture';continue;}
   if(high-low<90&&s.protected){press('protect');queue.push({action:'wait',seconds:1.5});lastNumeric=null;}
   const old=lastNumeric;lastNumeric=numeric;let candidate=(high+low)/2;if(old&&old.protected===numeric.protected&&Number.isFinite(old.value)&&Number.isFinite(numeric.value)&&Math.abs(numeric.value-old.value)>.001){const root=numeric.length-numeric.value*(numeric.length-old.length)/(numeric.value-old.value);if(root>low+.1&&root<high-.1)candidate=root;}trial=candidate;setLength(trial);continue;
  }
  if(stage==='capture'){
   const contact=tapContact(s.tapY),reading=detectorReading(s);if(!contact||contact.fraction<.99)throw Error('Reference missed a brass contact');if(!reading.sourcePowered||!s.key||reading.value===null||Math.abs(reading.value)>2.5)throw Error('Reference did not reach a readable null');
   values.push({cell:s.cell,length:Math.round((contact.index*G.span+s.fine)*2)/2,time:s.time,detector:reading.value});s.referenceReadings=structuredClone(values);inspect();stage='next';continue;
  }
  if(stage==='next'){if(pass<2){pass++;press('cell');restart();continue;}const [a,x,b]=values,t=(x.time-a.time)/(b.time-a.time),standard=a.length+(b.length-a.length)*t;stage='done';return {action:'answer',E:Number((STANDARD_EMF*x.length/standard).toFixed(5))};}
  return null;
 }}};
}
