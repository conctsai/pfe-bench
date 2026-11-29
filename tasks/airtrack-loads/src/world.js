import RAPIER from '../../core/vendor/rapier.mjs';
import {random} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {TRACK,CART,GATE,FIXED,SUPPORT_X,trackPoint,hangerPoint,cartDrop} from './geometry.js';
import {coefficients,evolve,crossingTime,timerReadings,rad} from './physics.js';
import {initialWeights} from '../airtrack-loads/geometry.js';
import {makeBallast} from '../airtrack-loads/ballast.js';
let initialized;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),v3=p=>({x:p[0],y:p[1],z:p[2]});
export async function createAirtrackWorld(config){
 const loads=config.task==='airtrack-loads',task=loads?'airtrack-loads':'airtrack';
 const seed=common(config,task),rng=random(seed),instrument=keys(config.instrument??{},['timer'],'instrument'),initial=keys(config.initial??{},['mass','hangingMass','pulleyEquivalent','slope','drag','cartX','flagWidth','gates','gateLocks','air','power',...(loads?['gravity']:[])],'initial');
 const timer=instrument.timer??'dual';if(!['dual','counter'].includes(timer))throw Error('Invalid timer');
 const mass=number(initial.mass??(.18+rng()*.28),.16,.5,'mass'),hangingMass=number(initial.hangingMass??(loads?(timer==='dual'?.018:.020):timer==='dual'?.02:.01),loads?.016:.005,loads?.025:.04,'hangingMass'),pulleyEquivalent=number(initial.pulleyEquivalent??.001,0,.003,'pulleyEquivalent'),slope=number(initial.slope??((rng()-.5)*.28),-.3,.3,'slope'),drag=number(initial.drag??(loads?(.012+rng()*.008):(.00005+rng()*.00015)),0,loads?.03:.0005,'drag'),x=number(initial.cartX??(120+rng()*60),100,850,'cartX'),flagWidth=number(initial.flagWidth??(timer==='dual'?30:40),20,50,'flagWidth');
 const gates=initial.gates??[340+Math.round(rng()*20),690+Math.round(rng()*20)],locks=initial.gateLocks??[1,1];if(!Array.isArray(gates)||gates.length!==2||!Array.isArray(locks)||locks.length!==2)throw Error('Invalid gates');gates.forEach(v=>number(v,200,830,'gate position'));locks.forEach(v=>number(v,0,1,'gate lock'));if(gates[1]-gates[0]<90)throw Error('Gate carriages overlap');
 for(const k of ['air','power'])if(initial[k]!==undefined&&typeof initial[k]!=='boolean')throw Error('Invalid '+k);
 const s={task,seed,instrument:{timer},mass,hangingMass,pulleyEquivalent,slope,drag,dryFriction:.12,x,v:0,flagWidth,gates:[...gates],gateLocks:[...locks],air:initial.air??false,power:initial.power??false,selector:0,levelTurns:0,time:0,timing:[{entry:null,duration:null},{entry:null,duration:null}],held:null,phase:'active',action_index:0,result:null,clicks:[],maxPenetration:0,collisions:0};
 if(loads){s.evidence=[];s.gravity=number(initial.gravity??(8.4+5*rng()),8.4,13.4,'gravity');s.ballast={baseMass:hangingMass,braked:false,weights:initialWeights()};}
 initialized??=RAPIER.init();await initialized;const world=new RAPIER.World({x:0,y:0,z:0});
 const rails=FIXED.map(f=>({f,c:world.createCollider(RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2000)))}));
 const cartParts=[...CART,{size:[flagWidth,2,30],pos:[0,0,357],material:'black'}],cart=cartParts.map(f=>({f,c:world.createCollider(RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2000)))}));
 const gateColliders=s.gates.map(()=>GATE.map(f=>({f,c:world.createCollider(RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2000)))})));
 const supports=SUPPORT_X.map(x=>({x,saddle:world.createCollider(RAPIER.ColliderDesc.cuboid(.04,.05,.004)),post:world.createCollider(RAPIER.ColliderDesc.cylinder(.03,.01))}));let lastSupportSlope=null;
 const supportSolids=supports.flatMap(o=>[{c:o.saddle},{c:o.post}]);
 const ballast=loads?makeBallast(world,s,(w,delta)=>{
  if(Math.min(w.position[0],w.position[0]+delta[0])>988)return [];
  return [...rails,...cart,...gateColliders.flat(),...supportSolids].map(o=>({c:o.c,tag:'apparatus'}));
 }):null;
 function sync(){const q={x:0,y:-Math.sin(rad(s.slope)/2),z:0,w:Math.cos(rad(s.slope)/2)};for(const {f,c}of rails){c.setTranslation(v3(trackPoint(s,f.pos).map(v=>v/1000)));c.setRotation(q);}for(const {f,c}of cart){c.setTranslation(v3(trackPoint(s,[s.x+f.pos[0],f.pos[1],f.pos[2]+cartDrop(s)]).map(v=>v/1000)));c.setRotation(q);}gateColliders.forEach((parts,i)=>{for(const {f,c}of parts){c.setTranslation(v3(trackPoint(s,[s.gates[i]+f.pos[0],f.pos[1],f.pos[2]]).map(v=>v/1000)));c.setRotation(q);}});if(lastSupportSlope!==s.slope){lastSupportSlope=s.slope;for(const {x,saddle,post}of supports){const p=trackPoint(s,[x,0,216]),top=p[2]-4;saddle.setTranslation(v3(p.map(v=>v/1000)));saddle.setRotation(q);post.setShape(new RAPIER.Cylinder((top-160)/2000,.01));post.setTranslation({x:x/1000,y:0,z:(top+160)/2000});post.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});}}ballast?.sync();}
 function audit(){const ballastPenetrationMm=ballast?.audit()??0;let max=ballastPenetrationMm;const check=(a,b)=>{const h=a.contactCollider(b,0);if(h)max=Math.max(max,-h.distance*1000);};for(const {c}of cart)for(const {c:d}of [...rails,...supportSolids,...gateColliders.flat()])check(c,d);for(const {c}of gateColliders.flat())for(const {c:d}of [...rails,...supportSolids])check(c,d);for(const {c}of gateColliders[0])for(const {c:d}of gateColliders[1])check(c,d);s.maxPenetration=Math.max(s.maxPenetration,max);return {model:'Newtonian constrained glider plus hanging load and pulley; Rapier solid swept contacts; optical edge timing',max_penetration:max,max_recorded_penetration:s.maxPenetration,air_gap_mm:1+cartDrop(s),gate_side_clearance_mm:10,flag_top_clearance_mm:26-cartDrop(s),gate_support_min_clearance_mm:15,hanger_floor_clearance_mm:hangerPoint(s)[2]-20+610,collisions:s.collisions,...(loads?{ballastPenetrationMm,seatedWeights:s.ballast.weights.filter(w=>w.seat).length}:{})};}
 function sweptCart(to){to=clamp(to,TRACK.min,TRACK.max);const delta=to-s.x;if(Math.abs(delta)<1e-10)return s.x;const velocity={x:delta/1000*Math.cos(rad(s.slope)),y:0,z:delta/1000*Math.sin(rad(s.slope))};let f=1;for(const {c}of cart)for(const {c:d}of [...rails,...supportSolids,...gateColliders.flat(),...(ballast?.obstacles()??[])]){if(d===rails[0].c)continue;/* The prismatic normal constraint handles the rail bearing contact. */const hit=c.castCollider(velocity,d,{x:0,y:0,z:0},.000002,1,false);if(hit)f=Math.min(f,hit.time_of_impact);}return s.x+delta*f;}
 function blocked(i,x=s.x){return Math.abs(x-s.gates[i])<s.flagWidth/2;}
 function resetTiming(){s.timing=[{entry:null,duration:null},{entry:null,duration:null}];}
 function gateEvents(oldX,oldV,dt,coef){if(!s.power)return;const end=evolve(oldX,oldV,dt,coef).x;if(Math.abs(end-oldX)<1e-12)return;const right=end>oldX;
  for(let i=0;i<2;i++){const entry=(s.gates[i]+(right?-1:1)*s.flagWidth/2)/1000,exit=(s.gates[i]+(right?1:-1)*s.flagWidth/2)/1000,record=s.timing[i];for(const [boundary,type]of [[entry,'entry'],[exit,'exit']])if(right?oldX<boundary&&end>=boundary:oldX>boundary&&end<=boundary){const time=s.time+crossingTime(oldX,oldV,dt,coef,boundary);if(type==='entry'&&record.entry===null)record.entry=time;else if(type==='exit'&&record.entry!==null&&record.duration===null)record.duration=time-record.entry;}}
 }
 function pick(id){if(ballast?.pick(id))return;if(id==='cart'||/^gate[12]$/.test(id??'')){s.held=id;if(id==='cart')s.v=0;}}
 function move(d){if(!s.held)return;if(ballast?.move(d)){audit();return;}const dx=d[0]*Math.cos(rad(s.slope))+d[2]*Math.sin(rad(s.slope));if(s.held==='cart'){if(s.ballast?.braked)return;s.x=sweptCart(s.x+dx);s.v=0;}else{const i=Number(s.held.at(-1))-1;if(s.gateLocks[i]>.02)return;const low=i?Math.max(200,s.gates[0]+90):200,high=i?830:Math.min(830,s.gates[1]-90);s.gates[i]=clamp(s.gates[i]+dx,low,high);}sync();audit();}
 function turn(id,turns){if(id==='level'){const next=clamp(s.slope+turns*.08,-.3,.3);s.levelTurns+=(next-s.slope)/.08;s.slope=next;sync();}else if(id==='selector')s.selector=clamp(s.selector+turns*4,0,2);else if(/^gate[12]:lock$/.test(id??'')){const i=Number(id[4])-1;s.gateLocks[i]=clamp(s.gateLocks[i]+turns,0,1);}audit();}
 function press(id){if(id==='brake'){ballast?.brake();return;}if(id==='air'){s.air=!s.air;sync();audit();}if(id==='power'){s.power=!s.power;resetTiming();}if(id==='reset')resetTiming();}
 function advance(seconds){for(let elapsed=0;elapsed<seconds-1e-12;){const dt=Math.min(.001,seconds-elapsed);if(s.held!=='cart'&&!s.ballast?.braked){const old=s.x/1000,coef=coefficients(s),next=evolve(old,s.v,dt,coef);if(!s.air&&s.v*next.v<0){s.v=0;}else{const desired=next.x*1000,bounded=sweptCart(desired),fraction=Math.abs(desired-s.x)>1e-12?clamp((bounded-s.x)/(desired-s.x),0,1):1;if(fraction<1-1e-7){const hitTime=crossingTime(old,s.v,dt,coef,bounded/1000);gateEvents(old,s.v,hitTime,coef);s.v=-evolve(old,s.v,hitTime,coef).v*.08;s.collisions++;}else{gateEvents(old,s.v,dt,coef);s.v=next.v;}s.x=bounded;sync();}}ballast?.advance(dt);s.time+=dt;elapsed+=dt;}audit();}
 function answer(a){if(loads){
  const relativeErrors={m:Math.abs(a.m-mass)/mass,g:Math.abs(a.g-s.gravity)/s.gravity};
  const ok=Number.isFinite(a.m)&&Number.isFinite(a.g)&&relativeErrors.m<=.03&&relativeErrors.g<=.03;
  s.result={score:ok?1:0,relativeErrors,submitted:a};s.phase=ok?'success':'failure';return;
 }const relativeError=Math.abs(a.m-mass)/mass,ok=Number.isFinite(a.m)&&a.m>0&&relativeError<=.025;s.result={score:ok?1:0,target:mass,relativeError,submitted:a};s.phase=ok?'success':'failure';}
 sync();if(audit().max_penetration>.001){world.free();throw Error('Initial solid intersection');}
 return {state:s,pick,move,rotate(a){if(ballast?.rotate(a.roll??0))audit();},release(){s.held=null;},turn,press,advance,answer,audit,readings:()=>timerReadings(s),blocked,destroy(){world.free();}};
}
