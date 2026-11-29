import {referenceTools} from '../shared/bench-metrology.js';
import {KNOBS,SWITCHES,CURSOR} from './geometry.js';
import {TIMES,VOLTS} from './physics.js';

// Pixel-based placement aid + manual native cursor readings. Pixel features
// guide public turns only; every number entering the reduction is a displayed
// encoder position, labeled scale, or source-counter reading.
export function createCapacitorPolicy(state,renderer,getView,readPixels){
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,getView);
 const scope=()=>renderer.readPanel('scope'),source=()=>renderer.readPanel('source'),control=id=>renderer.readControl(id),ranges={},detents={};let lastFrequency=null;
 const poses={screen:{point:[-95,-107,173],zoom:7.5},adapter:{point:[245,-104,63],zoom:5.5},source:{point:[80,-104,55],zoom:7},board:{point:[-92,-103,47],zoom:7}};
 function* photo(name,caption,which='screen'){
  const p=poses[which];note(name,caption);yield camera.lookAt(p.point,0,0,p.zoom);
 }
 function* select(id,value){
  for(let j=0;control(id)!==value;j++){
   if(j>=SWITCHES[id].values.length)throw Error('Selector did not advance: '+id);
   yield camera.hit(id,'press');
  }
 }
 function* turns(id,value){
  while(Math.abs(value)>1e-8){const t=Math.max(-20,Math.min(20,value));yield camera.hit(id,'turn',t);value-=t;}
 }
 function* home(id,value){
  const k=KNOBS[id],lo=k.min??0,hi=k.max;
  if(id==='frequency'){yield* photo('frequency-before','Read the visible source counter before adjusting frequency.','source');lastFrequency=source().frequency;yield front();yield* turns(id,(value-lastFrequency)/k.rate);return;}
  if(value===hi){yield* turns(id,Math.max(20,(hi-lo)/k.rate+1));return;}
  yield* turns(id,-Math.max(20,(hi-lo)/k.rate+1));if(value!==lo)yield* turns(id,(value-lo)/k.rate);
 }
 function* detent(id,value){
  const values=id==='time'?TIMES:VOLTS;
  // Establish an actual detent stop once, then retain only commanded history.
  // Offscreen scale values are never queried. Each result uses the subsequent
  // visibly read scale, rather than this control bookkeeping.
  if(detents[id]===undefined){yield* turns(id,-20);detents[id]=values[0];}
  yield* turns(id,(values.indexOf(value)-values.indexOf(detents[id]))/KNOBS[id].rate);detents[id]=value;
 }
 function visibleFeatures(){
  const r=readPixels();if(!r.ch1||!r.ch2)throw Error('Both colored traces must be visible');return r;
 }
 function* alignPair(axis,targets,name,caption){
  // The current raw positions are read in the full measuring close-up.
  const before=scope().cursor;if(before.axis!==axis)throw Error('Wrong cursor axis');
  yield front();yield* turns('focus',(targets[0]-before.a)/CURSOR.pitch);yield* turns('intensity',(targets[1]-before.b)/CURSOR.pitch);
  yield* photo(name,caption);
  const p=scope(),c=p.cursor;
  if(c.axis!==axis||Math.abs(c.a-targets[0])>.011||Math.abs(c.b-targets[1])>.011)throw Error('Manual cursor did not reach the observed feature');
  const reading={step:state.action_index,axis,a:c.a,b:c.b,time:p.time,v1:p.v1,v2:p.v2,route:p.acquisition.link,point:p.acquisition.point};
  summary.readings.push(reading);return reading;
 }
 function zeroPair(r){
  const a=r.ch1.zeroFalling,b=r.ch2.zeroFalling,c=r.ch2.zeroRising;
  if(!a.length||(!b.length&&!c.length))return null;
  return {targets:[a[0],b.length?b[0]:c[0]],opposite:!b.length};
 }
 function* amplitude(kind,point,time){
  yield* select('channel2',point);yield* select('cursor','Y');yield* detent('time',time);
  yield* detent('volts2',kind!=='MEAS'?.5:ranges[point]??.2);yield wait(.12);
  yield* photo('span-view-'+kind+'-'+point,kind+' / '+point+': complete-cycle dual trace, native voltage/time settings and Y-cursor encoder readout.');
  let r;
  for(let trial=0;trial<7;trial++){
   r=visibleFeatures();const p=scope();if(r.ch1.clipped)throw Error('INPUT is clipped');let wanted=p.v2;
   if(r.ch2.clipped)wanted=VOLTS[Math.min(VOLTS.length-1,VOLTS.indexOf(p.v2)+1)];
   else if(kind==='MEAS'&&ranges[point]===undefined){const approx=(r.ch2.high-r.ch2.low)*p.v2/2;wanted=VOLTS.find(v=>approx/v<=2.8)??VOLTS.at(-1);}
   if(kind==='MEAS')ranges[point]=wanted;
   if(wanted===p.v2){if(r.ch2.clipped)throw Error('No usable range');break;}
   yield front();yield* detent('volts2',wanted);yield wait(.12);
   yield* photo('range-'+point,kind+' / '+point+': manually chosen range; all scales remain visible beside the complete graticule.');
  }
  if(Math.abs(r.ch1.high+r.ch1.low)>.04||Math.abs(r.ch2.high+r.ch2.low)>.04)throw Error('The full-cycle centers are not on the electrical zero graticule');
  const reading=yield* alignPair('Y',[r.ch2.high,r.ch2.low],'span-read-'+kind+'-'+point,kind+' / '+point+': Y cursor A brackets the amber crest and B the trough. Read the raw A/B positions and CH2 V/div.');
  const span=(reading.a-reading.b)*reading.v2;if(!(span>0))throw Error('No positive native span');
  yield front();return {span,reading};
 }
 function* timing(kind,point,f){
  yield* select('cursor','X');yield* detent('time',.02);yield wait(.12);
  yield* photo('time-view-'+kind+'-'+point,kind+' / '+point+': expanded acquisition with native timebase, both V/div settings and X cursors.');
  let pair=zeroPair(visibleFeatures()),shifted=false;
  if(!pair){
   yield front();yield* home('triggerLevel',.5);yield wait(.12);
   yield* photo('time-window-'+point,kind+' / '+point+': shifted trigger brings the zero crossings into the expanded acquisition.');
   pair=zeroPair(visibleFeatures());shifted=true;
  }
  if(!pair)throw Error('No visible zero-crossing pair');
  const reading=yield* alignPair('X',pair.targets,'time-read-'+kind+'-'+point,kind+' / '+point+': X cursor A marks the green falling zero; B marks the amber '+(pair.opposite?'rising':'falling')+' zero. Read both encoder positions.');
  let phase=-2*Math.PI*f*reading.time*.001*(reading.b-reading.a)+(pair.opposite?Math.PI:0);
  while(phase>Math.PI)phase-=2*Math.PI;while(phase< -Math.PI)phase+=2*Math.PI;
  yield front();if(shifted)yield* home('triggerLevel',.1);return {phase,reading,opposite:pair.opposite};
 }
 function* transfer(kind,point,f){
  const a=yield* amplitude(kind,point,.05),t=yield* timing(kind,point,f);
  return {span:a.span,phase:t.phase,amplitude:a.reading,timing:t.reading};
 }
 function* actions(){
  note('overview','Dual-trace acquisition with manual native cursors and separately checkable pickup input arms.',false);
  yield* photo('adapter','Input-arm adapter terminals and connection selector.','adapter');yield front();
  if(control('power')==='OFF')yield camera.hit('power','press');if(control('output')==='OFF')yield camera.hit('output','press');if(control('run')==='STOP')yield camera.hit('run','press');
  for(const [id,value]of Object.entries({cursor:'OFF',mode:'TIME',trace:'DUAL',triggerSource:'CH1',triggerMode:'NORMAL',slope:'−',coupling1:'DC',coupling2:'DC',wave:'SINE'}))yield* select(id,value);
  for(const [id,value]of Object.entries({vertical:0,horizontal:0,variable:1,focus:1,intensity:.8,triggerLevel:.1,frequency:2500,amplitude:1.5,resistance:0}))yield* home(id,value);
  yield* detent('volts1',.5);yield* select('calibration','REF');
  yield* photo('cal-counter','Source counter for same-frequency input-arm and specimen acquisitions.','source');const f=source().frequency;lastFrequency=f;yield front();
  const kS=yield* transfer('REF','SENSE',f),kC=yield* transfer('REF','CAP',f);
  yield* select('calibration','NEG');
  const nC=yield* transfer('NEG','CAP',f),w0=2*Math.PI*f;
  // Measure complex channel ratios at the exact specimen frequency.
  // The reference assumes no RC law and uses no hidden arm parameters.
  const gainRatio=kC.span/kS.span, phaseRatio=kC.phase-kS.phase;
  const minusRatio=nC.span/kC.span, minusPhase=nC.phase-kC.phase;
  yield* select('calibration','MEAS');yield* home('amplitude',Math.min(5,KNOBS.amplitude.max));yield* detent('volts1',2);
  yield* photo('shunt','Tray marking: capacitor X and the fixed 100.0 ohm current shunt.','board');yield front();
  const samples=[];
  for(const frequency of [2500,2500,2500]){
   yield* turns('frequency',(frequency-lastFrequency)/KNOBS.frequency.rate);
   yield* photo('counter-'+frequency,'Source counter for this specimen acquisition.','source');const fm=source().frequency;lastFrequency=fm;yield front();
   const sense=yield* transfer('MEAS','SENSE',fm),cap=yield* transfer('MEAS','CAP',fm),w=2*Math.PI*fm;
   // Within each unchanged-source group CH1 spans cancel; every phase still
   // uses its displayed trace. No hidden arm/circuit parameter enters here.
   const qm=(cap.span/sense.span)/gainRatio,qp=cap.phase-sense.phase-phaseRatio;
   const nm=minusRatio,np=minusPhase;
   const Q=[qm*Math.cos(qp),qm*Math.sin(qp)],N=[nm*Math.cos(np),nm*Math.sin(np)];
   const re=100*(Q[0]-1-N[0]),im=100*(Q[1]-N[1]),x=1/w;
   samples.push({f:fm,sense,cap,Q,N,re,im,x,C:-x/im,ESR:re});
  }
  const ESR=samples.reduce((sum,p)=>sum+p.re,0)/samples.length;
  const C=-samples.reduce((sum,p)=>sum+p.x*p.x,0)/samples.reduce((sum,p)=>sum+p.x*p.im,0);
  if(!Number.isFinite(C)||C<=0||!Number.isFinite(ESR)||ESR<=0)throw Error('Invalid reduction from native cursor readings');
  summary.fit={samples,C,ESR};summary.reduction={f,kS,kC,nC,gainRatio,phaseRatio,minusRatio,minusPhase,samples,C,ESR};
  note('result','Completed native cursor readings with the same connected module and independently observed input-arm calibration.');
  yield {action:'answer',C:Number(C.toPrecision(7)),ESR:Number(ESR.toFixed(3))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
