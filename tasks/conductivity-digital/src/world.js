import RAPIER from '../../core/vendor/rapier.mjs';
import {THREE} from '../shared/stage.js';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {DISC,HOT,parts,fixtures,qpose} from './geometry.js';
import {network,thermalEnergy,advanceThermal,reading,power} from './physics.js';
let initialized;const xyz=['x','y','z'],v3=a=>({x:a[0],y:a[1],z:a[2]}),zero={x:0,y:0,z:0};
export async function createConductivityWorld(config){
 const seed=common(config,'conductivity'),rng=random(seed),inst=keys(config.instrument??{},['meter','timer'],'instrument'),i=keys(config.initial??{},['k','thickness','convection','emissivity','ambient','temperature','sampleDensity','sampleCp','setpoint','power','poses','cells'],'initial'),meter=inst.meter??'digital',timer=inst.timer??meter;if(!['digital','analog'].includes(meter)||!['digital','analog'].includes(timer))throw Error('Invalid instrument');
 const ambient=number(i.ambient??20+rng()*6,15,30,'ambient'),thickness=number(i.thickness??Math.round((1.5+rng()*1.5)*100)/100,1.5,3,'thickness'),cells=number(i.cells??5,2,12,'cells');if(!Number.isInteger(cells))throw Error('cells must be an integer');
 const s={task:'conductivity',seed,instrument:{meter,timer},ambient,h:number(i.convection??7+rng()*6,2,20,'convection'),emissivity:number(i.emissivity??.08,0,1,'emissivity'),sample:{k:number(i.k??.08+rng()*.2,.04,.6,'k'),thickness,cells,density:number(i.sampleDensity??1100,500,2500,'sampleDensity'),cp:number(i.sampleCp??1000,500,2000,'sampleCp')},setpoint:number(i.setpoint??60,40,110,'setpoint'),power:i.power??false,time:0,clock:0,running:false,held:null,phase:'active',action_index:0,result:null,clicks:[],evidence:[],poses:{},maxPenetration:0};if(typeof s.power!=='boolean')throw Error('Invalid power');keys(i.poses??{},['hot','sample'],'poses');
 for(const [id,initial]of [['hot',[150,-20,6.002]],['sample',[-20,-70,thickness/2+.002]]]){const p={x:initial[0],y:initial[1],z:initial[2],pitch:0,yaw:0,roll:0,...keys(i.poses?.[id]??{},['x','y','z','pitch','yaw','roll'],'pose')};for(const [key,v]of Object.entries(p)){const bounds={x:[-400,400],y:[-210,260],z:[0,380],pitch:[-180,180],yaw:[-180,180],roll:[-180,180]}[key];number(v,...bounds,'pose.'+key);}s.poses[id]=p;}
 const t=number(i.temperature??ambient,0,120,'temperature');s.temperatures=Array(cells+2).fill(t);s.indication={hot:t,cold:t};s.energy={initial:thermalEnergy(s),input:0,environment:0,residual:0,maxResidual:0};
 initialized??=RAPIER.init();await initialized;const world=new RAPIER.World(zero),obstacles=[],bodies={};
 function descriptor(f){return (f.type==='box'?RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2)):RAPIER.ColliderDesc.cylinder(f.length/2,f.r).setRotation(f.axis==='y'?{x:0,y:0,z:0,w:1}:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2})).setTranslation(...f.pos);}
 for(const f of fixtures(s.instrument))obstacles.push({c:world.createCollider(descriptor(f)),tag:f.tag});
 for(const id of ['hot','sample']){const b=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()),colliders=parts(id,s).map(f=>world.createCollider(descriptor(f),b));bodies[id]={b,colliders};}
 function sync(){for(const [id,p]of Object.entries(s.poses)){bodies[id].b.setTranslation(v3(xyz.map(k=>p[k])),false);bodies[id].b.setRotation(qpose(p),false);}world.propagateModifiedBodyPositionsToColliders();}
 const targets=id=>[...obstacles,...Object.entries(bodies).filter(([key])=>key!==id).flatMap(([key,o])=>o.colliders.map(c=>({c,tag:key})))];
 function penetration(id){let max=0;for(const c of bodies[id].colliders)for(const o of targets(id)){const h=c.contactCollider(o.c,0);if(h)max=Math.max(max,-h.distance);}return max;}
 function audit(){const max=Math.max(...Object.keys(bodies).map(penetration));s.maxPenetration=Math.max(s.maxPenetration,max);return {model:'Rapier swept compound solids and conservative finite-volume thermal energy',max_penetration:max,max_recorded_penetration:s.maxPenetration,energy_residual:s.energy.residual,max_energy_residual:s.energy.maxResidual};}
 function translate(id,delta){const p=s.poses[id],limits=[[-410,410],[-210,260],[0,380]],d=delta.map((x,j)=>clamp(p[xyz[j]]+x,...limits[j])-p[xyz[j]]),speed=Math.hypot(...d);if(speed<1e-10)return;let fraction=1;for(const c of bodies[id].colliders)for(const o of targets(id)){const contact=c.contactCollider(o.c,.006);if(contact){const approach=contact.normal1.x*d[0]+contact.normal1.y*d[1]+contact.normal1.z*d[2];if(approach<=speed*.001)continue;if(contact.distance<=.0025){fraction=0;continue;}}const h=c.castCollider(v3(d),o.c,zero,.002,1,false);if(h&&h.time_of_impact>=0)fraction=Math.min(fraction,h.time_of_impact);}xyz.forEach((k,j)=>p[k]+=d[j]*fraction);sync();audit();}
 function pick(id){if(bodies[id])s.held=id;}
 function settle(){for(let pass=0;pass<2;pass++)for(const id of Object.keys(bodies).filter(id=>id!==s.held).sort((a,b)=>s.poses[a].z-s.poses[b].z))translate(id,[0,0,-650]);}
 function move(d){if(s.held){translate(s.held,d);settle();}}
 function rotate(a){if(!s.held)return;const id=s.held,p=s.poses[id],start={...p};let last={...p};const count=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.4));for(let i=1;i<=count;i++){for(const k of ['pitch','yaw','roll'])p[k]=start[k]+(a[k]??0)*i/count;sync();if(penetration(id)>.0018){const stop={...p};let low=0,high=1;for(let j=0;j<16;j++){const f=(low+high)/2;for(const k of ['pitch','yaw','roll'])p[k]=last[k]+(stop[k]-last[k])*f;sync();if(penetration(id)>.0018)high=f;else low=f;}for(const k of ['pitch','yaw','roll'])p[k]=last[k]+(stop[k]-last[k])*low;sync();break;}last={...p};}audit();settle();}
 function release(){if(s.held){s.held=null;settle();}}
 function press(id){if(id==='power')s.power=!s.power;if(id==='start')s.running=!s.running;if(id==='reset'&&!s.running)s.clock=0;}
 function turn(id,turns){if(id==='setpoint')s.setpoint=clamp(s.setpoint+turns*10,40,110);}
 function advance(seconds){advanceThermal(s,seconds);s.evidence.push({step:s.action_index,time:s.time,readings:reading(s),contacts:network(s).contacts,heaterPower:power(s,s.temperatures.at(-1))});if(s.evidence.length>1000)s.evidence.splice(0,200);}
 function answer(a){const error=Math.abs(a.k-s.sample.k)/s.sample.k,ok=Number.isFinite(a.k)&&error<=.08;s.result={submitted:a,relativeError:error,tolerance:.08,score:ok?1:0};s.phase=ok?'success':'failure';}
 sync();if(audit().max_penetration>.002){world.free();throw Error('Initial geometry intersects');}settle();
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,reading:()=>reading(s),network:()=>network(s),destroy(){world.free();}};
}
