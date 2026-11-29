import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,coilView,sampleView} from './render.js';

function fit(samples,variant) {
 const n=samples.length;
 const sumR=samples.reduce((acc,point)=>acc+point.R,0);
 let best=null;
 for(let centerIndex=-10;centerIndex<=10;centerIndex++)for(let width=64;width<=168;width++){
  const center=centerIndex*.05,Bs=width*.05;
  let sumX=0,sumXX=0,sumXR=0;
  const shapes=samples.map(point=>{
   const m=Math.max(-1,Math.min(1,(point.B-center)/Bs));
   const x=variant==='spin-valve'?(1-m)/2:1-m*m;
   sumX+=x;sumXX+=x*x;sumXR+=x*point.R;
   return x;
  });
  const change=(n*sumXR-sumX*sumR)/(n*sumXX-sumX*sumX);
  const base=(sumR-change*sumX)/n;
  const error=samples.reduce((acc,point,i)=>acc+(point.R-base-change*shapes[i])**2,0);
  if(Number.isFinite(error)&&(!best||error<best.error))best={error,Bs,MR:100*change/base};
 }
 if(!best)throw Error('No usable saturation fit from native points');
 return best;
}

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setCurrent=amps=>turnTo('current',amps,()=>state.setA,G.currentPitch);

 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }

 function* actions() {
  note('overview','扫描磁场并从四端读数测定巨磁电阻特性',false);
  yield* photo('coil','查看励磁线圈和磁场传感器',coilView(state));
  yield front();
  const samplePose=sampleView(state);
  yield camera.lookAt(samplePose.target,90,2,samplePose.zoom);
  yield* photo('sample','查看被测样品和四端电阻接线',samplePose);
  yield front();
  if(!state.senseOn)yield camera.hit('sense','press');
  if(!state.fieldOn)yield camera.hit('field','press');
  const samples=[];
  for(let k=-10;k<=10;k++){
   yield* setCurrent(k*.15);
   yield wait(1.6);
   const B=nearest(state.fieldMT,.01);
   const voltage=nearest(state.sampleMV,.01);
   samples.push({B,R:voltage/G.senseMA,voltage});
   if(k===-10||k===0||k===10){
    const name=k===-10?'negative':k===0?'center':'positive';
    yield* photo(name,'读取磁场 '+B.toFixed(2)+' mT 与样品电压 '+voltage.toFixed(2)+' mV',meterView(state));
    yield front();
   }
  }
  summary.readings.push(...samples);
  const {MR,Bs}=fit(samples,state.variant);
  note('result','拟合得到磁阻变化率 '+MR.toFixed(2)+'%，饱和磁场 '+Bs.toFixed(2)+' mT',true,5.5);
  yield {action:'answer',MR,Bs};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
