import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {G,mechanicalAudit} from './self-charging-geometry.js';
import {traceSpectrum,emissionCoefficients,integrateCircuit,meterReading} from './self-charging-physics.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(x,target,travel)=>x+clamp(target-x,-travel,travel);
function boolean(value,fallback,name){if(value===undefined)return fallback;if(typeof value!=='boolean')throw Error('Invalid '+name);return value;}

export function createSelfChargingWorld(config) {
 const seed=common(config,'photoelectric'),rng=random(seed);
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!=='self-charging')throw Error('Invalid self-charging design');
 const initial=keys(config.initial??{},['h','phi','yieldPerEv2','linePower','offset','angle','slitWidth','shutter','power','reset'],'initial');
 const sample=rng(),linePower=initial.linePower??[1.5,1.8,2.0,1.8,1.5];
 if(!Array.isArray(linePower)||linePower.length!==5)throw Error('Invalid linePower');
 // Constitutive specimen data are closure-private; neither the renderer nor
 // the reference receives a true work function, h, or an equilibrium voltage.
 const device=Object.freeze({
  h:number(initial.h??(sample<.5?5.4+1.2*sample:7.2+1.6*(sample-.5))*1e-34,5.4e-34,8e-34,'h'),
  phi:number(initial.phi??1.65+.45*rng(),1.6,2.2,'phi'),
  yieldPerEv2:number(initial.yieldPerEv2??.035+.012*rng(),.02,.06,'yieldPerEv2'),
  linePower:Object.freeze(linePower.map(v=>number(v,.5,4,'linePower'))),
 });
 const offset=number(initial.offset??(rng()-.5)*.0016,-.002,.002,'offset');
 const angle=number(initial.angle??27.5+(rng()-.5),G.angleMin,G.angleMax,'angle');
 const shutter=boolean(initial.shutter,true,'shutter');
 const s={task:'photoelectric',seed,instrument:{design:'self-charging'},phase:'active',action_index:0,
  clicks:[],result:null,time:0,angle,angleSet:angle,
  slitWidth:number(initial.slitWidth??4,G.slitMin,G.slitMax,'slitWidth'),
  power:boolean(initial.power,true,'power'),shutter,
  shutterPosition:shutter?G.shutterClosed:G.shutterOpen,
  reset:boolean(initial.reset,false,'reset'),retardingV:0,meterV:offset,
  photoChargeC:0,lostChargeC:0,maxPenetration:0,evidence:[],held:null};
 let destroyed=false,lastKey='',lastOptics=null,lastBeams=null;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(s.phase!=='active')throw Error('Session ended');}
 function optical(){
  const key=JSON.stringify([s.power,s.angle,s.slitWidth,s.shutterPosition]);
  if(key!==lastKey){lastKey=key;lastOptics=traceSpectrum(s);lastBeams=emissionCoefficients(device,lastOptics);}
  return lastOptics;
 }
 function audit(){const a=mechanicalAudit(s);s.maxPenetration=a.max_recorded_penetration;return a;}
 function turn(id,turns){
  // The released human slider may apply a multi-revolution knob displacement
  // directly, as in the shared operator example. Public actions are still
  // validated against the unchanged ±20-turn schema; both paths use this gain
  // and the same hard travel stops / finite-speed physical carriage.
  active();number(turns,-1e6,1e6,'turns');
  if(id==='arm:coarse'||id==='arm:fine')s.angleSet=clamp(s.angleSet+turns*(id==='arm:coarse'?G.coarsePitch:G.finePitch),G.angleMin,G.angleMax);
  else if(id==='source:slit')s.slitWidth=clamp(s.slitWidth+turns*G.slitPitch,G.slitMin,G.slitMax);
  else return false;
  audit();return true;
 }
 function press(id){
  active();
  if(id==='head:reset')s.reset=!s.reset;
  else if(id==='source:shutter')s.shutter=!s.shutter;
  else if(id==='source:power')s.power=!s.power;
  else return false;
  return true;
 }
 function actuate(dt){
  s.angle=approach(s.angle,s.angleSet,G.slewDegPerSecond*dt);
  s.shutterPosition=approach(s.shutterPosition,s.shutter?G.shutterClosed:G.shutterOpen,G.shutterSpeed*dt);
 }
 function advance(seconds){
  active();number(seconds,0,3600,'seconds');let remaining=seconds;
  while(remaining>1e-12){
   const motion=Math.abs(s.angle-s.angleSet)>1e-10||Math.abs(s.shutterPosition-(s.shutter?G.shutterClosed:G.shutterOpen))>1e-10;
   const dt=Math.min(remaining,motion?1/120:remaining);
   // Midpoint ray geometry during continuous finite-speed actuator motion.
   actuate(dt/2);optical();integrateCircuit(s,lastBeams,offset,dt);actuate(dt/2);
   s.time+=dt;remaining-=dt;audit();
  }
  s.evidence.push({step:s.action_index,time:s.time,...meterReading(s)});
  if(s.evidence.length>3000)s.evidence.splice(0,500);
 }
 function answer(a){
  active();const eh=Math.abs(a.h-device.h)/device.h,ep=Math.abs(a.phi-device.phi);
  const ok=Number.isFinite(a.h)&&Number.isFinite(a.phi)&&eh<=.03&&ep<=.06;
  s.result={score:ok?1:0,submitted:structuredClone(a),relativeHError:eh,phiError:ep};s.phase=ok?'success':'failure';
 }
 audit();
 return {state:s,turn,press,advance,answer,read:()=>meterReading(s),audit,optical,
  // All optical components are bolted down; translation and free rotation do
  // not bypass the worm drive, its travel stops, or the finite slew rate.
  pick(){},move(){},rotate(){},release(){s.held=null;},destroy(){destroyed=true;}};
}
