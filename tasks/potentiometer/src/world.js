import RAPIER from '../../core/vendor/rapier.mjs';
import {random,clamp} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {G,FIXTURES,FINE_ENVELOPE,TAP_ENVELOPE,finePosition,tapPosition,tapContact} from './geometry.js';
import {circuit,advanceDetector} from './physics.js';
let initialized;
export async function createPotentiometerWorld(config){
 const seed=common(config,'potentiometer'),rng=random(seed),instrument=keys(config.instrument??{},['detector'],'instrument'),initial=keys(config.initial??{},['emf','supply','drift','zeroError','resistivity','rheostat','fine','tapY','power','protected','cell','key'],'initial');
 const detector=instrument.detector??'analog';if(!['analog','digital'].includes(detector))throw Error('Invalid detector');
 for(const k of ['power','protected','key'])if(initial[k]!==undefined&&typeof initial[k]!=='boolean')throw Error('Invalid '+k);
 const cell=initial.cell??'standard';if(!['standard','unknown'].includes(cell))throw Error('Invalid cell');
 const s={task:'potentiometer',seed,instrument:{detector},unknown:number(initial.emf??(.95+rng()*.85),.5,2.2,'emf'),supplyBase:number(initial.supply??(4.2+rng()*.6),3.5,6,'supply'),drift:number(initial.drift??((rng()<.5?-1:1)*(8+rng()*7)*1e-6),-30e-6,30e-6,'drift'),zeroError:number(initial.zeroError??((rng()-.5)*1.4),-2,2,'zeroError'),zeroAdjust:0,resistivity:number(initial.resistivity??(1.2e-6+rng()*.2e-6),1e-6,1.5e-6,'resistivity'),wireVariation:Array.from({length:11},()=>({amplitude:.0004+rng()*.0006,phase:rng()*2*Math.PI})),rheostat:number(initial.rheostat??(90+rng()*75),10,350,'rheostat'),fine:number(initial.fine??(60+rng()*380),0,500,'fine'),tapY:number(initial.tapY??(-70+rng()*180),-80,120,'tapY'),power:initial.power??false,protected:initial.protected??true,cell,key:initial.key??false,pointer:0,pointerVelocity:0,time:0,held:null,phase:'active',action_index:0,result:null,clicks:[],evidence:[],maxPenetration:0};s.pointer=s.zeroError;
 initialized??=RAPIER.init();await initialized;const physics=new RAPIER.World({x:0,y:0,z:0}),stops=[],bodies={},colliders={};
 for(const f of FIXTURES.filter(f=>f.id.endsWith('-stop'))){const body=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...f.position));stops.push({id:f.id,c:physics.createCollider(RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2)),body)});}
 for(const [id,size,pos]of [['fine',FINE_ENVELOPE.size,finePosition(s)],['tap',TAP_ENVELOPE.size,tapPosition(s)]]){const b=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...pos));bodies[id]=b;colliders[id]=physics.createCollider(RAPIER.ColliderDesc.cuboid(...size.map(v=>v/2)),b);}
 function sync(){for(const [id,pos]of [['fine',finePosition(s)],['tap',tapPosition(s)]])bodies[id].setTranslation({x:pos[0],y:pos[1],z:pos[2]},false);physics.propagateModifiedBodyPositionsToColliders();}
 function audit(){let penetration=0;for(const [id,c]of Object.entries(colliders))for(const stop of stops){const contact=c.contactCollider(stop.c,0);if(contact)penetration=Math.max(penetration,-contact.distance);}s.maxPenetration=Math.max(s.maxPenetration,penetration);return {mode:'constrained-prismatic-shape-cast',max_penetration:penetration,max_recorded_penetration:s.maxPenetration,guideRadialClearance:.2,contactFootGap:s.key?0:2};}
 function sample(){audit();s.evidence.push({step:s.action_index,time:s.time,fine:s.fine,tapY:s.tapY,cell:s.cell,pointer:s.pointer,length:circuit(s).length});if(s.evidence.length>3000)s.evidence.splice(0,500);}
 function translate(id,amount){
  const axis=id==='fine'?'x':'y',key=id==='fine'?'fine':'tapY',lo=id==='fine'?0:-80,hi=id==='fine'?500:120,delta=clamp(s[key]+amount,lo,hi)-s[key];if(Math.abs(delta)<1e-10)return;
  const v={x:0,y:0,z:0};v[axis]=delta;let fraction=1;
  for(const stop of stops.filter(o=>o.id===(id==='fine'?'fine-stop':'tap-stop'))){const c=colliders[id].contactCollider(stop.c,.002);if(c&&c.distance<.002&&(stop.c.translation()[axis]-bodies[id].translation()[axis])*delta<=0)continue;const hit=colliders[id].castCollider(v,stop.c,{x:0,y:0,z:0},.001,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}
  s[key]+=delta*fraction;sync();sample();
 }
 function pick(id){if(['fine','tap'].includes(id))s.held=id;}
 function move(delta){if(s.held)translate(s.held,delta[s.held==='fine'?0:1]);}
 function release(){s.held=null;}
 function turn(id,turns){if(s.held)return;if(id==='rheostat')s.rheostat=clamp(s.rheostat+turns*480,10,350);else if(id==='zero')s.zeroAdjust=clamp(s.zeroAdjust+turns,-3,3);else if(id==='fine-screw')translate('fine',turns*2);sample();}
 function press(id){if(s.held)return;if(id==='power')s.power=!s.power;else if(id==='protect')s.protected=!s.protected;else if(id==='cell')s.cell=s.cell==='standard'?'unknown':'standard';else if(id==='key')s.key=!s.key;sample();}
 function advance(dt){advanceDetector(s,dt);sample();}
 function answer(a){const error=Math.abs(a.E-s.unknown)/s.unknown,ok=Number.isFinite(a.E)&&error<=.002;s.result={submitted:a,relativeError:error,tolerance:.002,score:ok?1:0};s.phase=ok?'success':'failure';}
 sync();sample();return {state:s,pick,move,release,turn,press,advance,answer,translate,audit,measurement:()=>circuit(s),destroy(){physics.free();}};
}
