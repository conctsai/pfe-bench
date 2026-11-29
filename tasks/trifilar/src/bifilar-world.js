import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {specimen,clockReading} from './physics.js';
import {B,clamp,radians,degrees,indexMass,indexInertia,angularLimit,physicalAudit} from './bifilar-geometry.js';
import {integrate,kineticMetric,mechanicalEnergy,lineTension} from './bifilar-physics.js';

export function createBifilarWorld(config) {
 const seed=common(config,'trifilar');
 const instrument=keys(config.instrument??{},['design','timer','case'],'instrument');
 if(instrument.design!=='bifilar')throw Error('Expected bifilar design');
 const timer=instrument.timer??'digital',casing=instrument.case??'brushed';
 if(!['digital','analog'].includes(timer)||!['brushed','black'].includes(casing))throw Error('Invalid instrument');
 const initial=keys(config.initial??{},['sampleMass','innerFraction','length','headHalfSpacing','headAngle','angle','gripAngle','brake','damping','clock','running'],'initial');
 // Exactly the released specimen generator and its first two seeded draws.
 // Neither the density distribution nor the resulting inertia enters read().
 const rng=random(seed);
 const mass=number(initial.sampleMass??Math.round((.45+rng()*.4)*1000)/1000,.4,1,'sampleMass');
 const fraction=number(initial.innerFraction??(.2+rng()*.6),.1,.9,'innerFraction');
 const material=specimen(mass,fraction), M=mass+indexMass, J=material.I+indexInertia;
 const s={task:'trifilar',design:'bifilar',seed,instrument:{design:'bifilar',timer,case:casing},
  lengthMm:number(initial.length??500,B.lengthMin,B.lengthMax,'length'),
  headHalfSpacingMm:number(initial.headHalfSpacing??58,B.headMin,B.headMax,'headHalfSpacing'),
  headAngleDeg:number(initial.headAngle??2,B.headAngleMin,B.headAngleMax,'headAngle'),
  theta:radians(number(initial.angle??0,-degrees(angularLimit),degrees(angularLimit),'angle')),omega:0,
  gripAngleDeg:number(initial.gripAngle??0,B.gripMin,B.gripMax,'gripAngle'),
  brake:initial.brake??true,held:null,
  damping:number(initial.damping??.002,0,.02,'damping'),
  certifiedMassKg:Number(M.toFixed(5)),certifiedGravity:9.80665,
  clock:number(initial.clock??0,0,3600,'clock'),running:initial.running??false,time:0,
  winding:{length:0,span:0,azimuth:0,twist:0},
  phase:'active',action_index:0,clicks:[],result:null,maxPenetration:0,maxRopeError:0,
  stopImpacts:0,dissipatedAtStops:0,minTension:Infinity};
 if(typeof s.brake!=='boolean'||typeof s.running!=='boolean')throw Error('Invalid brake or running state');
 let destroyed=false;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(s.phase!=='active')throw Error('Session ended');}
 function audit(){
  const tension=lineTension(s,M,J);s.minTension=Math.min(s.minTension,tension);
  return {...physicalAudit(s),line_tension_N:tension,min_recorded_line_tension_N:s.minTension};
 }
 function pick(id){active();if(id==='sample'){s.held='sample';s.omega=0;}audit();}
 function move(){active();/* Taut symmetric branch: no free translation of attached X. */}
 function rotate(a){
  active();if(s.held!=='sample'||s.brake)return;
  // The closed worm-driven brake cannot be back-driven by grabbing X. With
  // the pads clear, a hand can give a yaw displacement but not stretch a line.
  s.theta=clamp(s.theta+radians(a.roll??0),-angularLimit,angularLimit);s.omega=0;
  audit();
 }
 function release(){active();s.held=null;audit();}
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  const momentum=kineticMetric(s,M,J)*s.omega;
  if(id==='length'){
   const old=s.lengthMm;s.lengthMm=clamp(old+turns*B.lengthPitch,B.lengthMin,B.lengthMax);
   s.winding.length+=(s.lengthMm-old)/B.lengthPitch;
  }else if(id==='span'){
   const old=s.headHalfSpacingMm;s.headHalfSpacingMm=clamp(old+turns*B.spanPitch/2,B.headMin,B.headMax);
   s.winding.span+=2*(s.headHalfSpacingMm-old)/B.spanPitch;
  }else if(id==='azimuth'){
   const old=s.headAngleDeg;s.headAngleDeg=clamp(old+turns*B.headAnglePitch,B.headAngleMin,B.headAngleMax);
   s.winding.azimuth+=(s.headAngleDeg-old)/B.headAnglePitch;
  }else if(id==='twist'){
   let delta=clamp(s.gripAngleDeg+turns*B.gripPitch,B.gripMin,B.gripMax)-s.gripAngleDeg;
   if(s.brake){const q=clamp(s.theta+radians(delta),-angularLimit,angularLimit);delta=degrees(q-s.theta);s.theta=q;s.omega=0;}
   s.gripAngleDeg+=delta;s.winding.twist+=delta/B.gripPitch;
  }else return false;
  // Parameter changes are quasi-static actuator work, not free evolution or a
  // clock tick. A free body's conjugate angular momentum is not silently reset.
  if(id!=='twist'&&!s.brake&&!s.held)s.omega=momentum/kineticMetric(s,M,J);
  audit();return true;
 }
 function press(id){
  active();
  if(id==='grip'){s.brake=!s.brake;s.omega=0;}
  else if(id==='timer:start')s.running=!s.running;
  else if(id==='timer:reset'&&!s.running)s.clock=0;
  audit();
 }
 function advance(seconds){
  active();number(seconds,0,2,'seconds');
  for(let t=0;t<seconds-1e-12;){
   const dt=Math.min(B.integrationStep,seconds-t);
   if(!s.brake&&!s.held){
    const n=integrate(s,dt,M,J);
    if(Math.abs(n.theta)>angularLimit){
     const edge=Math.sign(n.theta)*angularLimit;
     s.dissipatedAtStops+=.5*kineticMetric(s,M,J,edge)*n.omega*n.omega;
     s.theta=edge;s.omega=0;s.stopImpacts++;
    }else{s.theta=n.theta;s.omega=n.omega;}
   }
   s.time+=dt;if(s.running)s.clock+=dt;t+=dt;
   audit();
  }
 }
 function read(){
  alive();return {lengthMm:Math.round(s.lengthMm*10)/10,
   upperSpanMm:Math.round(s.headHalfSpacingMm*20)/10,bodySpanMm:2*B.halfSpacing,
   headAngleDeg:Math.round(s.headAngleDeg*10)/10,
   angleDeg:Math.round(degrees(s.theta)*10)/10,
   massKg:s.certifiedMassKg,gravity:s.certifiedGravity,
   clockSeconds:clockReading(s),running:s.running,brake:s.brake,physics:audit()};
 }
 function answer(a){
  active();keys(a,['action','I'],'answer');
  const error=Math.abs(a.I-material.I)/material.I;
  const ok=Number.isFinite(a.I)&&error<=.03;
  s.result={submitted:structuredClone(a),relativeError:error,tolerance:.03,score:ok?1:0};
  s.phase=ok?'success':'failure';return structuredClone(s.result);
 }
 audit();
 return {state:s,pick,move,rotate,release,turn,press,advance,read,answer,audit,
  energy:()=>mechanicalEnergy(s,M,J),destroy(){destroyed=true;}};
}
