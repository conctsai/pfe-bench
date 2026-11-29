import {project} from '../shared/stage.js';
import {AXIS,DISPLAY} from './geometry.js';
import {KNOB_RATE,VOLTS} from './scope.js';
import {magnitude,measureLoaded,loadedMutual} from './measurement.js';

export function createMutualPolicy(s,renderer,getView){
 const queue=[],answers={};
 let phase='initial',attempts=0,first=null;
 const front=()=>queue.push({action:'front'});
 const turn=(id,turns)=>queue.push({kind:'turn',id,turns});
 const press=id=>queue.push({kind:'press',id});
 const wait=seconds=>queue.push({action:'wait',seconds});
 const inspect=(point,zoom,horizontal=0,vertical=7)=>queue.push({kind:'inspect',point,zoom,horizontal,vertical});
 function targetStop(near){
  front();
  turn('spacing',near?-20:20);
  inspect([AXIS.x+45,13,37],3.7,27,26);
  front();
  press('output');
  wait(.09);
  inspect([DISPLAY[0]+20,...DISPLAY.slice(1)],5.1);
 }
 function calibrate(){
  const frame=renderer.waveforms();
  for(const line of frame.lines){
   const {clipped,peak}=magnitude(line);
   const old=VOLTS.indexOf(frame.scale[line.key]);
   if(clipped){
    if(old===VOLTS.length-1)throw Error('No un-clipped scope range');
    turn(line.key,1/KNOB_RATE);
   }else if(peak<.6&&old>0){
    turn(line.key,-1/KNOB_RATE);
   }
  }
  return queue.length>0;
 }
 return {next(){for(;;){
  if(queue.length){
   const a=queue.shift();
   if(a.action)return a;
   const view=getView();
   if(a.kind==='inspect'){
    const p=project(view,a.point);
    return {action:'look',horizontal:a.horizontal-view.horizontal,vertical:a.vertical-view.vertical,zoom:a.zoom/view.zoom,focus_x:p.x,focus_y:p.y};
   }
   const point=renderer.controlPoint(a.id,view);
   if(!point)throw Error('Occluded control '+a.id);
   return a.kind==='turn'?{action:'turn',...point,turns:a.turns}:{action:'press',...point};
  }
  if(phase==='initial'){
   front();
   if(!s.power)press('power');
   if(s.output){press('output');wait(.03);}
   inspect([610,-87,21.6],8,25,52);
   front();
   turn('time',.2);
   turn('burden',-20);
   targetStop(true);
   phase='A0';
   continue;
  }
  if(['A0','A1','B0','B1'].includes(phase)){
   if(calibrate()){
    if(++attempts>16)throw Error('Unable to adjust scope range');
    continue;
   }
   if(s.instrument.kind==='digital'&&s.running){
    press('run');
    continue;
   }
   const measurement=measureLoaded(renderer.waveforms(),s.shunt);
   s.evidence.push({source:'displayed-scope-polylines',position:phase,step:s.action_index,shuntOhms:s.shunt,...measurement});
   if(phase.endsWith('0')){first=measurement;front();turn('burden',.25);wait(.09);inspect([DISPLAY[0]+20,...DISPLAY.slice(1)],5.1);phase=phase[0]+'1';attempts=0;continue;}
   answers[phase[0]]=Number(loadedMutual(first,measurement,10,33).toFixed(6));
   if(phase==='A1'){
    front();
    if(!s.running)press('run');
    press('output');
    wait(.03);
    turn('burden',-.25);
    targetStop(false);
    phase='B0';
    attempts=0;
    continue;
   }
   phase='done';s.referenceSummary={readings:s.evidence,calculation:answers};
   return {action:'answer',...answers};
  }
  return null;
 }}};
}
