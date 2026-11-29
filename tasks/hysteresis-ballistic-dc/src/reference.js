import {project} from '../shared/stage.js';
import {VOLTS,settings} from './physics.js';
import {KNOBS,SWITCHES} from './geometry.js';
// Private author: locate visible controls and read actual rendered grid cuts.
// Material parameters, magnetization state and scoring truth are never read.
export function createHysteresisPolicy(s,renderer,getView,read){
 let phase=0,queue=[],demag=0;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function set(id,value){const k=KNOBS[id];let d=(value-s.knobs[k.link??id])/k.rate;while(Math.abs(d)>1e-8){const turns=Math.max(-20,Math.min(20,d));queue.push({kind:'turn',id,turns});d-=turns;}}
 function select(id,value){const v=SWITCHES[id].values,n=(v.indexOf(value)-v.indexOf(s.switches[id])+v.length)%v.length;for(let j=0;j<n;j++)queue.push({kind:'press',id});}
 function inspect(id='screen'){queue.push({kind:'inspect',id},{action:'front'});}
 return {next(){for(;;){
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='press')return click('press',a.id);if(a.kind==='inspect'){const p=project(getView(),a.id==='source'?[80,-104,55]:[-95,-107,180]);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:(a.id==='source'?7:8)/getView().zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase===0){phase=1;if(!s.power)queue.push({kind:'press',id:'power'});if(!s.running)queue.push({kind:'press',id:'run'});select('mode','XY');select('trace','DUAL');select('coupling1','GND');select('coupling2','GND');select('channel2','INT');select('polarity','+');set('vertical',0);set('horizontal',0);set('variable',1);set('focus',1);set('intensity',.8);set('triggerLevel',0);set('volts1',6);set('volts2',2);set('frequency',50);set('resistance',1e6);set('amplitude',.8);queue.push({action:'wait',seconds:.1});inspect();continue;}
  if(phase===1){phase=2;if(!s.output)queue.push({kind:'press',id:'output'});select('coupling1','DC');select('coupling2','DC');queue.push({action:'wait',seconds:2});inspect();continue;}
  if(phase===2){if(demag<15){set('amplitude',.8*.75**(++demag));queue.push({action:'wait',seconds:.08});if(demag===7||demag===15)inspect();continue;}phase=3;set('amplitude',0);queue.push({action:'wait',seconds:2});inspect();continue;}
  if(phase===3){phase=4;set('amplitude',.8);queue.push({action:'wait',seconds:2},{action:'wait',seconds:2});inspect();inspect('source');continue;}
  if(phase===4){phase=5;const r=read();set('vertical',s.knobs.vertical-r.center[1]);set('horizontal',s.knobs.horizontal-r.center[0]);queue.push({action:'wait',seconds:.2});inspect();continue;}
  if(phase===5){phase++;const r=read(),cfg=settings(s);if(r.yAtCenter.length!==2||r.xAtCenter.length!==2)throw Error('No loop intersections');const bx=(r.yAtCenter[1]-r.yAtCenter[0])/2,hx=(r.xAtCenter[1]-r.xAtCenter[0])/2,R=Number((s.knobs.resistance/1000).toFixed(1))*1000;return {action:'answer',Br:Number((bx*cfg.v2*R*1e-6/(200*1e-4)).toFixed(4)),Hc:Number((hx*cfg.v1*200/.2).toFixed(2))};}return null;
 }}};
}
