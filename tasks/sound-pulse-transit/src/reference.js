import {project} from '../shared/stage.js';
import {KNOBS,FORMS,VOLT} from './geometry.js';
import {TAU} from './physics.js';
// State-assisted author policy. Answers use only native displacement readings,
// acquired voltages plotted on the scope, and the generator's own display.
export function createSoundPolicy(s,renderer,getView,world){
 let phase=0,queue=[],tuneIndex=0,best={amplitude:-1,frequency:35000},rows=[],scan=0,result=null,finalPosition=0,method=null;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function turn(id,turns){let rest=turns;while(Math.abs(rest)>1e-8){const n=Math.max(-20,Math.min(20,rest));queue.push({kind:'turn',id,turns:n});rest-=n;}}
 function set(id,value){turn(id,(value-s.knobs[id])/KNOBS[id].rate);}
 function inspect(id){queue.push({kind:'inspect',id},{action:'wait',seconds:.12},{action:'front'});}
 const reading=()=>({x:world.reading(),...world.readback()});
 function compute(){const peaks=[],cross=[];let unwrapped=rows[0].phase,threshold=Math.floor(unwrapped/TAU)*TAU;
  for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i],delta=((b.phase-a.phase+3*Math.PI)%TAU)-Math.PI,next=unwrapped+delta;if(next<=threshold){cross.push(a.x+(b.x-a.x)*(threshold-unwrapped)/(next-unwrapped));threshold-=TAU;}unwrapped=next;if(i>1){const l=rows[i-2],m=a,r=b;if(m.amplitude>l.amplitude&&m.amplitude>r.amplitude){const d=.5*(l.amplitude-r.amplitude)/(l.amplitude-2*m.amplitude+r.amplitude);peaks.push(m.x+d*(r.x-l.x)/2);}}}
  method=s.instrument.kind==='mechanical'&&peaks.length>=3?'amplitude maxima':'same-slope XY lines';const points=method==='amplitude maxima'?peaks:cross;if(points.length<3)throw Error('Insufficient resolved fringes');const f=Number(s.knobs.frequency.toFixed(0)),multiple=method==='amplitude maxima'?2:1;result=Number((multiple*f*(points.at(-1)-points[0])/(points.length-1)/1000).toFixed(2));finalPosition=points.at(-2);s.referenceSummary={method,positions:points,frequency:f,samples:rows.map(r=>({position:r.x,amplitude:r.amplitude,phase:r.phase})),calculated_c:result};
 }
 return {next(){for(;;){
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='press')return click('press',a.id);if(a.kind==='magnify')return {action:'look',zoom:a.zoom/getView().zoom};if(a.kind==='inspect'){let p=a.id==='scale'?renderer.inspection.scale():renderer.inspection[a.id],zoom=a.id==='screen'?8:a.id==='scale'?30:a.id==='drum'?24:8;const q=project(getView(),p),ratio=zoom/getView().zoom;if(ratio>10)queue.unshift({kind:'magnify',zoom});return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:Math.min(10,ratio),focus_x:q.x,focus_y:q.y};}}
  if(phase===0){phase++;if(!s.on)queue.push({kind:'press',id:'power'});if(!s.running)queue.push({kind:'press',id:'run'});if(s.mode!=='TIME')queue.push({kind:'press',id:'mode'});for(const id of ['lateral','height','yaw','pitch'])set(id,0);set('gain',4);set('timebase',2);set('frequency',34250);turn('feed',(80-s.screw)/FORMS[s.instrument.kind].pitch);queue.push({action:'wait',seconds:.05});inspect('screen');continue;}
  if(phase===1){const r=world.readback();if(r.amplitude>best.amplitude)best={amplitude:r.amplitude,frequency:Number(s.knobs.frequency.toFixed(0))};if(tuneIndex++<14){set('frequency',34250+tuneIndex*250);queue.push({action:'wait',seconds:.04});continue;}phase++;set('frequency',best.frequency);let gain=VOLT.findIndex(v=>v>=best.amplitude);if(gain<0)gain=VOLT.length-1;set('gain',gain);queue.push({action:'wait',seconds:.05});inspect('frequency');inspect('screen');continue;}
  if(phase===2){phase++;if(s.instrument.kind==='digital'&&s.mode!=='XY')queue.push({kind:'press',id:'mode'});queue.push({action:'wait',seconds:.05});continue;}
  if(phase===3){rows.push(reading());if(scan++<100){turn('feed',1/FORMS[s.instrument.kind].pitch);queue.push({action:'wait',seconds:.04});if([1,25,50,75,100].includes(scan)){inspect('screen');inspect(s.instrument.kind==='digital'?'scale':'drum');}continue;}compute();phase++;turn('feed',(finalPosition-1-world.reading())/FORMS[s.instrument.kind].pitch);queue.push({action:'wait',seconds:.05});continue;}
  if(phase===4){phase++;turn('feed',(finalPosition-world.reading()+ (s.instrument.kind==='digital'?s.backlash:0))/FORMS[s.instrument.kind].pitch);if(method==='same-slope XY lines'&&s.mode!=='XY')queue.push({kind:'press',id:'mode'});queue.push({action:'wait',seconds:.05});inspect('screen');inspect('scale');if(s.instrument.kind==='mechanical')inspect('drum');continue;}
  if(phase===5){phase++;return {action:'answer',c:result};}return null;
 }}};
}
