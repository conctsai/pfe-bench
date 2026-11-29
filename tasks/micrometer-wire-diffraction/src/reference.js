// Author policy: private geometry is used for placement, never as the answer.
// The reported diameter is calculated from the instrument's two actual readings.
import {project} from '../shared/stage.js';
export function createMicrometerPolicy(s,renderer,getView,read){
 let phase=0,queue=[],zero=0;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 const turn=(id,turns)=>({kind:'turn',id,turns});
 const move=(right=0,down=0,lift=0)=>({action:'move',right,down,lift,frame:'world'});
 function inspect(){queue.push({kind:'inspect'},{action:'wait',seconds:1.5},{action:'front'});}
 return {next(){for(;;){
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='pick'||a.kind==='press')return click(a.kind,a.id);if(a.kind==='contact'){const p=project(getView(),[0,0,60]);return {action:'look',horizontal:-35-getView().horizontal,vertical:25-getView().vertical,zoom:22/getView().zoom,focus_x:p.x,focus_y:p.y};}if(a.kind==='inspect'){const p=project(getView(),s.instrument.kind==='digital'?[30,-20.1,63]:[45+s.opening+s.zeroError,-6.6,60]);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:35/getView().zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase===0){phase++;if(s.locked)queue.push(turn('lock',-.25));queue.push(turn('ratchet',20),turn('ratchet',20),turn('ratchet',20));inspect();continue;}
  if(phase===1){phase++;zero=read();if(s.instrument.kind==='digital'){queue.push({kind:'press',id:'zero'});zero=0;}queue.push(turn('ratchet',-20),turn('ratchet',-10),turn('support',(60-s.diameter/2-.001-s.supportTop)/2),{kind:'pick',id:'wire'});continue;}
  if(phase===2){phase++;queue.push({action:'rotate',pitch:-s.pose.pitch,yaw:-s.pose.yaw,roll:-s.pose.roll});for(let z=s.pose.z;z<70;z+=10)queue.push(move(0,0,Math.min(10,70-z)));queue.push(move(8-s.pose.x,-s.pose.y,0),move(0,0,-10),{action:'release'},{action:'wait',seconds:.7},turn('ratchet',20),turn('ratchet',20),turn('ratchet',2),{kind:'contact'},{action:'wait',seconds:1},{action:'front'});inspect();continue;}
  if(phase===3){phase++;return {action:'answer',D:Number((read()-zero).toFixed(3))};}return null;
 }}};
}
