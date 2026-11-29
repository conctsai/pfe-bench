import {random,clamp} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {circuit,resistance,advanceDetector} from './physics.js';
export function createBridgeWorld(config){
 const seed=common(config,'bridge'),rng=random(seed),instrument=keys(config.instrument??{},['detector'],'instrument'),initial=keys(config.initial??{},['resistance','armError','zeroError','voltage','dials','power','protected','swap'],'initial');
 const detector=instrument.detector??'analog';if(!['analog','digital'].includes(detector))throw Error('Invalid detector');
 const dials=initial.dials??Array.from({length:5},()=>Math.floor(rng()*9));if(!Array.isArray(dials)||dials.length!==5)throw Error('Invalid dials');dials.forEach(v=>number(v,0,9,'dial'));
 for(const k of ['power','protected','swap'])if(initial[k]!==undefined&&typeof initial[k]!=='boolean')throw Error('Invalid '+k);
 const s={task:'bridge',seed,instrument:{detector},unknown:number(initial.resistance??(350+rng()*8200),100,9500,'resistance'),armError:number(initial.armError??((rng()<.5?-1:1)*(.004+rng()*.008)),-.015,.015,'armError'),zeroError:number(initial.zeroError??((rng()-.5)*.2),-.25,.25,'zeroError'),voltage:number(initial.voltage??(2.7+rng()*.6),1,6,'voltage'),dials:[...dials],power:initial.power??false,protected:initial.protected??true,swap:initial.swap??false,key:false,zeroAdjust:0,pointer:0,pointerVelocity:0,time:0,action_index:0,phase:'active',held:null,result:null,clicks:[],evidence:[]};
 s.pointer=s.zeroError;
 function turn(id,turns){if(id?.startsWith('dial:')){const i=Number(id.split(':')[1]);if(i>=0&&i<5)s.dials[i]=clamp(s.dials[i]+turns*12,0,9);}else if(id==='zero')s.zeroAdjust=clamp(s.zeroAdjust+turns*.2,-.4,.4);}
 function press(id){if(id==='power')s.power=!s.power;if(id==='protect')s.protected=!s.protected;if(id==='swap')s.swap=!s.swap;if(id==='key')s.key=!s.key;}
 function advance(dt){advanceDetector(s,dt);s.evidence.push({time:s.time,standard:resistance(s),current:circuit(s).current,pointer:s.pointer,swap:s.swap});if(s.evidence.length>5000)s.evidence.splice(0,1000);}
 function answer(a){const error=Math.abs(a.R-s.unknown)/s.unknown,ok=Number.isFinite(a.R)&&error<=.003;s.result={score:ok?1:0,target:s.unknown,submitted:a,relativeError:error};s.phase=ok?'success':'failure';}
 return {state:s,turn,press,advance,answer,measurement:()=>({standard:resistance(s),...circuit(s)}),audit:()=>0,destroy(){}};
}
