import {project} from '../shared/stage.js';
import {COARSE_PITCH,DOUBLET_CENTER_NM,positionWindow,positionReading,powerReading,estimateWavelength} from '../michelson/physics.js';
import {squaredContrast,estimateSeparation} from './doublet-analysis.js';

const START=-1.2,STEP=.04,COUNT=61;

// Author-only control targeting and framing. The estimate uses the same 8-bit
// texture rendered on the screen and the same quantization as the readout.
export function createDoubletPolicy(s,renderer,getView){
 const queue=[],samples=[];
 let phase='setup',estimate=null,center=null;const wavelengthSamples=[];
 const front=()=>queue.push({action:'front'});
 const inspect=(point,zoom,horizontal=0,vertical=5)=>{
  front();
  queue.push({kind:'inspect',point,zoom,horizontal,vertical});
 };
 const turn=(id,turns)=>queue.push({kind:'turn',id,turns});
 function coarseTo(x){
  let turns=(x-s.coarse)/COARSE_PITCH;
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
   const a=queue.shift();
   if(a.action)return a;
   if(a.kind==='inspect'){
    const v=getView(),p=project(v,a.point);
    return {action:'look',horizontal:a.horizontal-v.horizontal,vertical:a.vertical-v.vertical,zoom:a.zoom/v.zoom,focus_x:p.x,focus_y:p.y};
   }
   const point=renderer.controlPoint(a.id,getView());
   if(!point)throw Error('Occluded control '+a.id);
   return {action:'turn',...point,turns:a.turns};
  }

  if(phase==='setup'){
   inspect([218,-34,180],10);
   front();
   queue.push({action:'look',horizontal:35});
   for(const [arm,u] of [['fixed',0],['moving',.0005]]){
    const a=s.arms[arm];
    turn(arm+':u',(u-a.tiltU)*1000);
    turn(arm+':v',-a.tiltV*1000);
   }
   inspect(screen(),8);
   front();
   coarseTo(START);
   phase='scan';
   continue;
  }
  if(phase==='scan'){
   samples.push({step:s.action_index,position:positionWindow(s),contrast:squaredContrast(renderer.screenRaster())});
   if(samples.length<COUNT){
    turn('drive:coarse',STEP/COARSE_PITCH);
    continue;
   }
   estimate=estimateSeparation(samples,DOUBLET_CENTER_NM);
   const low=samples.reduce((a,b)=>a.contrast<b.contrast?a:b);
   const high=samples.reduce((a,b)=>a.contrast>b.contrast?a:b);
   s.evidence.push({source:'screen-raster-and-position-window',samples,estimate,low,high});
   phase='low';
  }
  if(phase==='low'||phase==='high'){
   const target=phase==='low'?s.evidence.at(-1).low:s.evidence.at(-1).high;
   coarseTo(START+STEP*samples.indexOf(target));
   inspect(screen(),8);
   front();
   phase=phase==='low'?'high':'fine-setup';
   continue;
  }
  if(phase==='fine-setup'){turn('drive:fine',-20);turn('drive:fine',-20);turn('drive:fine',1);queue.push({action:'wait',seconds:.4});phase='fine-scan';continue;}
  if(phase==='fine-scan'){wavelengthSamples.push({position:positionReading(s),power:powerReading(s)});if(wavelengthSamples.length<61){turn('drive:fine',.01);queue.push({action:'wait',seconds:.4});continue;}center=estimateWavelength(wavelengthSamples).wavelengthNm;estimate=estimateSeparation(samples,center);s.evidence.push({source:'raw-photometer-fringe-period',wavelengthSamples,measuredCenterNm:center});phase='finish';}
  if(phase==='finish'){
   inspect([870,-51.4,115],10);
   phase='answer';
   continue;
  }
  if(phase==='answer'){
   phase='done';
   return {action:'answer',delta:Number(estimate.delta.toFixed(5))};
  }
  return null;
 }}};
}
