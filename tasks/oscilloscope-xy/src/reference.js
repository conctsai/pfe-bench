import {project} from '../shared/stage.js';
import {TIMES,VOLTS,settings} from './physics.js';
import {KNOBS,SWITCHES} from './geometry.js';
import {FREQUENCY_RATIOS} from './banks.js';
import {readXY} from './xy-readback.js';
// Private author policy: observation readback uses the native rendered trace/grid.
// No hidden source parameter is used to select the reported answer.
function commands(s,renderer,getView){
 const queue=[];
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function set(id,value){const k=KNOBS[id],key=k.link??id,delta=(value-s.knobs[key])/k.rate;let remaining=delta;while(Math.abs(remaining)>1e-8){const turns=Math.max(-20,Math.min(20,remaining));queue.push({kind:'turn',id,turns});remaining-=turns;}}
 function press(id){queue.push({kind:'press',id});}
 function select(id,value){const values=SWITCHES[id].values,n=(values.indexOf(value)-values.indexOf(s.switches[id])+values.length)%values.length;for(let j=0;j<n;j++)queue.push({kind:'press',id});}
 function inspect(id='screen'){queue.push({kind:'inspect',id},{action:'wait',seconds:.5},{action:'front'});}
 function next(){
  const a=queue.shift();
  if(a.action)return a;
  if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});
  if(a.kind==='press')return click('press',a.id);
  const source=a.id==='source';
  const p=project(getView(),source?[80,-104,55]:[-95,-107,180]);
  return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:(source?7:8)/getView().zoom,focus_x:p.x,focus_y:p.y};
 }
 return {queue,set,press,select,inspect,next};
}
export function createOscilloscopePolicy(s,renderer,getView,read){
 let phase=0,baseline=0,measurement=null,frequency=null;
 const {queue,set,select,inspect,next}=commands(s,renderer,getView);
 return {next(){for(;;){
  if(queue.length)return next();
  if(phase===0){phase++;if(!s.power)queue.push({kind:'press',id:'power'});if(!s.running)queue.push({kind:'press',id:'run'});select('mode','TIME');select('trace','CH1');select('probe','×1');select('triggerSource','CH1');select('triggerMode','AUTO');select('slope','+');select('coupling1','GND');set('vertical',0);set('horizontal',0);set('variable',1);set('focus',1);set('intensity',.8);set('triggerLevel',0);set('time',7);set('volts1',6);queue.push({action:'wait',seconds:.4});inspect();continue;}
  if(phase===1){phase++;baseline=read().center;select('coupling1','DC');queue.push({action:'wait',seconds:.4});inspect();continue;}
  if(phase===2){phase++;const r=read(),cfg=settings(s);if(!r.period)throw Error('No initial period');frequency=1000/(r.period*cfg.time);const target=.3*1000/frequency,timeIndex=TIMES.reduce((best,v,i)=>Math.abs(Math.log(v/target))<Math.abs(Math.log(TIMES[best]/target))?i:best,0),maxV=Math.max(Math.abs(r.low),Math.abs(r.high))*cfg.v1;let vi=VOLTS.findIndex(v=>maxV/v<=3.5);if(vi<0)vi=VOLTS.length-1;set('time',timeIndex);set('volts1',vi);set('triggerLevel',r.center*cfg.v1);queue.push({action:'wait',seconds:.4});inspect();continue;}
  if(phase===3){phase++;const r=read(),cfg=settings(s);frequency=1000/(r.period*cfg.time);measurement={low:Number(r.low.toFixed(2)),high:Number(r.high.toFixed(2)),center:Number(r.center.toFixed(2)),vdiv:cfg.v1};select('coupling1','GND');queue.push({action:'wait',seconds:.4});inspect();continue;}
  if(phase===4){phase++;baseline=Number(read().center.toFixed(2));select('coupling1','AC');set('frequency',frequency/2);set('volts2',4);set('amplitude',1.6);select('mode','XY');set('phase',.7);queue.push({action:'wait',seconds:.5});inspect();inspect('source');continue;}
  if(phase===5){phase++;const known=Number(s.knobs.frequency.toFixed(1));return {action:'answer',f:Number((2*known).toFixed(1)),Vpp:Number(((measurement.high-measurement.low)*measurement.vdiv).toFixed(3)),offset:Number(((measurement.center-baseline)*measurement.vdiv).toFixed(3))};}return null;
 }}};
}

export function createBankPolicy(s,renderer,getView,world){
 const {queue,set,press,select,inspect,next}=commands(s,renderer,getView);
 const measurements=[],phaseChoices=[.47,1.22,-.64,2.03,-1.35,2.78];
 let group=0,stage='prepare',coarse=null,ratio=null,phaseAttempt=0,clockGain=1;
 const wait=seconds=>queue.push({action:'wait',seconds});
 return {next(){for(;;){
  if(queue.length)return next();
  if(stage==='prepare'){
   if(!s.power)press('power');
   if(!s.running)press('run');
   select('mode','TIME');select('trace','CH1');select('probe','×1');
   select('triggerSource','CH1');select('triggerMode','AUTO');select('slope','+');
   select('coupling1','DC');select('coupling2','DC');
   for(const [id,value]of [['vertical',0],['horizontal',0],['variable',1],['focus',1],['intensity',.84],['triggerLevel',0],['amplitude',1.6]])set(id,value);
   stage='bank';
   continue;
  }
  if(stage==='bank'){
   if(group===3){
    stage='done';
    return {action:'answer',...Object.fromEntries(measurements.map((row,i)=>['f'+(i+1),row.frequency]))};
   }
   for(let i=0;i<(group-s.banks.a+3)%3;i++)press('sourceA');
   for(let i=0;i<(group-s.banks.b+3)%3;i++)press('sourceB');
   select('mode','TIME');select('coupling1','DC');
   set('time',TIMES.indexOf(5));set('volts1',VOLTS.indexOf(5));
   select('trace','CH2');wait(.5);inspect();
   stage='time-datum';
   continue;
  }
  if(stage==='time-datum'){
   const m=world.readback(),cfg=settings(s),counter=Number(s.knobs.frequency.toFixed(1));
   if(!m?.period)throw Error('No independent reference period');
   clockGain=1000/(m.period*cfg.time*counter);
   s.evidence.push({kind:'native-time-datum',periodDivisions:m.period,msPerDiv:cfg.time,counter,clockGain});
   select('trace','CH1');wait(.5);inspect();stage='tune';continue;
  }
  if(stage==='tune'){
   const measured=world.readback();
   if(!measured?.period)throw Error('No period on the TIME trace');
   const cfg=settings(s),observedSource=Number(s.knobs.frequency.toFixed(1));
   coarse=1000/(measured.period*cfg.time*clockGain);
   const observedRatio=coarse/observedSource;
   const distance=([p,q])=>Math.abs(Math.log(observedRatio*q/p));
   ratio=FREQUENCY_RATIOS.reduce((best,pair)=>distance(pair)<distance(best)?pair:best);
   const [p,q]=ratio,target=coarse*q/p;
   // Coarse knob approaches the target. Fine knob uses the updated counter.
   set('frequency',Math.round(target));
   const amplitude=(measured.high-measured.low)*cfg.v1/2;
   set('volts1',VOLTS.findIndex(v=>amplitude/v<=3.25));
   set('volts2',VOLTS.indexOf(.5));
   const window=TIMES.filter(v=>v>=215*q/target).reduce((best,v)=>
    Math.abs(Math.log(v*target/(320*q)))<Math.abs(Math.log(best*target/(320*q)))?v:best);
   const time=TIMES.indexOf(window);
   set('time',time);
   select('mode','XY');select('coupling1','AC');
   s.evidence.push({kind:'time-frequency',bank:group+1,frequency:coarse,msPerDiv:cfg.time,periodDivisions:measured.period});
   phaseAttempt=0;
   stage='fine';
   continue;
  }
  if(stage==='fine'){
   const [p,q]=ratio;
   set('frequencyFine',Number((coarse*q/p).toFixed(1)));
   stage='phase';
   continue;
  }
  if(stage==='phase'){
   if(phaseAttempt>=phaseChoices.length)throw Error('Could not resolve XY tangencies for output '+(group+1));
   set('phase',phaseChoices[phaseAttempt++]);
   wait(.5);inspect();
   stage='read';
   continue;
  }
  if(stage==='read'){
   const reading=readXY(world.traces()[0]);
   if(!reading||reading.top!==ratio[0]||reading.right!==ratio[1]){
    stage='phase';continue;
   }
   const fReference=Number(s.knobs.frequency.toFixed(1));
   const frequency=Number((fReference*reading.top/reading.right).toFixed(2));
   const row={kind:'xy-frequency',step:s.action_index,bank:group+1,...reading,fReference,frequency};
   measurements.push(row);s.evidence.push(row);
   inspect('source');
   group++;stage='bank';
   continue;
  }
  return null;
 }}};
}
