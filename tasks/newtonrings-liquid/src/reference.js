// Author policy: native 8-bit eyepiece image sampling and native scale readings.
// State-assisted control targeting is used, but the curvature, film thickness,
// sphere center, dark-ring formula and true optical phase are never read here.
import {project} from '../shared/stage.js';
import {diameterPlan,minimumPositions,SCAN_PITCH} from './physics.js';
import {ocularPoint} from './render.js';
import {FLUID,portOpen} from '../newtonrings-liquid/geometry.js';
export function createNewtonringsPolicy(s,renderer,getView,readPosition){
 let queue=null,plan=null,targets=[],rows=[],done=false,stage='dry',drySpacing=null,exposureTries=0;
 const click=(action,id,rest={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...rest};};
 const inspect=point=>[{action:'front'},{kind:'inspect',point}];
 const turn=(id,turns)=>({kind:'turn',id,turns});
 const center=()=>[{action:'front'},{kind:'pick',id:'carriage'},
  {action:'move',right:-s.x,down:-s.y,lift:0,frame:'world'},{action:'release'}];
 function turnX(delta){return click('turn','scan:x',{turns:Math.max(-20,Math.min(20,delta/SCAN_PITCH))});}
 return {next(){for(;;){
  if(done)return null;
  if(queue===null){queue=[{action:'front'}];if(!s.power)queue.push({kind:'press',id:'lamp:power'});if(s.lock)queue.push({kind:'turn',id:'scope:lock',turns:-1});
   // Focus is an author-assisted joint adjustment, not a task macro.
   if(s.fluid?.piston>0)queue.push(...inspect('valve'),turn('fluid:valve',.25),...inspect('pump'),turn('fluid:piston',-20));
   if(s.fluid?.exposure>0)queue.push(...inspect('gain'),turn('lamp:exposure',-4));
   if(s.fluid?.piston>0||s.fluid?.exposure>0)queue.push({action:'front'});
   queue.push(...center().slice(1),turn('scope:focus',-s.focus/.5),...inspect('wave'),...inspect('ocular'),{kind:'plan'},{action:'front'});
  }
  if(!queue.length){
   const outer=rows[3]-rows[0],inner=rows[2]-rows[1];
   const spacing=(outer*outer-inner*inner)/plan.orderDifference;
   if(s.fluid){
    s.evidence.push({source:'native-liquid-ring-spacing',stage,step:s.action_index,
     positions:rows,orderDifference:plan.orderDifference,outerDiameter:outer,innerDiameter:inner,spacing});
    if(stage==='dry'){
     drySpacing=spacing;stage='wet';rows=[];
     queue.push(...center());
     if(!portOpen(s.fluid))queue.push(...inspect('valve'),turn('fluid:valve',.25));
     queue.push(
      ...inspect('pump'),turn('fluid:piston',1),{kind:'sample',name:'partial'},
      ...inspect('ocular'),{kind:'sample',name:'partial-ocular'},
      ...inspect('pump'),turn('fluid:piston',17),{kind:'sample',name:'full'},
      ...inspect('vial'),{kind:'sample',name:'overflow'},
      ...inspect('gain'),{kind:'exposure'},...inspect('ocular'),{kind:'plan'},{action:'front'});
     continue;
    }
    done=true;return {action:'answer',n:Number((drySpacing/spacing).toFixed(5))};
   }
   done=true;
   const R=(outer*outer-inner*inner)/(4*plan.orderDifference*s.wavelengthNm*1e-6)/1000;
   s.evidence.push({source:'native-scale-and-eight-bit-eyepiece',positions:rows,orderDifference:plan.orderDifference,outerDiameter:outer,innerDiameter:inner,estimatedRadius:R});
   return {action:'answer',R:Number(R.toFixed(5))};
  }
  const q=queue[0];
  if(q.kind==='goto'){const delta=targets[q.index]-.3-s.x;if(Math.abs(delta)>.001){if(Math.abs(delta)<9.9)queue.shift();return turnX(delta);}queue.shift();continue;}
  if(q.kind==='align'){
   const im=renderer.scopeImage(),{minima}=minimumPositions(im),expected=(targets[q.index]-s.x)/im.fov*im.width+im.width/2-.5,p=minima.reduce((a,b)=>Math.abs(a-expected)<Math.abs(b-expected)?a:b),delta=(p+.5-im.width/2)*im.fov/im.width;
   if(delta>.004&&q.iterations<3){q.iterations++;return turnX(delta-.003);}queue.shift();continue;
  }
  queue.shift();if(q.action)return q;
  if(q.kind==='pick'||q.kind==='press'||q.kind==='turn')return click(q.kind,q.id,q.kind==='turn'?{turns:q.turns}:{});
  if(q.kind==='sample'){
   s.evidence.push({source:'metered-film',stage:q.name,step:s.action_index,fraction:s.fluid.fraction,
    piston:s.fluid.piston,volume:s.fluid.liquidVolume,overflow:s.fluid.overflow});
   continue;
  }
  if(q.kind==='exposure'){
   const histogram=new Uint32Array(256),{pixels}=renderer.scopeImage();
   for(const v of pixels)histogram[v]++;
   let count=0,peak=0;
   for(;peak<255;peak++){count+=histogram[peak];if(count>=pixels.length*.95)break;}
   if(peak>=155&&peak<=230)continue;
   if(++exposureTries>6)throw Error('Cannot expose wet fringes');
   const stops=peak===255?-.65:Math.log2(194/Math.max(1,peak-3));
   queue.unshift(q);
   return click('turn','lamp:exposure',{turns:stops/2});
  }
  if(q.kind==='inspect'&&['pump','valve','gain','vial'].includes(q.point)){
   const v=getView();
   const worldPoint={pump:[38,-135,38],valve:FLUID.valve,gain:FLUID.exposure,vial:FLUID.waste}[q.point];
   const p=project(v,worldPoint);
   return {action:'look',horizontal:-v.horizontal,vertical:16-v.vertical,zoom:8/v.zoom,focus_x:p.x,focus_y:p.y};
  }
  if(q.kind==='inspect'){
   const v=getView(),isScope=q.point==='ocular',isWave=q.point==='wave';
   const point=isScope?ocularPoint(s):isWave?[-175,-18.1,56]:s.instrument.readout==='digital'?[-82,-64.2,75]:[s.x+10,-52.3,49.5];
   const p=project(v,point),zoom=(isScope?14:isWave||s.instrument.readout==='digital'?10:21)/v.zoom;
   if(zoom>10)queue.unshift({action:'look',zoom:zoom/10});
   return {action:'look',horizontal:-v.horizontal,vertical:(isScope?45:0)-v.vertical,zoom:Math.min(10,zoom),focus_x:p.x,focus_y:p.y};
  }
  if(q.kind==='plan'){plan=diameterPlan(renderer.scopeImage(),s.fluid?{centerWindow:.10,symmetrySpan:.16}:undefined);targets=plan.offsets.map(x=>s.x+x);s.evidence.push({source:'eight-bit-eyepiece',...(s.fluid?{stage,step:s.action_index}:{}),orderDifference:plan.orderDifference,imageOffsets:plan.offsets});for(let i=0;i<4;i++)queue.push({kind:'goto',index:i},{kind:'align',index:i,iterations:0},...inspect('ocular'),...inspect('scale'),{kind:'record'}, {action:'front'});}
  if(q.kind==='record'){
   const position=readPosition();
   if(s.fluid)s.evidence.push({source:'native-scale-reading',stage,step:s.action_index,index:rows.length,position});
   rows.push(position);
  }
 }}};
}
