import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,objectiveView,railView} from './render.js';

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,turnTo,front}=referenceTools(state,renderer,view);
 const length=value=>turnTo('tube',value,()=>state.lengthMM,G.lengthPitch);

 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }

 function* actions() {
  note('overview','在角度标尺上测量双透镜望远镜的放大率',false);
  if(!state.power)yield camera.hit('power','press');
  yield* photo('target','读取目标相邻刻线的角间距',objectiveView(state));
  yield front();
  yield* turnTo('iris',G.apertureMax,()=>state.apertureMM,G.aperturePitch);
  yield* length(state.variant==='kepler'?170:155);
  yield* photo('blurred','观察离焦时目标刻线的宽度',meterView(state));
  yield front();
  let bestLength=state.lengthMM,bestWidth=Infinity;
  const check=()=>{
   const line=state.marks.find(mark=>mark.id===0);
   if(line&&line.sigmaDeg<bestWidth){
    bestWidth=line.sigmaDeg;
    bestLength=state.lengthMM;
   }
  };
  for(let d=G.lengthMin;d<=G.lengthMax;d+=10){
   yield* length(d);
   check();
  }
  const center=bestLength;
  for(let d=Math.max(G.lengthMin,center-9);d<=Math.min(G.lengthMax,center+9);d++){
   yield* length(d);
   check();
  }
  yield* length(bestLength);
  yield* photo('rail','在刻线清晰时读取光具座上的镜间距',railView(state));
  yield front();
  const visible=state.marks.filter(mark=>Math.abs(mark.angleDeg)<G.fieldHalfDeg-.4)
   .sort((a,b)=>a.angleDeg-b.angleDeg);
  if(visible.length<3)throw Error('Insufficient target lines to measure spacing');
  const first=visible[0],last=visible.at(-1);
  const left=nearest(first.angleDeg,.025),right=nearest(last.angleDeg,.025);
  const M=(right-left)/(Math.abs(last.id-first.id)*G.targetStepDeg);
  summary.readings.push({left,right,count:Math.abs(last.id-first.id),length:state.lengthMM});
  yield* photo('focused','从清晰像中读多条刻线的角位置',meterView(state));
  note('result','用视场角间距与目标角间距求得约 '+M.toFixed(2)+' 倍',true,5.5);
  yield {action:'answer',M};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
