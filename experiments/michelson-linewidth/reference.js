import {project} from '../shared/stage.js';
import {COARSE_PITCH,positionWindow} from '../michelson/physics.js';
import {CENTER_NM} from './coherence.js';
import {contrastImage,estimateLinewidth} from './analysis.js';

const START=-9.7,STEP=.2,COUNT=41;

export function createLinewidthPolicy(s,renderer,getView){
 const queue=[],samples=[];
 let phase='setup',estimate=null;
 const front=()=>queue.push({action:'front'});
 const inspect=(point,zoom,horizontal=0,vertical=5)=>{
  front();
  queue.push({kind:'inspect',point,zoom,horizontal,vertical});
 };
 const turn=(id,turns)=>queue.push({kind:'turn',id,turns});
 function coarseTo(target){
  let turns=(target-s.coarse)/COARSE_PITCH;
  while(Math.abs(turns)>20){
   const chunk=Math.sign(turns)*20;
   turn('drive:coarse',chunk);
   turns-=chunk;
  }
  if(Math.abs(turns)>1e-9)turn('drive:coarse',turns);
 }
 const screen=()=>[600,-s.screenDistance-3,180];

 return {next(){for(;;){
  if(queue.length){
   const action=queue.shift();
   if(action.action)return action;
   const view=getView();
   if(action.kind==='inspect'){
    const p=project(view,action.point);
    return {action:'look',horizontal:action.horizontal-view.horizontal,vertical:action.vertical-view.vertical,zoom:action.zoom/view.zoom,focus_x:p.x,focus_y:p.y};
   }
   const p=renderer.controlPoint(action.id,view);
   if(!p)throw Error('Occluded control '+action.id);
   return {action:'turn',...p,turns:action.turns};
  }
  if(phase==='setup'){
   inspect([218,-34.05,180],10);
   front();
   queue.push({action:'look',horizontal:35});
   // Only the author uses state for alignment and pointing at controls.
   for(const [arm,tilt] of [['fixed',0],['moving',.0005]]){
    const a=s.arms[arm];
    turn(arm+':u',(tilt-a.tiltU)*1000);
    turn(arm+':v',-a.tiltV*1000);
   }
   front();
   coarseTo(START);
   inspect(screen(),8);
   front();
   phase='scan';
   continue;
  }
  if(phase==='scan'){
   samples.push({step:s.action_index,position:positionWindow(s),contrast:contrastImage(renderer.screenRaster())});
   if(samples.length<COUNT){
    turn('drive:coarse',STEP/COARSE_PITCH);
    continue;
   }
   estimate=estimateLinewidth(samples,s.instrument.profile,CENTER_NM);
   s.evidence.push({source:'screen-raster-and-position-window',profile:s.instrument.profile,samples,estimate});
   inspect(screen(),8);
   inspect([870,-51.4,115],10);
   phase='answer';
   continue;
  }
  if(phase==='answer'){
   phase='done';
   return {action:'answer',width:Number(estimate.widthNm.toFixed(6))};
  }
  return null;
 }}};
}
