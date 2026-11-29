import RAPIER from '../../core/vendor/rapier.mjs';
import {THREE} from '../shared/stage.js';
import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {fixtures,markerParts,BALL_X,TUBES,MATERIAL_DENSITY} from './geometry.js';
import {integrate,reynolds,wetFraction,clockReading,faxen} from './physics.js';
import {stationSolids,STATION,PITCH,RANGE} from './micrometer-geometry.js';
let initialized;const zero={x:0,y:0,z:0},v3=a=>({x:a[0],y:a[1],z:a[2]}),arr=v=>[v.x,v.y,v.z],round=(x,n=100)=>Math.round(x*n)/n;
function bounds(f){const half=f.type==='box'?f.size.map(v=>v/2):f.type==='cylinder'?(f.axis==='x'?[f.length/2,f.r,f.r]:f.axis==='y'?[f.r,f.length/2,f.r]:[f.r,f.r,f.length/2]):null;return half?{min:f.pos.map((v,i)=>v-half[i]),max:f.pos.map((v,i)=>v+half[i])}:{min:[0,1,2].map(i=>f.pos[i]+Math.min(...f.vertices.map(v=>v[i]))),max:[0,1,2].map(i=>f.pos[i]+Math.max(...f.vertices.map(v=>v[i])))};}
const overlaps=(a,b)=>a.min.every((v,i)=>v<=b.max[i]&&a.max[i]>=b.min[i]);
const swept=(b,d=[0,0,0],padding=.01)=>({min:b.min.map((v,i)=>v+Math.min(0,d[i])-padding),max:b.max.map((v,i)=>v+Math.max(0,d[i])+padding)});
export async function createViscosityWorld(config){
 const task=config.task,dual=task==='viscosity-density',seed=common(config,dual?'viscosity-density':'viscosity'),rng=random(seed);
 const instrument=keys(config.instrument??{},dual?['timer','tube','materials']:['timer','material','diameterMeasurement'],'instrument');
 const pilot=instrument.diameterMeasurement==='micrometer';
 if(Object.hasOwn(instrument,'diameterMeasurement')&&!pilot)throw Error('Invalid diameterMeasurement');
 const initial=keys(config.initial??{},['eta','fluidDensity','ballDiameters','temperature','markers','poses','velocities','clock','running',...(pilot?['micrometerOpening','micrometerZeroError','micrometerLocked']:[])],'initial');
 const timer=instrument.timer??'digital',material=instrument.material??'steel',tubeKind=instrument.tube??(dual&&timer==='analog'?'narrow':'wide');
 const materials=dual?(instrument.materials??(timer==='analog'?['steel','glass','brass']:['brass','glass','steel'])):Array(3).fill(material);
 if(!['digital','analog'].includes(timer)||!Object.hasOwn(TUBES,tubeKind)||!Array.isArray(materials)||materials.length!==3||materials.some(m=>!Object.hasOwn(MATERIAL_DENSITY,m)))throw Error('Invalid instrument');
 if(dual&&new Set(materials).size!==3)throw Error('Use one sphere of each calibrated material');
 const tube={...TUBES[tubeKind]};
 if(dual)tube.probeTop=tube.top+8;
 const diameters=initial.ballDiameters??[round(2.8+rng()*.15),round((dual?3.85:3.3)+rng()*.2),round(3.8+rng()*.2)];
 if(!Array.isArray(diameters)||diameters.length!==3)throw Error('Three calibrated ball diameters required');
 diameters.forEach(v=>number(v,2.5,4.2,'ballDiameters'));
 const markers=keys(initial.markers??{},['upper','lower'],'markers'),poses=keys(initial.poses??{},['ball:1','ball:2','ball:3'],'poses'),velocities=keys(initial.velocities??{},['ball:1','ball:2','ball:3'],'velocities');
 const rho=dual?number(initial.fluidDensity??Math.round(1050+rng()*400),1050,1450,'fluidDensity'):undefined;
 const s={task,seed,instrument:dual?{timer,tube:tubeKind,materials:[...materials]}:{timer,material},
  tube,eta:number(initial.eta??(2+rng()*1.6),1.8,3.8,'eta'),
  fluidDensity:dual?rho:number(initial.fluidDensity??Math.round(1190+rng()*80),1100,1300,'fluidDensity'),
  temperature:number(initial.temperature??round(18+rng()*7,10),10,35,'temperature'),balls:{},
  markers:{upper:number(markers.upper??round(405+rng()*15),70,500,'upper marker'),lower:number(markers.lower??round(180+rng()*20),70,500,'lower marker')},
  knobAngles:{upper:0,lower:0},held:null,time:0,clock:number(initial.clock??0,0,3600,'clock'),
  running:initial.running??false,phase:'active',action_index:0,clicks:[],result:null,maxPenetration:0,maxRe:0,
  referenceMeasurements:[],
 };
 if(typeof s.running!=='boolean'||s.markers.upper-s.markers.lower<12.01)throw Error('Invalid initial marker/timer state');
 for(let i=0;i<3;i++){const id='ball:'+(i+1),r=diameters[i]/2,position=poses[id]??[BALL_X[i],-75,20+r+.002],velocity=velocities[id]??[0,0,0];for(const [name,a]of [['pose',position],['velocity',velocity]]){if(!Array.isArray(a)||a.length!==3)throw Error('Invalid '+name);a.forEach(v=>number(v,-1000,1000,name));}s.balls[id]={id,radius:r,material:materials[i],density:MATERIAL_DENSITY[materials[i]],position:[...position],velocity:[...velocity],orientation:[0,0,0,1]};}
 // Station settings follow the entire original initialization; no RNG draws.
 if(pilot){
  s.instrument.diameterMeasurement='micrometer';
  const setting=(key,fallback)=>Object.hasOwn(initial,key)?initial[key]:fallback;
  s.micrometer={opening:number(setting('micrometerOpening',10),0,RANGE,'micrometerOpening'),zeroError:number(setting('micrometerZeroError',0),-.1,.1,'micrometerZeroError'),locked:setting('micrometerLocked',false),ratchetAngle:0};
  if(typeof s.micrometer.locked!=='boolean')throw Error('Invalid micrometerLocked');
 }
 initialized??=RAPIER.init();await initialized;const world=new RAPIER.World(zero),obstacles=[],bodies={};
 function descriptor(f){if(f.type==='box')return RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2));if(f.type==='cylinder')return RAPIER.ColliderDesc.cylinder(f.length/2,f.r).setRotation(f.axis==='x'?{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2}:f.axis==='y'?{x:0,y:0,z:0,w:1}:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});return RAPIER.ColliderDesc.convexHull(new Float32Array(f.vertices.flat()));}
 const station=pilot?stationSolids(s.micrometer.zeroError):null;
 for(const f of [...fixtures(tube),...(station?.fixed??[])])obstacles.push({c:world.createCollider(descriptor(f).setTranslation(...f.pos)),box:bounds(f),tag:f.tag,surface:f});
 // Fixed frame/clamp joints are intentional assembly fits. They are NOT a
 // permission for the new station to intersect any original apparatus.
 let fixedStationPenetration=0;
 if(pilot)for(const a of obstacles.filter(o=>o.tag.startsWith('micrometer:')))for(const b of obstacles.filter(o=>!o.tag.startsWith('micrometer:')))if(overlaps(a.box,b.box)){const c=a.c.contactCollider(b.c,0);if(c)fixedStationPenetration=Math.max(fixedStationPenetration,-c.distance);}
 if(fixedStationPenetration>.002){world.free();throw Error('Station intersects original apparatus');}
 if(station){const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());bodies['micrometer:carriage']={body,parts:station.moving.map(f=>({c:world.createCollider(descriptor(f).setTranslation(...f.pos),body),box:bounds(f),tag:f.tag})),position:()=>[STATION[0],STATION[1],STATION[2]+s.micrometer.opening]};}
 for(const b of Object.values(s.balls)){const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());bodies[b.id]={body,parts:[{c:world.createCollider(RAPIER.ColliderDesc.ball(b.radius),body),box:{min:[-b.radius,-b.radius,-b.radius],max:[b.radius,b.radius,b.radius]},tag:b.id}],position:()=>b.position};}
 for(const id of ['upper','lower']){const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());bodies['marker:'+id]={body,parts:markerParts(tube).map(f=>({c:world.createCollider(descriptor(f).setTranslation(...f.pos),body),box:bounds(f),tag:'marker:'+id})),position:()=>[0,0,s.markers[id]]};}
 const worldBox=(o,p)=>({min:p.box.min.map((v,i)=>v+o.position()[i]),max:p.box.max.map((v,i)=>v+o.position()[i])});
 // Cache ONLY broad-phase bounds. Refresh at every pose sync; casts and
 // contact distances still use the actual Rapier collider on every operation.
 const targetCache=new Map();
 function sync(id){const o=bodies[id];o.body.setTranslation(v3(o.position()),false);if(s.balls[id]){const q=s.balls[id].orientation;o.body.setRotation({x:q[0],y:q[1],z:q[2],w:q[3]},false);}world.propagateModifiedBodyPositionsToColliders();for(const p of o.parts){p.worldTarget??={c:p.c,tag:p.tag,box:null};p.worldTarget.box=worldBox(o,p);}}
 function targets(id){if(!targetCache.has(id))targetCache.set(id,[...obstacles,...Object.entries(bodies).filter(([key])=>key!==id).flatMap(([key,o])=>o.parts.map(p=>p.worldTarget))]);return targetCache.get(id);}
 // Frictionless, inelastic contact: a released sphere may slide along a
 // contacted face, but all simultaneous contact normals constrain its motion.
 // The sweep and rendered solids, not a sphere-size lookup, determine stops.
 // A cylinder cap is exactly planar. GJK normals near sphere/cap tangency
 // carry float error that otherwise accumulates spurious lateral acceleration.
 // Use its geometric normal only when the sphere centre projects strictly
 // inside the actual cap and is outside the axial extent. No contact or stop
 // distance is replaced; Rapier still decides whether surfaces touch.
 function contactNormal(id,t,c){
  const b=s.balls[id],f=t.surface;
  if(b&&f?.type==='cylinder'){
   const axis=f.axis==='x'?0:f.axis==='y'?1:2,p=b.position.map((v,i)=>v-f.pos[i]);
   const radial2=p.reduce((sum,v,i)=>sum+(i===axis?0:v*v),0);
   if(radial2<(f.r-.005)**2&&Math.abs(p[axis])>=f.length/2){const n=[0,0,0];n[axis]=-Math.sign(p[axis]);return n;}
  }
  return arr(c.normal1);
 }
 function moveBody(id,delta,dynamic=false){
  const o=bodies[id],slide=dynamic&&pilot;let d=[...delta];
  const projectNormals=(v,normals)=>{let u=[...v];for(let k=0;k<16;k++)for(const n of normals){const dot=u.reduce((sum,x,i)=>sum+x*n[i],0);if(dot>0){const n2=n.reduce((sum,x)=>sum+x*x,0);u=u.map((x,i)=>x-dot*n[i]/n2);}}return u.map(x=>Math.abs(x)<1e-7?0:x);};
  function touching(candidates){const normals=[];for(const p of o.parts)for(const t of candidates)if(overlaps(swept(worldBox(o,p)),t.box)){const c=p.c.contactCollider(t.c,.0021);if(c&&c.distance<=.0021)normals.push(contactNormal(id,t,c));}return normals;}
  for(let iteration=0;iteration<(slide?6:1);iteration++){
   const candidates=targets(id);
   if(slide){const normals=touching(candidates);d=projectNormals(d,normals);s.balls[id].velocity=projectNormals(s.balls[id].velocity,normals);}
   const speed=Math.hypot(...d);if(speed<(slide?1e-10:1e-12))return;let fraction=1,touch=null;
   for(const p of o.parts){const b=swept(worldBox(o,p),d);for(const t of candidates){if(!overlaps(b,t.box))continue;const contact=p.c.contactCollider(t.c,.006);if(contact&&contact.normal1.x*d[0]+contact.normal1.y*d[1]+contact.normal1.z*d[2]<=speed*.00001)continue;if(contact&&contact.distance<=.00205){fraction=0;touch={p,t};continue;}const hit=p.c.castCollider(v3(d),t.c,zero,.002,1,true);if(hit&&hit.time_of_impact>=0&&hit.time_of_impact<fraction){fraction=hit.time_of_impact;touch={p,t};}}}
   if(s.balls[id])s.balls[id].position=s.balls[id].position.map((v,i)=>v+d[i]*fraction);
   else if(id==='micrometer:carriage')s.micrometer.opening+=d[2]*fraction;
   else if(id==='marker:upper'||id==='marker:lower')s.markers[id.split(':')[1]]+=d[2]*fraction;
   else throw Error('Unrouted moving body '+id);
   sync(id);
   if(dynamic&&touch){const b=s.balls[id],c=touch.p.c.contactCollider(touch.t.c,.02);
    if(slide){const normals=touching(candidates);if(c)normals.push(contactNormal(id,touch.t,c));b.velocity=normals.length?projectNormals(b.velocity,normals):[0,0,0];d=projectNormals(d.map(v=>v*(1-fraction)),normals);continue;}
    // Exact legacy single-contact response outside the micrometer branch.
    const normal=c?arr(c.normal1):null;if(normal){const dot=b.velocity.reduce((sum,v,i)=>sum+v*normal[i],0);if(dot>0)b.velocity=b.velocity.map((v,i)=>Math.abs(v-dot*normal[i]/normal.reduce((a,x)=>a+x*x,0))<.0001?0:v-dot*normal[i]/normal.reduce((a,x)=>a+x*x,0));}else b.velocity=[0,0,0];
   }
   return;
  }
 }
 function audit(){let penetration=0;const stationContacts=[];for(const [id,o]of Object.entries(bodies)){const candidates=targets(id);for(const p of o.parts){const box=swept(worldBox(o,p));for(const t of candidates)if(overlaps(box,t.box)){const h=p.c.contactCollider(t.c,pilot?.006:0);if(h){penetration=Math.max(penetration,-h.distance);if(pilot&&h.distance<=.006&&(p.tag.startsWith('micrometer:')||t.tag.startsWith('micrometer:')))stationContacts.push({from:p.tag,to:t.tag,distance:h.distance});}}}}s.maxPenetration=Math.max(s.maxPenetration,penetration);return {...(pilot?{micrometer_contacts:stationContacts,fixed_station_to_original_penetration:fixedStationPenetration}:{}),model:'Integrated gravity, buoyancy and Stokes-Faxen drag; Rapier swept solid contact',max_penetration:penetration,max_recorded_penetration:s.maxPenetration,max_liquid_Re:s.maxRe,current_Re:Object.fromEntries(Object.values(s.balls).map(b=>[b.id,wetFraction(b,tube)>0?reynolds(s,b):0])),wall_mobility:Object.fromEntries(Object.values(s.balls).map(b=>[b.id,faxen(2*b.radius,2*tube.inner)]))};}
 function pick(id){if(!s.balls[id]&&id!=='marker:upper'&&id!=='marker:lower')return;s.held=id;if(s.balls[id])s.balls[id].velocity=[0,0,0];}
 function move(d){if(!s.held)return;moveBody(s.held,s.balls[s.held]?d:[0,0,d[2]]);audit();}
 function rotate(a){const b=s.balls[s.held];if(!b)return;const q=new THREE.Quaternion(...b.orientation).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((a.pitch??0)*Math.PI/180,(a.yaw??0)*Math.PI/180,(a.roll??0)*Math.PI/180)));b.orientation=q.toArray();sync(b.id);}
 function release(){if(s.balls[s.held])s.balls[s.held].velocity=[0,0,0];s.held=null;}
 function turn(id,turns){
  if(pilot&&id?.startsWith('micrometer:')){
   const m=s.micrometer;
   if(id==='micrometer:lock')m.locked=turns>0;
   else if(!m.locked&&(id==='micrometer:thimble'||id==='micrometer:ratchet')){
    const delta=Math.max(0,Math.min(RANGE,m.opening-PITCH*turns))-m.opening;
    moveBody('micrometer:carriage',[0,0,delta]);
    if(id==='micrometer:ratchet')m.ratchetAngle-=turns*2*Math.PI;
   }
   audit();return;
  }
  if(!id?.startsWith('adjust:'))return;const key=id.split(':')[1],before=s.markers[key];moveBody('marker:'+key,[0,0,5*turns]);s.knobAngles[key]+=(s.markers[key]-before)/5*Math.PI*2;audit();
 }
 function press(id){if(id==='timer:start')s.running=!s.running;if(id==='timer:reset'&&!s.running)s.clock=0;}
 function advance(seconds){for(let t=0;t<seconds-1e-12;){const dt=Math.min(1/480,seconds-t);for(const b of Object.values(s.balls)){if(s.held===b.id)continue;const next=integrate(s,b,dt);b.velocity=next.velocity;moveBody(b.id,next.delta,true);if(next.wet>.999)s.maxRe=Math.max(s.maxRe,reynolds(s,b));}s.time+=dt;if(s.running)s.clock+=dt;t+=dt;}audit();}
 function answer(a){
  const relativeError=Math.abs(a.eta-s.eta)/s.eta,rhoError=Math.abs(a.rho-s.fluidDensity)/s.fluidDensity;
  const ok=relativeError<=.03&&(!dual||rhoError<=.035);
  s.result=dual?{submitted:a,relativeError:{eta:relativeError,rho:rhoError},tolerance:{eta:.03,rho:.035},score:Number(ok)}
   :{submitted:a,relativeError,tolerance:.03,score:Number(ok)};
  s.phase=ok?'success':'failure';
 }
 Object.keys(bodies).forEach(sync);if(audit().max_penetration>.002){world.free();throw Error('Initial solids intersect');}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,reading:()=>clockReading(s),destroy(){world.free();}};
}
