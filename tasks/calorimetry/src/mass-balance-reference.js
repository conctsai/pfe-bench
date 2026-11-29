// Public-action mass observation. Only rounded native scales are calculation
// inputs; drawing coordinates below are solely for views and safe handling.
import {BALANCE as B} from './mass-balance.js';

export function* measureSpecimenMass({camera,front,note,readDisplay,moveTo,summary,holderMass,checkView}) {
 const controls=[47,99,28],rulers=[B.pivot[0]+B.zeroOffset+60,148,68];
 function* view(point,vertical,zoom,horizontal=0){
  yield front();yield {action:'look',horizontal:-12,vertical:45};
  yield camera.lookAt(point,horizontal,vertical,Math.min(12,zoom));
  if(zoom>12)yield camera.lookAt(point,horizontal,vertical,zoom);
 }
 function* riders(){yield* view(rulers,76,6.3);checkView('coarse');checkView('fine');const r=readDisplay().balance;return {coarse:r.coarse,fine:r.fine};}
 function* pointer(){yield* view(B.scaleFace,15,24,-30);checkView('pointer');const r=readDisplay().balance;return {residual:r.residual,stop:r.stop};}
 function direction(){
  // In the control view only the endpoint/sign is used for feedback, not a
  // tenths-of-a-gram reading. The final numeric residual is read close up.
  checkView('pointer');const r=readDisplay().balance;return {sign:r.direction,stop:r.stop};
 }
 yield* view(controls,42,5.7);
 note('mass-nameplate','机械游码天平铭牌与粗、细进给旋钮：量程及分度均为质量标度。',false,4);
 yield front();yield camera.hit('specimen','pick');
 yield* moveTo([null,null,150]);yield* moveTo([B.pivot[0]-B.arm,B.pivot[1],150]);yield {action:'release'};
 yield front();note('mass-pan-contact','同一试样 X 连同悬柄落在天平秤盘上；平行连杆保持承载盘水平。');
 yield camera.lookAt([B.pivot[0]-B.arm,B.pivot[1],100],0,48,6);
 const initial=yield* riders();yield* view(controls,42,5.7);
 if(initial.fine!==0)yield camera.hit('massFine','turn',-initial.fine);
 let lo=0,hi=20,commanded=initial.coarse/10,bracketed=false;
 for(let n=0;n<6;n++){
  const mid=Math.floor((lo+hi)/2);
  if(mid!==commanded)yield camera.hit('massCoarse','turn',mid-commanded);
  commanded=mid;const p=direction();
  if(!p.stop){bracketed=true;break;}
  if(p.sign>0)lo=mid;else hi=mid;
  if(hi-lo<=1){
   if(lo!==commanded)yield camera.hit('massCoarse','turn',lo-commanded);
   yield camera.hit('massFine','turn',5);bracketed=!direction().stop;break;
  }
 }
 if(!bracketed)throw Error('Poise balance needs another observable bracket');
 // Commanded positions are NOT used in the calculation: both physical riders
 // and the calibrated remaining deflection are independently read again.
 const r=yield* riders();note('mass-riders','粗游码与细游码的原生质量刻线及实物指针。',false,4);
 const p=yield* pointer();if(p.stop)throw Error('Residual at a stop is not a numeric weighing');
 const gross=(r.coarse+r.fine+p.residual)/1000,mass=gross-holderMass;
 summary.readings.push({kind:'poise balance',...r,...p,gross,holderMass,mass});
 note('mass-residual','天平固定标尺上的实际余差指示；这是游码平衡后的剩余载荷，不是金属比热读数。',false,4);
 return {mass,massUncertainty:.00018};
}
