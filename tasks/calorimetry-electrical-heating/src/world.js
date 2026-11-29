import RAPIER from '../../core/vendor/rapier.mjs';
import {THREE} from '../shared/stage.js';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {fixtures,SPECIMEN as M,HOT,CUP,STIRRER} from './geometry.js';
import {advanceThermal,immersion,nativeReading,clockReading,energy} from './physics.js';
let initialized;const zero={x:0,y:0,z:0},xyz=['x','y','z'],v3=a=>({x:a[0],y:a[1],z:a[2]}),qpose=p=>new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch*Math.PI/180,p.yaw*Math.PI/180,p.roll*Math.PI/180));
export async function createCalorimetryWorld(config){
 const seed=common(config,'calorimetry'),rng=random(seed),instrument=keys(config.instrument??{},['thermometer','vessel'],'instrument'),initial=keys(config.initial??{},['specificHeat','metalMass','waterMass','cupCapacity','lossCoefficient','ambient','hotTemperature','waterTemperature','metalTemperature','pose','rpm','motorOn','thermalConductivity'],'initial');
 const thermometer=instrument.thermometer??'digital',vessel=instrument.vessel??(thermometer==='digital'?'jacketed':'foam');if(!['digital','analog'].includes(thermometer)||!['jacketed','foam'].includes(vessel))throw Error('Invalid instrument');
 // Draw all seeded defaults in the original order, even when a physical initial
 // condition is supplied. Loss/temperature overrides must not change X's target.
 const defaults={ambient:20+5*rng(),hot:76+10*rng(),waterMass:.105+Math.floor(rng()*25)/1000,loss:(vessel==='jacketed'?.45:.65)+rng()*.25,mass:.10+Math.floor(rng()*40)/1000,c:240+rng()*660};
 const ambient=number(initial.ambient??defaults.ambient,15,30,'ambient'),hotTemperature=number(initial.hotTemperature??defaults.hot,65,95,'hotTemperature'),Tw=number(initial.waterTemperature??ambient,15,35,'waterTemperature');
 const pose={x:HOT.x,y:HOT.y,z:HOT.rack+M.height/2+.003,pitch:0,yaw:0,roll:0,...keys(initial.pose??{},['x','y','z','pitch','yaw','roll'],'pose')};for(const [k,v]of Object.entries(pose))number(v,k==='z'?0:-500,k==='z'?400:500,'pose.'+k);
 const s={task:'calorimetry',seed,instrument:{thermometer,vessel},ambient,hotTemperature,waterMass:number(initial.waterMass??defaults.waterMass,.09,.15,'waterMass'),cupCapacity:number(initial.cupCapacity??(vessel==='jacketed'?24:12),5,50,'cupCapacity'),lossCoefficient:number(initial.lossCoefficient??defaults.loss,0,1.1,'lossCoefficient'),cupConductance:25,waterTemperature:Tw,cupTemperature:Tw,probeTemperature:Tw,
  specimen:{mass:number(initial.metalMass??defaults.mass,.08,.16,'metalMass'),c:number(initial.specificHeat??defaults.c,200,1000,'specificHeat'),temperature:number(initial.metalTemperature??ambient,10,100,'metalTemperature'),pose},rpm:number(initial.rpm??0,0,600,'rpm'),motorOn:initial.motorOn??false,stalled:false,stirAngle:0,clockElapsed:0,clockRunning:false,time:0,externalEnergy:0,heatLoss:0,bathEnergy:0,airEnergy:0,held:null,action_index:0,phase:'active',clicks:[],result:null,maxPenetration:0,evidence:[]};
 if(typeof s.motorOn!=='boolean')throw Error('Invalid motorOn');
 if(initial.thermalConductivity!==undefined){s.thermalConductivity=number(initial.thermalConductivity,.1,5000,'thermalConductivity');s.metalCells=Array(8).fill(s.specimen.temperature);s.waterLayers=[Tw,Tw];}
 s.initialEnergy=energy(s);
 initialized??=RAPIER.init();await initialized;const world=new RAPIER.World(zero),obstacles=[];
 for(const f of fixtures(s.instrument)){
  let d;if(f.type==='box')d=RAPIER.ColliderDesc.cuboid(...f.size.map(x=>x/2));else if(f.type==='cylinder'){d=RAPIER.ColliderDesc.cylinder(f.length/2,f.r);if(f.axis!=='y')d=d.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});}else d=RAPIER.ColliderDesc.convexHull(new Float32Array(f.vertices.flat()));obstacles.push({tag:f.tag,c:world.createCollider(d.setTranslation(...f.pos))});
 }
 const rotor=world.createCollider(RAPIER.ColliderDesc.cuboid(...STIRRER.size.map(x=>x/2)).setTranslation(...STIRRER.pos));obstacles.push({tag:'stirrer',c:rotor});
 const rotorEnvelope=world.createCollider(RAPIER.ColliderDesc.cylinder(STIRRER.size[2]/2+.004,Math.hypot(...STIRRER.size.slice(0,2))/2+.004).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}).setTranslation(...STIRRER.pos));
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()),parts=[];
 for(const [r,length,z]of [[M.r,M.height,0],[M.shaftR,M.shaftLength,M.shaftZ],[M.gripR,M.gripLength,M.gripZ]])parts.push(world.createCollider(RAPIER.ColliderDesc.cylinder(length/2,r).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}).setTranslation(0,0,z),body));
 function rotorAngle(a){rotor.setRotation({x:0,y:0,z:Math.sin(a/2),w:Math.cos(a/2)});}
 function sync(){body.setTranslation(v3(xyz.map(k=>pose[k])),false);body.setRotation(qpose(pose),false);rotorAngle(s.stirAngle);world.propagateModifiedBodyPositionsToColliders();}
 function penetration(){let max=0;for(const c of parts)for(const o of obstacles){const h=c.contactCollider(o.c,0);if(h)max=Math.max(max,-h.distance);}return max;}
 function audit(){let p=penetration();for(const o of obstacles)if(o.c!==rotor){const c=rotor.contactCollider(o.c,0);if(c)p=Math.max(p,-c.distance);}s.maxPenetration=Math.max(s.maxPenetration,p);return {model:s.metalCells?'Rapier swept specimen and rotating stir bar; axisymmetric 2-ring/4-slice solid, two liquid layers, uniform calibrated cup; conservative RK4':'Rapier swept specimen and rotating stir bar; area-dependent heat-transfer RK4 ODE',max_penetration:p,max_recorded_penetration:s.maxPenetration,stirrer_foot_clearance:12-1.4-Math.hypot(...STIRRER.size.slice(0,2))/2,stirrer_floor_clearance:20-STIRRER.size[2]/2-CUP.bottom,energy_balance_error:energy(s)-s.initialEnergy-s.externalEnergy,immersion:immersion(s)};}
 function translate(d){const speed=Math.hypot(...d);if(speed<1e-10)return;let fraction=1;
  for(const c of parts)for(const o of obstacles){const h=c.contactCollider(o.c,.006);if(h&&h.normal1.x*d[0]+h.normal1.y*d[1]+h.normal1.z*d[2]<=speed*.001)continue;const hit=c.castCollider(v3(d),o.c,zero,.003,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}
  xyz.forEach((k,i)=>pose[k]+=d[i]*fraction);sync();audit();
 }
 function pick(id){if(id==='specimen')s.held=id;}
 function move(d){if(s.held)translate(d);}
 function rotate(a){if(!s.held)return;const start={...pose};let last={...pose};const n=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.35));
  for(let i=1;i<=n;i++){for(const k of ['pitch','yaw','roll'])pose[k]=start[k]+(a[k]??0)*i/n;sync();if(penetration()>.0015){const stop={...pose};let lo=0,hi=1;for(let j=0;j<18;j++){const t=(lo+hi)/2;for(const k of ['pitch','yaw','roll'])pose[k]=last[k]+(stop[k]-last[k])*t;sync();if(penetration()>.0015)hi=t;else lo=t;}for(const k of ['pitch','yaw','roll'])pose[k]=last[k]+(stop[k]-last[k])*lo;sync();break;}last={...pose};}audit();
 }
 function release(){if(s.held){translate([0,0,-500]);s.held=null;}}
 function turn(id,t){if(id==='speed')s.rpm=clamp(s.rpm+100*t,0,600);}
 function press(id){if(id==='motor')s.motorOn=!s.motorOn;if(id==='clock')s.clockRunning=!s.clockRunning;if(id==='resetClock'){s.clockElapsed=0;s.clockRunning=false;}}
 function advance(t){
  s.stalled=false;const omega=s.motorOn?s.rpm*Math.PI/30:0,start=s.stirAngle;
  // Cheap swept-volume broad phase; normal upright placement clears the rotor.
  if(omega>0&&parts.some(c=>c.contactCollider(rotorEnvelope,0))){
   let stop=null,previous=start;const extent=Math.min(omega*t,2*Math.PI),n=Math.max(1,Math.ceil(extent/(Math.PI/360)));
   for(let i=1;i<=n;i++){const angle=start+extent*i/n;rotorAngle(angle);if(parts.some(c=>{const h=c.contactCollider(rotor,.003);return h&&h.distance<.002;})){stop=previous;break;}previous=angle;}
   rotorAngle(start);
   if(stop!==null){const dt=(stop-start)/omega;advanceThermal(s,dt);s.stalled=true;advanceThermal(s,t-dt);}else advanceThermal(s,t);
  }else advanceThermal(s,t);
  rotorAngle(s.stirAngle);audit();s.evidence.push({step:s.action_index,time:s.time,clock:clockReading(s),reading:nativeReading(s,'cup'),energyBalance:energy(s)-s.initialEnergy-s.externalEnergy});if(s.evidence.length>2500)s.evidence.splice(0,500);
 }
 function answer(a){const error=Math.abs(a.c-s.specimen.c),tolerance=.05*s.specimen.c,ok=Number.isFinite(a.c)&&error<=tolerance;s.result={submitted:a,error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';}
 sync();if(audit().max_penetration>.002){world.free();throw Error('Initial geometry intersects');}
 function read(){return {hot:nativeReading(s,'hot'),T:nativeReading(s,'cup'),ambient:nativeReading(s,'ambient'),t:clockReading(s),mass:Number(s.specimen.mass.toFixed(4)),waterMass:Number(s.waterMass.toFixed(4)),cupCapacity:Number(s.cupCapacity.toFixed(1)),resolution:s.instrument.thermometer==='digital'?.01:.05,rpm:Math.round(s.rpm),motorOn:s.motorOn,stalled:s.stalled};}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,read,reading:id=>nativeReading(s,id),measurement:()=>({wet:immersion(s),clock:clockReading(s)}),destroy(){world.free();}};
}
