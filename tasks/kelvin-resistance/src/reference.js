import {PADS} from './contacts.js';
import {project} from '../shared/stage.js';
import {METER_VIEW,SAMPLE_VIEW} from './geometry.js';

// Private reference: fit only rounded native readings, not material coefficients.
export function createKelvinPolicy(s,stage,view,reading){
 const front={action:'front'},evidence=[],chapters=[];let clock=0;
 function click(action,id,extra={}){
  const p=stage.controlPoint(id,view());if(!p)throw Error('Control is occluded: '+id);
  return {action,...p,...extra};
 }
 function inspect(target){const v=view(),p=project(v,target.target);return {action:'look',horizontal:target.horizontal-v.horizontal,vertical:target.vertical-v.vertical,zoom:target.zoom/v.zoom,focus_x:p.x,focus_y:p.y};}
 function* sampleView(){yield {action:'look',horizontal:-view().horizontal,vertical:85-view().vertical};yield inspect(SAMPLE_VIEW);}
 function* measure(kind){
  yield {action:'wait',seconds:1.6};clock+=1.6;
  // Temperatures are required for the energized rows, not zero-voltage baselines.
  yield* sampleView();yield front;
  yield inspect(METER_VIEW);
  const row={step:s.action_index,kind,time:clock,mode:s.mode,reference:s.reference,...reading()};
  
  evidence.push(row);yield front;return row;
 }
 function* pair(mode,reference){
  if(s.mode!==mode)yield click('press','mode');
  if(s.reference!==reference)yield click('press','reference');
  const range=s.instrument.kind==='analog'&&mode==='4W'?100:300;
  if(s.range!==range)yield click('turn','range',{turns:range===100?-.25:.25});
  if(s.power)yield click('press','power');
  if(s.polarity<0)yield click('press','polarity');
  const z0=yield* measure('zero');yield click('press','power');const p=yield* measure('positive');
  yield click('press','power');const z1=yield* measure('zero');yield click('press','polarity');
  yield click('press','power');const n=yield* measure('negative');yield click('press','power');const z2=yield* measure('zero');
  // Bracket drift by independent open-source voltage readings.
  p.corrected=p.voltage-(z0.voltage+z1.voltage)/2;
  n.corrected=n.voltage-(z1.voltage+z2.voltage)/2;
  return [p,n];
 }
 function predictors([p,n],key){return [p.current-n.current,p.current*(p[key+'TemperatureC']-20)-n.current*(n[key+'TemperatureC']-20)];}
 function voltage([p,n]){return p.corrected-n.corrected;}
 function fit(rows){
  let aa=0,ab=0,bb=0,ay=0,by=0;
  for(const {x:[a,b],y} of rows){aa+=a*a;ab+=a*b;bb+=b*b;ay+=a*y;by+=b*y;}
  if(bb<1e-10&&aa>.01)return [ay/aa,0];
  const det=aa*bb-ab*ab;if(!(det>1e-10))throw Error('Insufficient observed temperature span');
  return [(ay*bb-by*ab)/det,(by*aa-ay*ab)/det];
 }
 function* drive(level){yield click('turn','drive',{turns:-1});yield click('turn','drive',{turns:level/1.45});}
 function* coast(seconds){for(let t=0;t<seconds;t+=2){const dt=Math.min(2,seconds-t);yield {action:'wait',seconds:dt};clock+=dt;}}
 function* placeProbe(id,index){
  yield* sampleView();yield front;yield {action:'look',horizontal:-view().horizontal,vertical:85-view().vertical};
  yield click('pick','probe-'+id);
  const position=s.probes[id].position;yield {action:'move',right:0,down:0,lift:210-position[2],frame:'world'};
  yield {action:'move',right:PADS[index][0]-s.probes[id].position[0],down:PADS[index][1]-s.probes[id].position[1],lift:0,frame:'world'};
  yield {action:'move',right:0,down:0,lift:49.55-s.probes[id].position[2],frame:'world'};yield {action:'release'};yield front;
 }
 function* legacyRun(){
  if(s.manualContacts){yield* placeProbe('plus',1);yield* placeProbe('minus',2);}
  yield* sampleView();chapters.push({source:'native-temperatures',step:s.action_index});yield front;
  // The marked resistor is the sole absolute resistance reference.
  yield* drive(.32);const std=[yield* pair('4W',true)],four=[],two=[];
  for(const level of [.26,.72]){
   yield* drive(level);four.push(yield* pair('4W',false));
  }
  for(const level of [.30,.78]){
   yield* drive(level);two.push(yield* pair('2W',false));
  }
  yield* coast(30);yield* drive(.34);
  // The two observed drive levels already span the two thermal coefficients.
  // Keep the final standard observation to bracket receive-gain drift.
  std.push(yield* pair('4W',true));
  const gain=std.reduce((sum,p)=>sum+voltage(p)/(50*(p[0].current-p[1].current)),0)/std.length;
  const sample=fit(four.map(p=>({x:predictors(p,'sample'),y:voltage(p)/gain})));
  const lead=fit(two.map(p=>{const x=predictors(p,'sample');return {x:predictors(p,'lead'),y:voltage(p)/gain-sample[0]*x[0]-sample[1]*x[1]};}));
  const [R]=sample,[R_leads]=lead;
  s.referenceSummary={chapters,readings:evidence,gain,sample,lead};
  yield {action:'answer',R:Number(R.toFixed(3)),R_leads:Number(R_leads.toFixed(3))};
 }

 // Joint fit of raw observable voltages; calibrated standard identifies gain,
 // measured temperature and commanded elapsed waits identify thermal EMF/drift.
 // No material constants or private offsets enter the fit.
 function jointFit(rows){
  const X=rows.map(r=>{const i=r.current,ts=r.sampleTemperatureC-20,tl=r.leadTemperatureC-20,two=r.mode==='2W',x=!r.reference;return [r.reference?50*i:0,x?i:0,x?i*ts:0,two?i:0,two?i*tl:0,two?0:1,two?1:0,r.time,ts-tl];});
  const Y=rows.map(r=>r.voltage),cols=9,scales=Array.from({length:cols},(_,j)=>Math.sqrt(X.reduce((v,r)=>v+r[j]*r[j],0))||1);
  const A=Array.from({length:cols},(_,j)=>Array.from({length:cols+1},(_,k)=>k===cols?X.reduce((v,r,i)=>v+r[j]*Y[i]/scales[j],0):X.reduce((v,r)=>v+r[j]*r[k]/(scales[j]*scales[k]),0)));
  for(let j=0;j<cols;j++)A[j][j]+=1e-10;
  for(let j=0;j<cols;j++){let best=j;for(let i=j+1;i<cols;i++)if(Math.abs(A[i][j])>Math.abs(A[best][j]))best=i;[A[j],A[best]]=[A[best],A[j]];const d=A[j][j];if(Math.abs(d)<1e-12)throw Error('Insufficient independent observations');for(let k=j;k<=cols;k++)A[j][k]/=d;for(let i=0;i<cols;i++)if(i!==j){const f=A[i][j];for(let k=j;k<=cols;k++)A[i][k]-=f*A[j][k];}}
  return A.map((r,j)=>r[cols]/scales[j]);
 }
 function* compactPair(mode,reference){
  if(s.mode!==mode)yield click('press','mode');if(s.reference!==reference)yield click('press','reference');
  const range=s.instrument.kind==='analog'&&mode==='4W'?100:300;if(s.range!==range)yield click('turn','range',{turns:range===100?-.25:.25});
  if(s.power)yield click('press','power');if(s.polarity<0)yield click('press','polarity');
  yield* measure('zero');yield click('press','power');yield* measure('positive');
  yield click('press','polarity');yield* measure('negative');yield click('press','power');yield* measure('zero');
 }
 function* run(){
  // Coarse analog-only cases keep the previously validated reversal procedure.
  if(s.instrument.kind==='analog'){yield* legacyRun();return;}
  if(s.manualContacts){yield* placeProbe('plus',1);yield* placeProbe('minus',2);}
  yield* sampleView();chapters.push({source:'native-temperatures',step:s.action_index});yield front;
  yield* drive(.32);yield* compactPair('4W',true);
  for(const level of [.26,.72]){yield* drive(level);yield* compactPair('4W',false);}
  for(const level of [.30,.78]){yield* drive(level);yield* compactPair('2W',false);}
  yield* coast(30);yield* drive(.34);yield* compactPair('4W',true);
  const coeff=jointFit(evidence),gain=coeff[0],R=coeff[1]/gain,R_leads=coeff[3]/gain;
  s.referenceSummary={chapters,readings:evidence,gain,observedFit:coeff};
  yield {action:'answer',R:Number(R.toFixed(3)),R_leads:Number(R_leads.toFixed(3))};
 }
 const iterator=run();return {next:()=>iterator.next().value??null};
}
