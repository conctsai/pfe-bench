import {project} from '../shared/stage.js';
import {atStation} from './diameter-geometry.js';
// Target geometry is used only for camera/control targeting. The two numerical
// inputs come exclusively from real rendered RGBA pixels and engraved marks.
export function createDiameterPolicy(s,renderer,getView){
 const m=s.micrometer,evidence=s.referenceMicrometer={frames:[]};
 const summary=s.referenceSummary={chapters:[],readings:[]};
 const click=(action,id,extra={})=>{const p=renderer.controlPoint('micrometer:'+id,getView());if(!p)throw Error('Occluded micrometer control '+id);return {action,...p,...extra};};
 const turn=(id,turns)=>click('turn',id,{turns});
 const note=(name,caption,imageReadout=null)=>{const frame={name,caption,step:s.action_index,...(imageReadout?{imageReadout}:{})};evidence.frames.push(frame);summary.chapters.push({...frame,duration:3.4});};
 function* inspectWorld(p,h,v,z){
  let view=getView(),xy=project(view,p);
  if(xy.x<0||xy.x>1||xy.y<0||xy.y>1){yield {action:'front'};view=getView();xy=project(view,p);}
  yield {action:'look',horizontal:((h-view.horizontal+540)%360)-180,vertical:v-view.vertical,zoom:Math.min(10,z/view.zoom),focus_x:xy.x,focus_y:xy.y};
  if(getView().zoom<z-1e-6)yield {action:'look',zoom:z/getView().zoom};
 }
 function* inspect(p,h,v,z){yield* inspectWorld(atStation(s,p),h,v,z);}
 function* station(){yield {action:'front'};yield* inspect([45+m.x,m.y-6,60],15,30,5.3);}
 function* scale(){yield* station();yield* inspect(renderer.micrometerScaleTarget(),0,0,35);}
 function* actions(){
  yield* station();note('micrometer-station','Retractable micrometer beside the installed tensile wire');
  // Orbit above the carriage before choosing the rear nameplate: from the
  // operating view its projected position is occluded by the thimble.
  yield {action:'front'};yield {action:'look',horizontal:28,vertical:56};
  yield* inspect([80,110,5.01],0,80,13);note('micrometer-nameplate','Micrometer divisions, spindle pitch and XY carriage pitches');
  yield {action:'front'};yield {action:'look',horizontal:108,vertical:-14};
  yield* inspect([113.01,0,21],80,10,12);note('cross-slide-mark','X cross-slide identification and its adjacent handwheel');
  yield {action:'front'};yield* inspectWorld([s.layout.wx+85,s.layout.wy-5.41,s.layout.wireTop+27],0,0,7);note('specimen-tag','SPECIMEN X identification on the original upper wire clamp');
  yield* station();yield turn('traverse',-20);yield turn('cross',-20);yield turn('ratchet',20);
  yield* inspect([m.x,m.y,60],-35,25,22);note('closed-anvil','Retracted empty jaws closed against the fixed anvil');
  yield* scale();evidence.zero={...renderer.readMicrometerImage(),step:s.action_index};note('zero-scale','Native sleeve and thimble at closed-jaw zero',evidence.zero);
  yield* station();yield turn('ratchet',-16);yield turn('traverse',20);yield turn('cross',20);yield turn('ratchet',20);
  yield* inspect([4,50,60],-30,20,25);note('wire-contact-front','Both measuring faces contact the original vertical wire');
  yield* inspect([4,50,60],35,-15,25);note('wire-contact-reverse','Opposite oblique view of the same wire and measuring faces');
  yield* scale();evidence.specimen={...renderer.readMicrometerImage(),step:s.action_index};note('wire-scale','Native sleeve and thimble with the installed wire between the jaws',evidence.specimen);
  evidence.diameter=Number((evidence.specimen.reading-evidence.zero.reading).toFixed(3));
  if(!(evidence.diameter>0))throw Error('No positive zero-corrected micrometer reading');
  yield* station();yield turn('ratchet',-16);yield turn('cross',-20);yield* inspect([77,-44,12],0,35,4.5);note('traverse-mark','Y traverse handwheel and its fixed identification');yield turn('traverse',-20);
  yield* station();note('micrometer-withdrawn','Open micrometer withdrawn; the original wire remains in its tensile clamps');
  yield {action:'front'};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
