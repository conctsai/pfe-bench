import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {modalParameters,evolve,EXPOSURE,MODES,nativeFrequency,observedAmplitude,observedModeAmplitude} from './physics.js';
import {fixedParts,carriageParts,stiffCarriageParts,END_MIN,END_MAX,massZ} from './geometry.js';
let initialized;const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),v3=v=>({x:v[0],y:v[1],z:v[2]});
export async function createStringWorld(config){
 const stiff=config.task==='string-stiffness',task=stiff?'string-stiffness':'string';
 const seed=common(config,task),rng=random(seed);
 const instrument=keys(config.instrument??{},stiff?['frequency','specimen']:['frequency'],'instrument');
 const initial=keys(config.initial??{},['mu','mass','endX','frequency','drive','damping','locked','power',...(stiff?['B','radius']:[])],'initial');
 const frequencyType=instrument.frequency??'digital';
 if(!['digital','mechanical'].includes(frequencyType))throw Error('Invalid frequency instrument');
 const specimen=instrument.specimen??(frequencyType==='digital'?'bare':'coated');
 if(stiff&&!['bare','coated'].includes(specimen))throw Error('Invalid specimen');
 const mu=stiff
  ? number(initial.mu??(specimen==='bare'?.003+.0024*rng():.00225+.0019*rng()),.0022,.0058,'mu')
  : number(initial.mu??(.001+rng()*.0013),.0008,.0025,'mu');
 const s={task,seed,instrument:stiff?{frequency:frequencyType,specimen}:{frequency:frequencyType},mu,
  mass:number(initial.mass??([.1,.15,.2][Math.floor(rng()*3)]),.1,.2,'mass'),
  endX:number(initial.endX??Math.round(760+rng()*180),END_MIN,END_MAX,'endX'),
  frequency:number(initial.frequency??(30+rng()*30),5,180,'frequency'),
  drive:number(initial.drive??(stiff?.012:.015),0,stiff?.012:.02,'drive'),
  damping:number(initial.damping??3,2,5,'damping'),locked:number(initial.locked??1,0,1,'locked'),
  power:initial.power??false,time:0,phaseAngle:0,q:Array(MODES).fill(0),v:Array(MODES).fill(0),
  exposure:Array.from({length:129},()=>Array(MODES).fill(0)),held:null,action_index:0,phase:'active',
  result:null,clicks:[],maxPenetration:0,
 };
 if(stiff){
  s.B=number(initial.B??(specimen==='bare'?.0023+.0038*rng():.00145+.0035*rng()),.0012,.009,'B');
  s.radius=number(initial.radius??(specimen==='bare'?.39+.07*rng():.49+.11*rng()),.32,.66,'radius');
 }
 if(typeof s.power!=='boolean')throw Error('Invalid power');
 initialized??=RAPIER.init();await initialized;const engine=new RAPIER.World({x:0,y:0,z:0}),fixed=[];
 const collider=f=>(f.size?RAPIER.ColliderDesc.cuboid(...f.size.map(x=>x/2))
  :RAPIER.ColliderDesc.cylinder(f.length/2,f.r)).setTranslation(...f.p);
 for(const f of fixedParts(stiff)){
  if(!stiff&&(f.id==='backboard'||f.id==='ruler'))continue;
  fixed.push(engine.createCollider(collider(f)));
 }
 let moving=[],massCollider=null;
 function sync(){
  for(const c of moving)engine.removeCollider(c,true);
  moving=(stiff?stiffCarriageParts(s.endX):carriageParts(s.endX)).map(f=>engine.createCollider(collider(f)));
  moving.push(engine.createCollider(RAPIER.ColliderDesc.cylinder(3.2,22).setTranslation(s.endX,0,180)));
  massCollider=engine.createCollider(RAPIER.ColliderDesc.cylinder(15,14).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}).setTranslation(s.endX+20,0,massZ(s)));
  moving.push(massCollider);
  engine.propagateModifiedBodyPositionsToColliders();
 }
 function audit(){let penetration=0;for(const c of moving)for(const f of fixed){const h=c.contactCollider(f,0);if(h)penetration=Math.max(penetration,-h.distance);}for(const c of moving)if(c!==massCollider){const h=massCollider.contactCollider(c,0);if(h)penetration=Math.max(penetration,-h.distance);}s.maxPenetration=Math.max(s.maxPenetration,penetration);return {model:stiff?'32 damped tensioned bending modes; pinned clevises; swept Rapier carriage':'32 damped string modes with finite driver contact; swept Rapier carriage; ideal massless pulley',max_penetration:penetration,max_recorded_penetration:s.maxPenetration,rail_clearance:.02,mass_floor_clearance:massZ(s)-18+300,shaft_bore_clearance:.15,pulley_contact_envelope:'conservative solid cylinder; bore clearance checked analytically'};}
 function pick(id){if(id==='carriage')s.held=id;}
 function move(delta){if(s.held!=='carriage'||s.locked>.5)return;const requested=clamp(s.endX+delta[0],END_MIN,END_MAX)-s.endX;if(!requested)return;let fraction=1;
 for(const c of moving)for(const f of fixed){const hit=c.castCollider({x:requested,y:0,z:c===massCollider?requested:0},f,{x:0,y:0,z:0},.0001,1,false);if(hit){const cp=c.translation(),fp=f.translation();if((fp.x-cp.x)*requested>0)fraction=Math.min(fraction,hit.time_of_impact);}}
 s.endX=clamp(s.endX+requested*fraction,END_MIN,END_MAX);sync();audit();}
 function release(){s.held=null;}
 function rotate(){}
 function turn(id,turns){if(s.held)return;if(id==='frequency')s.frequency=clamp(s.frequency+turns,5,180);if(id==='coarse')s.frequency=clamp(s.frequency+20*turns,5,180);if(id==='drive')s.drive=clamp(s.drive+turns*.005,0,stiff?.012:.02);if(id==='lock')s.locked=clamp(s.locked+turns,0,1);}
 function press(id){if(id==='power'&&!s.held)s.power=!s.power;}
 function advance(seconds){if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid time');if(!seconds)return;const p=modalParameters(s),startQ=s.q.slice(),startV=s.v.slice(),phase=s.phaseAngle;
 const final=evolve(startQ,startV,p,s.frequency,phase,seconds);s.q=final.q;s.v=final.v;
 s.exposure=Array.from({length:129},(_,i)=>evolve(startQ,startV,p,s.frequency,phase,Math.max(0,seconds-EXPOSURE+i*EXPOSURE/128)).q);
 if(stiff)s.exposureReading={duration:seconds,frequency:nativeFrequency(s)};
 s.phaseAngle=(phase+2*Math.PI*s.frequency*seconds)%(2*Math.PI);s.time+=seconds;
 }
 function answer(a){
  if(stiff){
   const relativeErrors={mu:Math.abs(a.mu/s.mu-1),B:Math.abs(a.B/s.B-1)};
   const tolerance={mu:.03,B:.08},ok=relativeErrors.mu<=tolerance.mu&&relativeErrors.B<=tolerance.B;
   s.result={score:Number(ok),relativeErrors,tolerance,submitted:a};s.phase=ok?'success':'failure';
   return;
  }
  const error=Math.abs(a.mu-s.mu)/s.mu,ok=Number.isFinite(a.mu)&&error<=.03;
  s.result={score:ok?1:0,target:s.mu,relativeError:error,submitted:a};s.phase=ok?'success':'failure';
 }
 sync();if(audit().max_penetration>.002){engine.free();throw Error('Initial collision');}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,read:()=>({frequency:nativeFrequency(s),amplitude:observedAmplitude(s)}),readMode:n=>observedModeAmplitude(s,n),destroy(){engine.free();}};
}
