import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {sphere,positionReading,PLATE_Z,LENS_RADIUS,SCAN_PITCH} from './physics.js';
import {FRAME_PARTS,STOP_PARTS,CELL_BOUND,OBJECTIVE_BOTTOM,SPLITTER_TOP} from './geometry.js';
import {fillProfile,turnMetering,updateFill} from '../newtonrings-liquid/fluid.js';
import {FLUID,TAB,TAB_STOPS} from '../newtonrings-liquid/geometry.js';
let initialized;
export async function createNewtonringsWorld(config){
 const liquid=config.task==='newtonrings-liquid';
 const seed=common(config,liquid?'newtonrings-liquid':'newtonrings'),rng=random(seed),instrument=keys(config.instrument??{},['readout','source'],'instrument'),initial=keys(config.initial??{},['radius','dustGap','gap','tiltX','tiltY','x','y','focus','zeroOffset','backlash','lock',...(liquid?['index','piston','valve','exposure']:[])],'initial');
 const readout=instrument.readout??'mechanical',source=instrument.source??'sodium';if(!['mechanical','digital'].includes(readout)||!['sodium','mercury'].includes(source))throw Error('Invalid instrument');
 const value=(k,defaultValue,lo,hi)=>number(initial[k]??defaultValue,lo,hi,k);
 const s={task:config.task,seed,instrument:{readout,source},radius:value('radius',.8+rng()*1.1,.6,2),dustGap:value('dustGap',rng()*.00035,0,.0006),gap:value('gap',0,0,.003),tiltX:value('tiltX',(rng()-.5)*.025,-.02,.02),tiltY:value('tiltY',(rng()-.5)*.025,-.02,.02),x:value('x',(rng()-.5)*1.5,-20,20),y:value('y',(rng()-.5)*.6,-3,3),focus:value('focus',(rng()>.5?1:-1)*(.5+rng()*.8),-4,4),zeroOffset:value('zeroOffset',(rng()-.5)*.14,-.5,.5),backlash:value('backlash',readout==='mechanical'?.04:.015,0,.15),lock:value('lock',0,0,1),wavelengthNm:source==='sodium'?589.3:546.1,glassIndex:1.517,digitalZero:0,drive:0,turns:0,power:true,time:0,held:null,action_index:0,clicks:[],evidence:[],phase:'active',result:null,maxPenetration:0};s.drive=s.x;
 if(liquid)s.fluid={index:value('index',1.29+.17*rng(),1.28,1.46),piston:value('piston',0,0,FLUID.travel),
  valve:value('valve',0,0,1),exposure:value('exposure',0,0,8)};
 let fluidKey='',profile=null;
 function updateFluid(){
  if(!liquid)return;
  const key=[s.dustGap,s.gap,s.tiltX,s.tiltY].join();
  if(fluidKey!==key){
   fluidKey=key;
   profile=fillProfile(sphere(s),s.dustGap+s.gap,LENS_RADIUS);
  }
  updateFill(s,profile);
 }
 updateFluid();
 initialized??=RAPIER.init();await initialized;const w=new RAPIER.World({x:0,y:0,z:0});
 const make=(size,pos)=>{const b=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...pos));return {b,c:w.createCollider(RAPIER.ColliderDesc.cuboid(...size.map(v=>v/2)),b)};};
 const carriage=FRAME_PARTS.map(p=>({...make(p.size,p.pos),pos:p.pos})),stops=STOP_PARTS.map(p=>make(p.size,p.pos));
 const cb=w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,0,CELL_BOUND.z)),cell={b:cb,c:w.createCollider(RAPIER.ColliderDesc.cylinder(CELL_BOUND.halfHeight,CELL_BOUND.radius).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),cb)};
 const tab=liquid?make(TAB.size,TAB.origin):null,ends=liquid?TAB_STOPS.map(o=>make(o.size,o.pos)):[];
 function sync(){
  if(tab)tab.b.setTranslation({x:TAB.origin[0]+s.fluid.piston,y:TAB.origin[1],z:TAB.origin[2]},false);
  for(const p of carriage)p.b.setTranslation({x:s.x+p.pos[0],y:p.pos[1],z:p.pos[2]},false);w.propagateModifiedBodyPositionsToColliders();}
 function audit(){let pen=0;for(const part of carriage)for(const o of [...stops,cell]){const hit=part.c.contactCollider(o.c,0);if(hit)pen=Math.max(pen,-hit.distance);}if(tab)for(const end of ends){const hit=tab.c.contactCollider(end.c,0);if(hit)pen=Math.max(pen,-hit.distance);}
  const c=sphere(s),filmMin=c.z-c.R-PLATE_Z,objectiveClearance=OBJECTIVE_BOTTOM+s.focus-SPLITTER_TOP;
  pen=Math.max(pen,-filmMin,-objectiveClearance);s.maxPenetration=Math.max(s.maxPenetration,pen);return {max_penetration:pen,max_recorded_penetration:s.maxPenetration,lens_plate_gap:Math.max(0,filmMin),objective_glass_clearance:objectiveClearance,rail_bore_clearance:.15,lead_nut_bore_clearance:.15,focus_tube_bore_clearance:1.2,scale_edge_clearance:.5,cell_frame_min_clearance:Math.min(27-Math.abs(s.x),7),illumination_frame_clearance:5};}
 function slide(delta){if(s.lock>=.8)return;delta=clamp(s.x+delta,-20,20)-s.x;if(!delta)return;let fraction=1;for(const part of carriage)for(const o of [...stops,cell]){const hit=part.c.castCollider({x:delta,y:0,z:0},o.c,{x:0,y:0,z:0},.001,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}s.x+=fraction*delta;sync();audit();}
 function turn(id,turns){if(s.held)return;
  if(id==='scan:x'&&s.lock<.8){s.turns+=turns;s.drive=clamp(s.drive+turns*SCAN_PITCH,-20-s.backlash/2,20+s.backlash/2);const desired=clamp(s.x,s.drive-s.backlash/2,s.drive+s.backlash/2);slide(desired-s.x);}
  else if(id==='scan:y'&&s.lock<.8)s.y=clamp(s.y+turns*.25,-3,3);
  else if(id==='scope:focus')s.focus=clamp(s.focus+turns*.5,-4,4);
  else if(id==='scope:lock')s.lock=clamp(s.lock+turns,0,1);
  else if(id==='cell:gap')s.gap=clamp(s.gap+turns*.0001,0,.003);
  else if(id==='cell:tiltx')s.tiltX=clamp(s.tiltX+turns*.005,-.02,.02);
  else if(id==='cell:tilty')s.tiltY=clamp(s.tiltY+turns*.005,-.02,.02);
  else if(liquid)turnMetering(s,id,turns);
  updateFluid();sync();audit();
 }
 function pick(id){if(id==='carriage')s.held=id;}
 function move(d){if(s.held!=='carriage'||s.lock>=.8)return;slide(d[0]);s.drive=s.x;s.y=clamp(s.y+d[1],-3,3);audit();}
 function press(id){if(id==='lamp:power')s.power=!s.power;if(id==='meter:zero'&&s.instrument.readout==='digital')s.digitalZero=s.x+20+s.zeroOffset;}
 function advance(dt){s.time+=dt;s.evidence.push({step:s.action_index,time:s.time,position:positionReading(s)});}
 function answer(a){const target=liquid?s.fluid.index:s.radius,answer=liquid?a.n:a.R;
  const error=Math.abs(answer-target)/target,ok=Number.isFinite(answer)&&error<=.02;s.result={score:ok?1:0,submitted:a,relativeError:error};s.phase=ok?'success':'failure';}
 sync();audit();return {state:s,turn,pick,move,slide,press,advance,answer,audit,reading:()=>positionReading(s),release(){s.held=null;},rotate(){},destroy(){w.free();}};
}
