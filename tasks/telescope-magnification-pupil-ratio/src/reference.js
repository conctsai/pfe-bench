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
  note('overview','Measuring the magnification of a double-lens telescope on an angle scale',false);
  if(!state.power)yield camera.hit('power','press');
  yield* photo('target','Reading the angular spacing of adjacent lines on the target',objectiveView(state));
  yield front();
  yield* turnTo('iris',G.apertureMax,()=>state.apertureMM,G.aperturePitch);
  yield* length(state.variant==='kepler'?170:155);
  yield* photo('blurred','Observe the width of the defocused target lines.',meterView(state));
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
  yield* photo('rail','Once the lines are sharp, read the lens spacing on the optical bench.',railView(state));
  yield front();
  const visible=state.marks.filter(mark=>Math.abs(mark.angleDeg)<G.fieldHalfDeg-.4)
   .sort((a,b)=>a.angleDeg-b.angleDeg);
  if(visible.length<3)throw Error('Insufficient target lines to measure spacing');
  const first=visible[0],last=visible.at(-1);
  const left=nearest(first.angleDeg,.025),right=nearest(last.angleDeg,.025);
  const M=(right-left)/(Math.abs(last.id-first.id)*G.targetStepDeg);
  summary.readings.push({left,right,count:Math.abs(last.id-first.id),length:state.lengthMM});
  yield* photo('focused','Determine the angular positions of multiple engraved lines in a clear image.',meterView(state));
  note('result','The angular spacings in the field of view and on the target give a magnification of about '+M.toFixed(2)+'×.',true,5.5);
  yield {action:'answer',M};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
