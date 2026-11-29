// Author-side readback is restricted to the engraved standard, the vernier and
// the moving needle, quantised to their readable resolutions. No specimen access.
import {referenceTools} from '../shared/bench-metrology.js';
import {MB} from './meter-geometry.js';
import {meterView,standardView,contactView} from './meter-geometry.js';

export function createMeterPolicy(state,renderer,getView,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,getView);
 note('meter-bridge-overview','Sliding Wire Meter Bridge: A fixed standard resistor and movable contact are used to measure Rₓ by balancing the length ratio.',false);
 const requireReading=()=>{
  const r=read();
  if(!r.power||!r.contact||r.traveling)throw Error('Need a stationary, powered wire contact');
  return r;
 };
 function* photo(name,caption,pose){note('meter-bridge-'+name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* measureAt(mm){
  yield front();
  if(state.jockeyDown){yield camera.hit('jockey','press');yield wait(.25);}
  const trim=mm-state.coarseMm;
  if(trim>=MB.fineMinMm&&trim<=MB.fineMaxMm){
   yield* turnTo('fine',trim,()=>state.fineMm,MB.finePitchMm);
  }else{
   yield* turnTo('fine',0,()=>state.fineMm,MB.finePitchMm);
   yield* turnTo('traverse',mm,()=>state.coarseMm,MB.traversePitchMm);
  }
  let n=0;
  do{yield wait(1.2);if(++n>8)throw Error('Carriage did not settle');}while(read().traveling);
  yield camera.hit('jockey','press');yield wait(1.4);
  return requireReading();
 }
 function* actions(){
  yield* photo('standard','Standard resistor label: S = 100.00 Ω; an unknown resistor is connected in the left arm.',standardView());
  yield front();
  if(state.jockeyDown){yield camera.hit('jockey','press');yield wait(.25);}
  if(state.power)yield camera.hit('power','press');
  yield wait(1.5);
  for(let i=0;i<3;i++){
   const ua=read().galvanometerUA;
   if(Math.abs(ua)<.05)break;
   yield camera.hit('zero','turn',-ua/MB.fullScaleUA/MB.zeroPerTurn);yield wait(1.4);
  }
  yield* photo('zero','When the contact is lifted and power is cut off, the mechanical zero position is adjusted; the galvanometer only indicates the current.',meterView());
  yield front();if(!state.power)yield camera.hit('power','press');
  if(!state.protected)yield camera.hit('protect','press');
  let low=MB.travelMinMm,high=MB.travelMaxMm,trial=500,coarse=null;
  for(let i=0;i<12;i++){
   coarse=yield* measureAt(trial);
   if(i===0){
    summary.readings.push({kind:'coarse',...coarse});
    yield* photo('coarse','Protected range. Wire length l = '+(coarse.lengthMm/10).toFixed(2)+' cm, G = '+coarse.galvanometerUA.toFixed(1)+' µA. Move the contact in the direction indicated by the deflection.',meterView());
   }
   if(Math.abs(coarse.galvanometerUA)<=.2)break;
   if(coarse.galvanometerUA>0)high=trial;else low=trial;
   trial=Math.round((low+high)*5)/10;
   if(i===11)throw Error('Could not approach the null in protection range');
  }
  yield front();yield camera.hit('protect','press');yield wait(1.5);
  let balance=requireReading();
  for(let i=0;i<5&&Math.abs(balance.galvanometerUA)>.1;i++){
   if(balance.overload)throw Error('Fine null search requires an in-range indication');
   const first=balance;
   const step=first.lengthMm+1<MB.travelMaxMm?1:-1;
   const second=yield* measureAt(first.lengthMm+step);
   const slope=(second.galvanometerUA-first.galvanometerUA)/(second.lengthMm-first.lengthMm);
   if(!Number.isFinite(slope)||slope<=0)throw Error('No resolved response to a one-millimetre displacement');
   summary.readings.push({kind:'fine-displacement',first,second});
   if(i===0)yield* photo('sensitivity','Direct Sensitivity Range: Move an additional 1 mm, observe the actual current change, then adjust the setting back to zero by a smaller amount.',meterView());
   const next=Math.max(MB.travelMinMm,Math.min(MB.travelMaxMm,Math.round((second.lengthMm-second.galvanometerUA/slope)*10)/10));
   balance=yield* measureAt(next);
  }
  if(Math.abs(balance.galvanometerUA)>.15||balance.overload)throw Error('Unresolved null');
  yield front();
  yield* photo('null','With the contact pressed and power on, the balance current is about '+balance.galvanometerUA.toFixed(1)+' µA.',meterView());
  yield front();
  const l=balance.lengthMm,L=balance.totalLengthMm,S=balance.standardOhm;
  yield* photo('length','Read the vernier. AJ = '+(l/10).toFixed(2)+' cm, JB = '+((L-l)/10).toFixed(2)+' cm. The main scale is marked in centimeters.',contactView(state));
  const R=Number((S*l/(L-l)).toFixed(2));
  summary.readings.push({kind:'balance',...balance,leftCm:l/10,rightCm:(L-l)/10,computedOhm:R});
  note('meter-bridge-result','Rₓ = S × AJ/JB = '+S.toFixed(2)+' × '+(l/10).toFixed(2)+' / '+((L-l)/10).toFixed(2)+' ≈ '+R.toFixed(2)+' Ω.',true,5.5);
  yield {action:'answer',R};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
