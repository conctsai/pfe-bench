// Author policy: geometry-assisted targeting, native bubble/plate/timer reads.
// It never reads the hidden mass or uses the force model to synthesize times.
import {project} from '../shared/stage.js';
import {trackPoint,hangerPoint} from './geometry.js';
import {levelReading,inferMass} from './physics.js';
export function createAirtrackPolicy(s,renderer,getView,readings){
 let queue=null,done=false,levelStep=2,measured={};
 const click=(action,id,more={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...more};};
 const inspect=(point,zoom=5,vertical=0)=>({kind:'inspect',point,zoom,vertical});
 const relocate=(id,x)=>[{action:'front'},{kind:'pick',id},{kind:'move',id,x},{action:'release'}];
 return {next(){for(;;){
  if(done)return null;
  if(queue===null){const hp=hangerPoint(s);queue=[inspect(trackPoint(s,[s.x,-1.2,359]),5),{action:'front'},inspect([hp[0],-18.2,hp[2]-5],5),{action:'front'},inspect([746,-122,100.3],5,65),{action:'front'},inspect(trackPoint(s,[160,-76,254]),6,65),{action:'front'},{kind:'level'}];
   for(const [i,x]of [[1,830],[0,350],[1,700]]){queue.push({kind:'turn',id:`gate${i+1}:lock`,turns:-1},...relocate(`gate${i+1}`,x),{kind:'turn',id:`gate${i+1}:lock`,turns:1});}
   queue.push(...relocate('cart',140),{kind:'pick',id:'cart'});if(!s.air)queue.push({kind:'press',id:'air'});if(!s.power)queue.push({kind:'press',id:'power'});queue.push({kind:'press',id:'reset'},{action:'release'},{kind:'run'},inspect([440,-261.3,166],4.5),{kind:'record',name:'t1'});
   if(s.instrument.timer==='counter')queue.push({kind:'turn',id:'selector',turns:.25},{kind:'record',name:'t2'},{kind:'turn',id:'selector',turns:.25},{kind:'record',name:'T'});
  }
  if(!queue.length){done=true;const m=inferMass({...measured,width:Math.round(s.flagWidth*100)/100,hangingMass:Math.round(s.hangingMass*1e5)/1e5,pulleyEquivalent:Math.round(s.pulleyEquivalent*1e6)/1e6});return {action:'answer',m:Number(m.toFixed(5))};}
  const q=queue[0];
  if(q.kind==='level'){const bubble=levelReading(s);if(Math.abs(bubble)<.25){queue.shift();queue.unshift(inspect(trackPoint(s,[160,-76,254]),6,65),{action:'front'});continue;}const turns=-Math.sign(bubble)*levelStep;levelStep/=2;if(levelStep<.0001)throw Error('Leveling failed');return click('turn','level',{turns});}
  if(q.kind==='move'){const x=q.id==='cart'?s.x:s.gates[Number(q.id.at(-1))-1],dx=q.x-x;if(Math.abs(dx)<.02){queue.shift();continue;}return {action:'move',right:Math.max(-240,Math.min(240,dx)),down:0,lift:0,frame:'world'};}
  if(q.kind==='run'){const r=readings();if(r.t1!==null&&r.t2!==null&&r.T!==null){queue.shift();continue;}if(s.time>15)throw Error('Optical timing not obtained');return {action:'wait',seconds:.05};}
  queue.shift();if(q.action)return q;if(['pick','press','turn'].includes(q.kind))return click(q.kind,q.id,q.kind==='turn'?{turns:q.turns}:{});
  if(q.kind==='inspect'){const point=typeof q.point==='function'?q.point():q.point,p=project(getView(),point),view=getView();return {action:'look',horizontal:-view.horizontal,vertical:q.vertical-view.vertical,zoom:q.zoom/view.zoom,focus_x:p.x,focus_y:p.y};}
  if(q.kind==='record'){const r=readings();if(s.instrument.timer==='dual')measured={t1:r.t1,t2:r.t2,T:r.T};else measured[q.name]=r[q.name];}
 }}};
}
