import {resolveConfig} from './config.js';
import {alignmentIndex,dimensionTolerance} from './instruments.js';
import {createLiveInteraction} from './live_interaction.js';
import {SUPPORT} from './mechanical_dimensions.js';
import {deriveParameters,slideNoise,randomStream} from './parameters.js';
import {initialPose,quaternion} from './geometry.js';
import {engine} from './engine.js';
import {makeRenderer,pixel,apparentReading} from './render.js';
import * as THREE from './lib3d/vendor/three.module.js';
import {createCamera} from './lib3d/camera.js';
import {createActions} from './lib3d/actions.js';
import {toWorldDelta} from './move_frame.js';
export {deriveParameters,pixel,apparentReading};
export const ID='ulab-M1-caliper', CANVAS=[1280,720];
const EPS=1e-9,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),clone=x=>JSON.parse(JSON.stringify(x));
export const frontView=()=>({horizontal:0,vertical:0,zoom:2.8,target:[125,25,0]});
export default {id:ID,canvas:CANVAS,async create({seed=1,canvas=null,config={},presence={instrument:true,specimen:true},rendererFactory=null}) {
 const resolved=resolveConfig({...config,seed:config.seed??seed}),{params,spec,initial}=resolved;seed=resolved.seed;
 const available={instrument:presence.instrument!==false,specimen:presence.specimen!==false};
 const physics=await engine(params,{presence:available}),renderer=rendererFactory?rendererFactory(params):makeRenderer(canvas,params,{interactionFactory:createLiveInteraction});renderer.setPresence(available);
 let opening=initial.opening,locked=initial.screwValue>=.8,piece=null,retained=null,pose={...initial.pose},held=null,power=initial.power,displayZero=0;

 const eye=createCamera({front:frontView()});
 let camera=eye.snapshot(),supportTop=initial.supportTop,screwValue=initial.screwValue,lastTurn={screw:0,support:0};
 const handRng=randomStream(params.slipSeed^0x529ab76d);let noiseIndex=0;
 function perturb(v,base,relative){if(v===0)return 0;if(!resolved.noise)return v;noiseIndex++;return v+(handRng()*2-1)*(base+relative*Math.abs(v));}
 let actionIndex=0,slideIndex=0,positionIndex=0,elapsed=0,answer=null,result=null,firstPlacement=null;
 let remaining=0,remainder=0;
 const R=()=>opening+params.z-(spec.kind==='digital'?displayZero:0);
 const movements=[{action_index:0,position_id:0,opening,R:R(),cause:'initial',specimen:null,piece:null}];
 const events=[],readingsSeen=[];
 physics.setSupport(supportTop);physics.sync(pose,opening);
 if(physics.snapshot().max_penetration>.0021){renderer.destroy();physics.destroy();throw Error('Initial solids intersect');}
 function scaleVisible(){
   if(spec.kind==='digital')return power&&camera.zoom>=10&&[[opening+8,1,8.1],[opening+52,11,8.1]].every(p=>{const [x,y]=pixel(camera,p);return x>0&&x<1280&&y>0&&y<720;});
   if(camera.zoom<spec.vernier.minReadZoom)return false;
   const i=alignmentIndex(R(),spec),x=R()+i*spec.vernier.pitch;
   return [[x,10.2,.307],[Math.round(x),9.8,.007]].every(p=>{const [x,y]=pixel(camera,p);return x>0&&x<1280&&y>0&&y<720;});
 }
 function evidence(){return {action_index:actionIndex,position_id:positionIndex,R:R(),opening,locked,piece:clone(piece),specimen:clone(piece||retained),
  safe:Boolean(piece||(locked&&retained?.locked_removal)),scale_visible:scaleVisible(),before_measurement:firstPlacement===null,
  view_angle_deg:Math.acos(Math.cos(camera.horizontal*Math.PI/180)*Math.cos(camera.vertical*Math.PI/180))*180/Math.PI,camera:clone(camera)};}
  function measuredSamples(key){
   const chosen=[];
   for(const e of readingsSeen.filter(e=>e.safe&&e.specimen?.key===key)){
    const p=e.specimen.samplePose;if(!p)continue;
    const q=quaternion(p);
    const distinct=chosen.every(old=>{const o=old.specimen.samplePose,oq=quaternion(o);
     const distance=Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z),angle=2*Math.acos(Math.min(1,Math.abs(q.reduce((v,x,i)=>v+x*oq[i],0))))*180/Math.PI;
     return distance>=1||angle>=5;
    });
    if(distinct)chosen.push(e);
   }return chosen;
  }
  function checkpoints(){
   const seen=readingsSeen.filter(e=>e.specimen);
   return {
    zero_closed_and_zoomed_before_measurement:readingsSeen.some(e=>e.opening===0&&e.before_measurement),
    readings_with_piece_or_locked_removal:seen.length>0&&seen.every(e=>e.safe),
    inner_centered:seen.filter(e=>e.specimen.key==='d').every(e=>e.specimen.offset_mm<=.5),
    zoom_before_each_reading:['D','d','H'].every(k=>measuredSamples(k).length>=3),
    three_distinct_positions_each:['D','d','H'].every(k=>measuredSamples(k).length>=3),
    distinct_samples:Object.fromEntries(['D','d','H'].map(k=>[k,measuredSamples(k).length])),
    reading_view_angles:readingsSeen.map(e=>e.view_angle_deg),
   };
  }

  // Score the measured dimensions. Procedure evidence is diagnostic only:
  // a physically valid alternative method must not fail an undisclosed checklist.
  function grade() {
    const errors = Object.fromEntries(['D', 'd', 'H'].map(k => [k, answer[k] - params[k]]));
    const tolerance_ok = Object.values(errors).every(e => Number.isFinite(e) && Math.abs(e) <= dimensionTolerance(spec) + EPS);
    const checks=checkpoints(),positions_ok=checks.three_distinct_positions_each;
    const protocol_ok=positions_ok&&checks.zero_closed_and_zoomed_before_measurement&&checks.readings_with_piece_or_locked_removal&&checks.zoom_before_each_reading;
    const equipment_present=available.instrument&&available.specimen;
    return {score:tolerance_ok&&equipment_present?1:0,errors,resolution_mm:spec.resolution,dimension_tolerance_mm:dimensionTolerance(spec),tolerance_ok:tolerance_ok&&equipment_present,
      diagnostics:{protocol_ok,positions_ok},fail_reasons:tolerance_ok?[]:['dimension_tolerance']};
  }

  function status() {
    if (!answer) return {phase: 'active', termination: null};
    result ??= grade();
    const phase = result.tolerance_ok ? 'success' : 'failed';
    return {phase, termination: phase};
  }


 function refreshContact(previous=piece){
   physics.sync(pose,opening);
   piece=physics.measurement(pose,opening);
   if(previous&&!piece)retained={...previous,locked_removal:locked};
   if(piece){retained=null;firstPlacement??=actionIndex+1;}
 }
 function moveTo(target){
   const previous=piece;pose=physics.move(pose,target,opening);refreshContact(previous);
 }
 function push(delta){
   if(delta===0||locked)return;
   const noise=resolved.noise?slideNoise(params,slideIndex++,delta):0,previous=piece;
   const next=physics.slide(pose,opening,delta+noise);
   pose=next.pose;opening=next.opening;refreshContact(previous);
 }
 function drop(){
   if(held==='cylinder')moveTo({...pose,z:-160});
   held=null;
 }
 const handling={apply(a,target){
   if(a.action==='pick'){drop();held=target==='cylinder'||target==='carriage'?target:null;return;}
   if(a.action==='release'){drop();return;}
   if(held==='carriage'){if(a.action==='move')push(toWorldDelta([a.right,a.down,a.lift],a.frame,camera)[0]);return;}
   if(held!=='cylinder')return;
   if(a.action==='move'){
     const delta=toWorldDelta([a.right,a.down,a.lift].map(v=>perturb(v,.006,.025)),a.frame,camera);
     const t={...pose,x:pose.x+delta[0],y:pose.y+delta[1],z:pose.z+delta[2]};
     if(a.right||a.down||a.lift)moveTo(t);
   }else if(a.action==='rotate'){
     if(!a.pitch&&!a.yaw&&!a.roll)return;
     const q=new THREE.Quaternion().fromArray(quaternion(pose));
     const d=new THREE.Euler(...['pitch','yaw','roll'].map(k=>perturb(a[k],.00008,.025)*Math.PI/180),'XYZ');
     const e=new THREE.Euler().setFromQuaternion(q.multiply(new THREE.Quaternion().setFromEuler(d)),'XYZ');
     moveTo({...pose,pitch:e.x*180/Math.PI,yaw:e.y*180/Math.PI,roll:e.z*180/Math.PI});
   }
 }};
 const controls={apply(a,target){
   if(a.action==='press'&&spec.kind==='digital'){if(target==='power')power=!power;if(target==='zero'&&power)displayZero=opening+params.z;return;}
   if(a.action!=='turn'||held||!target||a.turns===0)return;
   const direction=Math.sign(a.turns),backlash=lastTurn[target]&&lastTurn[target]!==direction?.015:0;
   lastTurn[target]=direction;
   const turns=perturb(direction*Math.max(0,Math.abs(a.turns)-backlash),.001,.02);
   if(target==='screw'){screwValue=clamp(screwValue+turns,0,1);locked=screwValue>=.8;}
   if(target==='support'){
     const next=clamp(supportTop+turns*10,-85,-8);
     const nextState=physics.liftSupport(pose,opening,supportTop,next);
     pose=nextState.pose;supportTop=nextState.supportTop;refreshContact();
   }
 }};
 const clock={snapshot:()=>({hz:240}),advance(dt){physics.step();elapsed+=dt*240;}};
 const actions=createActions({stage:{interaction:renderer.interaction},camera:eye,handling,controls,clock});
 const api={
  // Author-side instance adapter. Never exposed as an Agent action/tool.
  setPresence(next){available.instrument=next.instrument!==false;available.specimen=next.specimen!==false;physics.setPresence(available);renderer.setPresence(available);refreshContact();retained=null;},
  restoreInstance(s){
   const old={opening,pose:{...pose},supportTop,screwValue,power,displayZero};
   opening=clamp(s.opening??opening,0,spec.range);pose={...pose,...s.pose};supportTop=clamp(s.supportTop??supportTop,-85,-8);screwValue=clamp(s.screwValue??screwValue,0,1);locked=screwValue>=.8;power=s.power??power;displayZero=s.displayZero??displayZero;
   physics.setSupport(supportTop);physics.sync(pose,opening);
   if(physics.snapshot().max_penetration>.0021){({opening,pose,supportTop,screwValue,power,displayZero}=old);locked=screwValue>=.8;physics.setSupport(supportTop);physics.sync(pose,opening);throw Error('Placement intersects the precision fixture');}
   held=null;piece=retained=null;refreshContact();
  },
  submit(a){
   if(answer)return {accepted:true,error:null};
   const before=opening,beforeReading=R(),previousSpecimen=piece||retained,oldPose=JSON.stringify(pose);
   if(a.action==='answer')answer=clone(a);else actions.apply(a);
   camera=eye.snapshot();
   actionIndex++;
   if(opening!==before||R()!==beforeReading||(oldPose!==JSON.stringify(pose)&&['move','rotate','release','turn'].includes(a.action))||Boolean(previousSpecimen)!==Boolean(piece||retained))positionIndex++;
   if(opening!==before||R()!==beforeReading||['move','rotate','release','turn'].includes(a.action))movements.push({action_index:actionIndex,position_id:positionIndex,opening,R:R(),cause:a.action,piece:clone(piece),specimen:clone(piece||retained)});
   const e={...evidence(),action:clone(a)};events.push(e);
   if(a.action!=='answer'&&e.scale_visible&&!readingsSeen.some(v=>v.position_id===e.position_id))readingsSeen.push(clone(e));
   physics.sync(pose,opening);remaining=.1;
   return {accepted:true,error:null};
  },
  advance(dt){const amount=Math.min(dt,remaining);remainder+=amount;while(remainder>=1/240-1e-12){physics.step();remainder-=1/240;elapsed++;}remaining=Math.max(0,remaining-amount);},
  busy(){return remaining>1e-8;},time(){return elapsed/240;},observe(){return {feedback:{},text:null};},status,
  snapshot(){const phase=status().phase;return clone({seed,params,opening,R:R(),locked,piece,retained,pose,held,camera,action_index:actionIndex,
    model:spec.id,vernierDivisions:spec.vernierDivisions,resolution:spec.resolution,power,displayZero,slide_index:slideIndex,noise_index:noiseIndex,supportTop,screwValue,click_log:actions.snapshot().click_log,time:elapsed/240,physics:physics.snapshot(),model_stats:renderer.stats(),phase,answer,displayOpening:opening,displayPoseX:pose.x,movements,events,readings_seen:readingsSeen,result,checkpoints:checkpoints()});},
  reopenForOperator(){const previous={answer:clone(answer),result:clone(result)};answer=null;result=null;return previous;},
  render(){renderer.render({opening,locked,pose,held,camera,supportTop,screwValue,power,displayZero});},
  destroy(){renderer?.destroy();physics.destroy();},
  controls:{hint:'Drag with the left mouse button to move an object. Hold Option/Alt while dragging to move along the line of sight, or Shift to rotate. Right-drag to orbit and scroll to zoom. Release the mouse button to let go. The move form supports world and camera coordinates. Use turn for screws.',buttons:[{label:'Front',action:{action:'front'}},{label:'Release',key:' ',action:{action:'release'}}]},
  gesture(e){if(e.type==='pick')return {action:'pick',x:e.x,y:e.y};if(e.type==='orbit')return {action:'look',horizontal:-e.dx*100,vertical:e.dy*100};
   if(e.type==='zoom')return {action:'look',zoom:Math.exp(-Math.sign(e.delta)*.2)};
   if(e.type==='release')return {action:'release'};
   if(e.type==='drag'){
    if(!held)return {action:'look',focus_x:clamp(.5-e.dx,0,1),focus_y:clamp(.5-e.dy,0,1)};
    if(e.rotate)return {action:'rotate',pitch:e.dy*90,yaw:0,roll:e.dx*90};
    return e.alt?{action:'move',frame:'camera',right:0,down:0,lift:-e.dy*720/camera.zoom}:{action:'move',frame:'camera',right:e.dx*1280/camera.zoom,down:e.dy*720/camera.zoom,lift:0};
   }return null;},
  renderStats(){return renderer.stats();}
 };
 return api;
}};
