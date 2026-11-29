import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number,integer} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {rad,geometry,step,energy} from '../trifilar/physics.js';
import {OFFSETS,RAIL_ANGLE,LEAD,MAX_ANGLE,CARRIAGE,STOP_LENGTH,STOP_CENTRES,RODS,DOCK} from './geometry.js';
import {sealedCylinder,calibrationModel} from './measurement.js';
import {newGate,captureCrossing,gateReading} from './photogate.js';

let initialized;
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const round=(x,places)=>Number(x.toFixed(places));
const motionless={x:0,y:0,z:0};
const TOLERANCE={I:.05,m:.03};

export async function createOffsetWorld(config){
 const seed=common(config,'trifilar-offset'),rng=random(seed);
 const instrument=keys(config.instrument??{},['timer','case'],'instrument'),timer=instrument.timer??'compact',casing=instrument.case??'brushed';
 if(!['compact','bench'].includes(timer)||!['brushed','black'].includes(casing))throw Error('Invalid instrument');
 const init=keys(config.initial??{},['upperRadius','lowerRadius','height','sampleMass','ballastFraction','deckMass','carriageMass','offset','angle','damping'],'initial');
 const mass=number(init.sampleMass??round(.46+rng()*.17,4),.45,.64,'sampleMass');
 const fraction=number(init.ballastFraction??(.25+.31*rng()),.24,.58,'ballastFraction');
 const deck=number(init.deckMass??round(.65+.14*rng(),3),.65,.79,'deckMass');
 const carriage=number(init.carriageMass??round(.061+.022*rng(),3),.06,.084,'carriageMass');
 const s={
  task:'trifilar-offset',seed,instrument:{timer,case:casing},
  upperRadius:integer(init.upperRadius??Math.round(67+16*rng()),65,85,'upperRadius'),
  lowerRadius:integer(init.lowerRadius??Math.round(101+12*rng()),100,114,'lowerRadius'),
  height:integer(init.height??Math.round(445+153*rng()),430,620,'height'),
  calibration:calibrationModel(deck,carriage),sampleMass:mass,sampleI:sealedCylinder(mass,fraction),
  theta:rad(number(init.angle??(.6+rng()*3),-MAX_ANGLE,MAX_ANGLE,'angle')),omega:0,
  offset:number(init.offset??(43+rng()*20),...OFFSETS,'offset'),dock:0,
  damping:number(init.damping??(.002+.003*rng()),0,.02,'damping'),
  gate:newGate(),held:null,time:0,phase:'active',result:null,clicks:[],evidence:[],action_index:0,maxPenetration:0
 };
 initialized??=RAPIER.init();
 await initialized;
 const world=new RAPIER.World(motionless);
 function block(x,length){
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,0,CARRIAGE.z));
  const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(length/2,CARRIAGE.width/2,CARRIAGE.height/2),body);
  return {body,collider};
 }
 const sides=[-1,1].map(sign=>({
  sign,slider:block(sign*s.offset,CARRIAGE.length),
  stops:STOP_CENTRES.map(x=>block(sign*x,STOP_LENGTH))
 }));
 function wireAudit(){
  const {z,L}=geometry(s);
  let radial=Infinity,error=0;
  for(let i=0;i<3;i++){
   const a=i*2*Math.PI/3;
   const A=[s.upperRadius*Math.cos(a),s.upperRadius*Math.sin(a),900];
   const B=[s.lowerRadius*Math.cos(a+s.theta),s.lowerRadius*Math.sin(a+s.theta),z+8];
   error=Math.max(error,Math.abs(Math.hypot(...A.map((v,k)=>v-B[k]))-L*1000));
   const top=B.map((v,k)=>v+(A[k]-v)*52/(A[2]-B[2]));
   for(const sign of [-1,1]){
    const angle=RAIL_ANGLE+s.theta;
    const cx=sign*s.offset*Math.cos(angle),cy=sign*s.offset*Math.sin(angle);
    const dx=top[0]-B[0],dy=top[1]-B[1];
    const t=clamp(((cx-B[0])*dx+(cy-B[1])*dy)/(dx*dx+dy*dy),0,1);
    radial=Math.min(radial,Math.hypot(cx-B[0]-t*dx,cy-B[1]-t*dy)-30-.45);
   }
  }
  return {wireClearanceMm:radial,max_rope_length_error:error};
 }
 function audit(){
  let penetration=0;
  for(const {slider,stops} of sides)for(const stop of stops){
   const c=slider.collider.contactCollider(stop.collider,0);
   if(c)penetration=Math.max(penetration,-c.distance);
  }
  s.maxPenetration=Math.max(s.maxPenetration,penetration);
  return {model:'Nonlinear balanced trifilar pendulum, opposite-hand screw, swept carriage stops and directional optical vane',
   max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
   railClearanceMm:RODS.clearance,specimenClearanceMm:2*s.offset-60,
   coaxialBalanceMm:0,...wireAudit()};
 }
 function spacing(turns){
  if(s.dock<DOCK.travel-.001)return;
  const dx=clamp(s.offset+turns*LEAD,...OFFSETS)-s.offset;
  if(Math.abs(dx)<1e-10)return;
  let f=1;
  for(const {sign,slider,stops} of sides){
   const stop=stops[dx>0?1:0];
   const hit=slider.collider.castCollider({x:sign*dx,y:0,z:0},stop.collider,motionless,0,1,false);
   if(hit&&hit.time_of_impact>=0)f=Math.min(f,hit.time_of_impact);
  }
  s.offset+=dx*f;
  for(const {sign,slider} of sides)slider.body.setTranslation({x:sign*s.offset,y:0,z:CARRIAGE.z},false);
  world.propagateModifiedBodyPositionsToColliders();
  audit();
 }
 function dock(turns){
  let target=clamp(s.dock+turns*2,0,DOCK.travel);
  if(target>s.dock&&(Math.abs(s.theta)>rad(DOCK.clearance)||Math.abs(s.omega)>.0005)){
   target=Math.min(target,DOCK.guard);
  }
  s.dock=target;
  if(s.dock>=DOCK.engage)s.omega=0;
 }
 function system(){
  const {m0,fixed,carriageMass}=s.calibration;
  return {M:m0+2*s.sampleMass,J:fixed+2*s.sampleI+2*(carriageMass+s.sampleMass)*(s.offset/1000)**2};
 }
 function advance(seconds){
  const {M,J}=system();
  for(let remaining=seconds;remaining>1e-12;){
   const dt=Math.min(1/240,remaining);
   if(!s.held&&s.dock<DOCK.engage){
    const n=step(s,dt,M,J);
    captureCrossing(s.gate,s,n,s.time,dt);
    s.theta=n.theta;s.omega=n.omega;
   }
   s.time+=dt;
   remaining-=dt;
  }
 }
 function answer(a){
  const errors={I:Math.abs(a.I-s.sampleI)/s.sampleI,m:Math.abs(a.m-s.sampleMass)/s.sampleMass};
  const ok=Number.isFinite(a.I)&&Number.isFinite(a.m)&&errors.I<=TOLERANCE.I&&errors.m<=TOLERANCE.m;
  s.result={score:ok?1:0,submitted:a,relativeErrors:errors};
  s.phase=ok?'success':'failure';
 }
 return {state:s,audit,system,advance,answer,
  reading:()=>gateReading(s),
  pick(id){if(id==='platform'){s.held=id;s.omega=0;}},
  rotate(a){if(s.held&&s.dock<DOCK.engage)s.theta=clamp(s.theta+rad(a.roll??0),-rad(MAX_ANGLE),rad(MAX_ANGLE));},
  release(){s.held=null;},
  turn(id,turns){if(id==='offset'||id==='offset:rear')spacing(turns);if(id==='dock')dock(turns);},
  press(id){if(id==='timer:start')s.gate.armed=!s.gate.armed;if(id==='timer:reset')s.gate=newGate(s.gate.armed);},
  energy(){const {M,J}=system();return energy(s,M,J);},
  destroy(){world.free();}
 };
}
