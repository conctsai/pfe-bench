// Author reference: image-assisted line centering and native instrument readings.
// Joint initialization and surface targeting are state-assisted. The unknown
// wavelength, analytic diffraction angles and unrendered optical rays are not read.
import {project} from '../shared/stage.js';
import {imageCentroid,imageSharpness} from './physics.js';
import {telescope,vernierPoint,gratingLabel,SOURCE_LABEL,FOCAL_DISTANCE,signed,rad} from './geometry.js';
import {PITCH} from './world.js';
export function createSpectrometerPolicy(s,renderer,getView,readAngle){
 const spacing=s.task==='grating-spacing',label=spacing?'source':'label';
 let queue=null,done=false,rows=[],scan=0;
 const inspect=point=>[{action:'front'},{kind:'orient',point},{kind:'focus',point},{kind:'magnify',point}];
 const point=q=>q==='scope'?telescope(s).eye:q==='source'?SOURCE_LABEL:q==='label'?gratingLabel(s):q==='digital'?[0,-163.2,98]:vernierPoint(s,q);
 const readQueue=()=>[...inspect('scope'),...(s.instrument.readout==='digital'?inspect('digital'):[...inspect('A'),...inspect('B')]),{kind:'record'},{action:'front'}];
 const focusScan=(field,id)=>({kind:'focusScan',field,id,index:-1,candidates:Array.from({length:17},(_,i)=>-2+i*.25),samples:[]});
 function control(q){const p=renderer.controlPoint(q.id,getView());if(!p){q.attempts=(q.attempts??0)+1;if(q.attempts>5)throw Error('Occluded '+q.id);queue.unshift(q);return {action:'look',horizontal:75,vertical:0,zoom:1};}if(q.kind==='turn'&&Math.abs(q.turns)>20){const turns=Math.sign(q.turns)*20;queue.unshift({...q,turns:q.turns-turns});return {action:'turn',...p,turns};}return {action:q.kind,...p,...(q.kind==='turn'?{turns:q.turns}:{})};}
 return {next(){for(;;){
  if(done)return null;
  if(queue===null){queue=[{action:'front'}];if(s.lock)queue.push({kind:'turn',id:'tele:lock',turns:-1});queue.push({kind:'turn',id:'tele:coarse',turns:-s.theta/10});for(const [id,value]of [['tele:pitch',s.telePitch],['tele:focus',s.teleFocus],['coll:pitch',s.collPitch],['coll:yaw',s.collYaw],['coll:focus',s.collFocus],['table:yaw',s.tableYaw],...s.levels.map((v,i)=>['level:'+i,v-17]),['slit:width',s.slitWidth-.04]])queue.push({kind:'turn',id,turns:-value/PITCH[id]});
   queue.push({action:'front'},...inspect(label),{action:'front'});if(s.power)queue.push({kind:'press',id:'lamp:power'});if(!s.autolamp)queue.push({kind:'press',id:'tele:light'});queue.push(focusScan('teleFocus','tele:focus'),...inspect('scope'),{action:'front'},{kind:'turn',id:'table:yaw',turns:20},{kind:'turn',id:'table:yaw',turns:16},...inspect('scope'),{action:'front'},{kind:'turn',id:'table:yaw',turns:20},{kind:'turn',id:'table:yaw',turns:16},{kind:'press',id:'tele:light'},{kind:'press',id:'lamp:power'},focusScan('collFocus','coll:focus'),{kind:'center',count:0},...readQueue(),{kind:'search',sign:1},{kind:'center',count:0},...readQueue(),{kind:'turn',id:'tele:coarse',turns:0,returnZero:true},{kind:'search',sign:-1},{kind:'center',count:0},...readQueue());
  }
  if(!queue.length){
   done=true;
   const span=Math.abs(signed(rows[1].angle-rows[2].angle));
   const evidence={source:'native-angular-scales-and-eight-bit-eyepiece',readings:rows,orderDifference:2,totalAngle:span};
   if(spacing){
    // The calibrated wavelength is printed on the source housing.
    const d=(s.wavelength/1000)/Math.sin(rad(span/2));
    s.evidence.push({...evidence,sourceWavelength:s.wavelength,estimatedSpacing:d});
    return {action:'answer',d:Number(d.toFixed(5))};
   }
   const lambda=Math.sin(rad(span/2))/s.instrument.lines*1e6;
   s.evidence.push({...evidence,estimatedWavelength:lambda});
   return {action:'answer',lambda:Number(lambda.toFixed(3))};
  }
  const q=queue.shift();if(q.action)return q;
  if(q.kind==='turn'||q.kind==='press'){if(q.returnZero)q.turns=-s.theta/10;return control(q);}
  if(q.kind==='orient'){const v=getView(),target=q.point==='scope'?{h:s.theta+90,v:s.telePitch}:[label,'digital'].includes(q.point)?{h:0,v:0}:{h:s.theta+(q.point==='A'?90:270)+97,v:85};return {action:'look',horizontal:signed(target.h-v.horizontal),vertical:target.v-v.vertical,zoom:1};}
  if(q.kind==='focus'){const p=project(getView(),point(q.point));return {action:'look',focus_x:p.x,focus_y:p.y,zoom:10};}
  if(q.kind==='magnify')return {action:'look',zoom:(q.point==='scope'?30:q.point==='label'?12:q.point==='source'?14:q.point==='digital'?9:35)/getView().zoom};
  if(q.kind==='search'){const im=renderer.scopeImage(),c=imageCentroid(im);if(scan&&c&&c.flux>5000){s.evidence.push({source:'eight-bit-eyepiece',order:q.sign,centroid:c,imageSize:im.width});scan=0;continue;}scan+=2;if(scan>44)throw Error('First-order slit image not found');queue.unshift(q);return control({kind:'turn',id:'tele:coarse',turns:scan===2?(q.sign*4-s.theta)/10:q.sign*.2});}
  if(q.kind==='center'){const im=renderer.scopeImage(),c=imageCentroid(im);if(!c)throw Error('No slit image');s.evidence.push({source:'eight-bit-eyepiece-centering',centroid:c,imageSize:im.width});const delta=Math.atan(c.offsetX/FOCAL_DISTANCE)*180/Math.PI;if(Math.abs(delta)>.0009&&q.count<5){q.count++;queue.unshift(q);return control({kind:'turn',id:'tele:fine',turns:Math.max(-20,Math.min(20,delta/.2))});}continue;}
  if(q.kind==='record'){const A=readAngle('A'),B=readAngle('B');rows.push({A,B,angle:s.instrument.readout==='digital'?A:A+signed(B-180-A)/2});}
  if(q.kind==='focusScan'){if(q.index>=0)q.samples.push({focus:s[q.field],sharpness:imageSharpness(renderer.scopeImage())});q.index++;if(q.index<q.candidates.length){queue.unshift(q);return control({kind:'turn',id:q.id,turns:(q.candidates[q.index]-s[q.field])/.5});}const best=q.samples.reduce((a,b)=>a.sharpness>b.sharpness?a:b);s.evidence.push({source:'eight-bit-eyepiece-focus',control:q.id,samples:q.samples,selected:best.focus});return control({kind:'turn',id:q.id,turns:(best.focus-s[q.field])/.5});}
 }}};
}
