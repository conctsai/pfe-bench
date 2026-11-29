import {project} from '../shared/stage.js';
import {TIMES,VOLTS,settings} from './physics.js';
import {KNOBS,SWITCHES} from './geometry.js';
// Author-assisted targeting and pixel-grid readback. L and R are never read.
export function createRlcPolicy(s,renderer,getView,read){
 let phase=0,queue=[],lo=220,hi=1200,iteration=0,measure=null;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function set(id,value){const k=KNOBS[id];let d=(value-s.knobs[k.link??id])/k.rate;while(Math.abs(d)>1e-8){const turns=Math.max(-20,Math.min(20,d));queue.push({kind:'turn',id,turns});d-=turns;}}
 function select(id,value){const values=SWITCHES[id].values,n=(values.indexOf(value)-values.indexOf(s.switches[id])+values.length)%values.length;for(let j=0;j<n;j++)queue.push({kind:'press',id});}
 function inspect(id='screen'){queue.push({kind:'inspect',id},{action:'front'});}
 function frequency(f){set('frequency',Math.round(f*10)/10);queue.push({action:'wait',seconds:.12});}
 return {next(){for(;;){
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='press')return click('press',a.id);if(a.kind==='inspect'){const p=project(getView(),a.id==='source'?[80,-104,55]:[-95,-107,180]);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:(a.id==='source'?7:8)/getView().zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase===0){phase=1;if(!s.power)queue.push({kind:'press',id:'power'});if(!s.output)queue.push({kind:'press',id:'output'});if(!s.running)queue.push({kind:'press',id:'run'});select('mode','TIME');select('trace','DUAL');select('triggerSource','CH1');select('triggerMode','AUTO');select('slope','+');select('coupling1','DC');select('coupling2','DC');select('channel2','SENSE');select('wave','SINE');set('vertical',0);set('horizontal',0);set('variable',1);set('focus',1);set('intensity',.8);set('triggerLevel',0);set('time',4);set('volts1',4);set('volts2',3);set('amplitude',3);set('resistance',0);frequency((lo+hi)/2);inspect();continue;}
  if(phase===1){const r=read();if(!Number.isFinite(r.lag))throw Error('No phase measurement');if(r.lag>0)hi=s.knobs.frequency;else if(r.lag<0)lo=s.knobs.frequency;else {lo=s.knobs.frequency-.25;hi=s.knobs.frequency+.25;}
   if(++iteration<11&&hi-lo>.6){frequency((lo+hi)/2);continue;}phase=2;frequency((lo+hi)/2);inspect();inspect('source');continue;}
  if(phase===2){phase=3;const r=read(),cfg=settings(s);for(const ch of [1,2]){const amp=Math.max(Math.abs(r['ch'+ch].low),Math.abs(r['ch'+ch].high))*(ch===1?cfg.v1:cfg.v2),idx=VOLTS.findIndex(v=>amp/v<=3.6);set('volts'+ch,Math.max(0,idx));}queue.push({action:'wait',seconds:.12});inspect();continue;}
  if(phase===3){phase=4;const r=read(),cfg=settings(s),u1=(r.ch1.high-r.ch1.low)*cfg.v1,u2=(r.ch2.high-r.ch2.low)*cfg.v2,f=Number(s.knobs.frequency.toFixed(1)),C=Number((s.circuit.C*1e6).toFixed(3))*1e-6;measure={L:1/((2*Math.PI*f)**2*C),R:100*(u1/u2-1)-Number(s.knobs.resistance.toFixed(1))};
   select('wave','SQUARE');select('channel2','CAP');set('time',4);set('volts1',4);set('volts2',5);frequency(50);inspect();continue;}
  if(phase===4){phase=5;set('resistance',Math.max(0,2*Math.sqrt(measure.L/s.circuit.C)-measure.R-150));queue.push({action:'wait',seconds:.12});inspect();continue;}
  if(phase===5){phase=6;set('resistance',Math.min(1800,2.8*Math.sqrt(measure.L/s.circuit.C)));queue.push({action:'wait',seconds:.12});inspect();continue;}
  if(phase===6){phase++;return {action:'answer',L:Number(measure.L.toFixed(6)),R:Number(measure.R.toFixed(2))};}return null;
 }}};
}
