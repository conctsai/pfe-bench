import RAPIER from '../../core/vendor/rapier.mjs';
import {random,clamp} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {dimensions,fixtures,panParts,leverParts,weightGeometry} from './geometry.js';
import {micrometerState,createDiameterStation} from './diameter-world.js';
import {createContactQuery} from './contact-query.js';
import {stiffness,thermalShift,tension,idealLeverAngle,mirrorGeometry,emitGeometry,observedReading,rotateQ,add,mul,norm,cross,rad} from './physics.js';
let initialized;const GAP=.002,LIMIT=.002,zero={x:0,y:0,z:0},vec=a=>({x:a[0],y:a[1],z:a[2]}),arr=p=>[p.x,p.y,p.z],groups=(membership,filter)=>(membership<<16)|filter;
export async function createYoungWorld(config={}){
 const seed=common(config,'young'),rng=random(seed),instrument=keys(config.instrument??{},['readout','lever','diameterMeasurement'],'instrument'),initial=keys(config.initial??{},['modulus','length','diameter','distance','arm','masses','loaded','mirrorPitch','aimPitch','aimYaw','imageDistance','ocularDistance','power','damping','temperatureRate','alpha','micrometerZeroError','micrometerOpening','micrometerX','micrometerY'],'initial');
 const readout=instrument.readout??'laser',lever=instrument.lever??'compact';if(!['laser','telescope'].includes(readout)||!['compact','long'].includes(lever))throw Error('Invalid instrument');
 const s={task:'young',seed,instrument:{readout,lever},modulus:number(initial.modulus??(70+rng()*160)*1e9,60e9,260e9,'modulus'),length:number(initial.length??(820+rng()*140),750,1000,'length'),diameter:number(initial.diameter??(.6+rng()*.15),.55,.8,'diameter'),distance:number(initial.distance??(1000+rng()*130),900,1150,'distance'),arm:number(initial.arm??(lever==='long'?65:50),45,70,'arm'),g:9.80665,panMass:1,damping:number(initial.damping??80,0,200,'damping'),alpha:number(initial.alpha??12e-6,0,30e-6,'alpha'),temperatureRate:number(initial.temperatureRate??0,-.02,.02,'temperatureRate'),mirrorPitch:number(initial.mirrorPitch??(rng()-.5)*.6,-1,1,'mirrorPitch'),aimPitch:number(initial.aimPitch??(rng()-.5)*.2,-1.2,1.2,'aimPitch'),aimYaw:number(initial.aimYaw??(rng()-.5)*.2,-1.2,1.2,'aimYaw'),imageDistance:number(initial.imageDistance??(159+rng()*7),153,175,'imageDistance'),ocularDistance:number(initial.ocularDistance??(22+rng()*6),20,30,'ocularDistance'),power:initial.power??true,held:null,time:0,delta:0,panVelocity:0,phase:'active',result:null,clicks:[],action_index:0,maxPenetration:0,weights:[]};
 const diameterMeasurement=instrument.diameterMeasurement??'certificate';if(!['certificate','micrometer'].includes(diameterMeasurement))throw Error('Invalid diameterMeasurement');
 if(instrument.diameterMeasurement!==undefined)s.instrument.diameterMeasurement=diameterMeasurement;
 if(diameterMeasurement==='micrometer')s.micrometer=micrometerState(s,initial);
 if(typeof s.power!=='boolean')throw Error('Invalid power');const masses=initial.masses??[.5,.5,.5,.5],loaded=number(initial.loaded??0,0,4,'loaded');if(!Number.isInteger(loaded)||!Array.isArray(masses)||masses.length!==4)throw Error('Invalid masses or loaded');masses.forEach(m=>number(m,.25,1,'mass'));s.layout=dimensions(s);s.delta=(s.panMass+masses.slice(0,loaded).reduce((a,b)=>a+b,0)+.01)*s.g/stiffness(s)*1000;
 initialized??=RAPIER.init();await initialized;const physics=new RAPIER.World({x:0,y:0,z:-s.g*1000}),ip=physics.integrationParameters;ip.dt=1/2400;ip.lengthUnit=1000;ip.normalizedAllowedLinearError=1e-8;ip.normalizedPredictionDistance=.00001;ip.contact_natural_frequency=20000;ip.numSolverIterations=20;ip.numInternalPgsIterations=4;ip.maxCcdSubsteps=16;
 const fixed=[],moving=[],weightBodies=[],weightColliders=[],weightShapes=[],L=s.layout;
 const {bounds,penetration,certifiedSeparation}=createContactQuery();let station=null;
 function shape(p){if(p.type==='ball')return RAPIER.ColliderDesc.ball(p.radius);if(p.type==='cylinder')return RAPIER.ColliderDesc.cylinder(p.length/2,p.radius).setRotation(p.axis==='x'?{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2}:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});return RAPIER.ColliderDesc.cuboid(...p.size.map(v=>v/2));}
 function fixedPart(p){if(p.type==='tube'){const N=24;for(let j=0;j<N;j++){const points=[];for(const z of [-p.length/2,p.length/2])for(const r of [p.inner,p.radius])for(const k of [j,j+1]){const a=k*2*Math.PI/N;points.push(p.p[0]+r*Math.cos(a),p.p[1]+r*Math.sin(a),p.p[2]+z);}const c=physics.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(points)).setCollisionGroups(groups(1,6)));fixed.push({c,id:p.id});}return;}
  const c=physics.createCollider(shape(p).setTranslation(...p.p).setCollisionGroups(p.id==='wire:envelope'?groups(8,4):groups(1,6)).setFriction(.65));fixed.push({c,id:p.id});}
 for(const p of fixtures(s))fixedPart(p);
 const pan=physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(L.wx,L.wy,L.panTop-s.delta).enabledTranslations(false,false,true).lockRotations().setAdditionalMass(s.panMass).setCanSleep(false).setCcdEnabled(true));
 for(const p of panParts(s)){if(p.type==='tube'){for(let j=0;j<16;j++){const pts=[];for(const z of [-p.length/2,p.length/2])for(const r of [p.inner,p.radius])for(const k of [j,j+1]){const a=k*2*Math.PI/16;pts.push(p.p[0]+r*Math.cos(a),p.p[1]+r*Math.sin(a),p.p[2]+z);}const c=physics.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)).setDensity(0).setFriction(.75).setCollisionGroups(groups(2,1|4)),pan);moving.push({c,id:'pan:'+p.id,owner:'pan'});}}else{const c=physics.createCollider(shape(p).setTranslation(...p.p).setDensity(0).setFriction(.75).setCollisionGroups(groups(2,1|4)),pan);moving.push({c,id:'pan:'+p.id,owner:'pan'});}}
 const angle=idealLeverAngle(s),leverBody=physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(L.mx,L.py,L.pz+2).setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)}).setCanSleep(false).setCcdEnabled(true));
 for(const p of leverParts(s)){const c=physics.createCollider(shape(p).setTranslation(...p.p).setMass(p.mass).setFriction(.05).setCollisionGroups(groups(16,1|2|4)),leverBody);moving.push({c,id:'lever:'+p.id,owner:'lever'});}
 // The revolute bearing and the rear-foot/loaded-pad contact determine the
 // mirror orientation. No E-derived angle is assigned during stepping.
 const axle=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(L.mx,L.py,L.pz+2));const joint=physics.createImpulseJoint(RAPIER.JointData.revolute(zero,zero,{x:1,y:0,z:0}),axle,leverBody,true);joint.setLimits(-.16,.08);
 // Enable only the real rear-foot/pad reaction, not internal overlap of the
 // optical lever's hinged front feet and their permanently joined saddle.
 for(const o of moving.filter(o=>o.owner==='pan'))o.c.setCollisionGroups(groups(2,1|4|16));
 let stack=L.panTop-s.delta;for(let i=0;i<4;i++){const g=weightGeometry(masses[i]),p=i<loaded?[L.wx,L.wy,stack+g.height/2+g.footRadius+GAP]:[215+i*90,160,10+g.height/2+g.footRadius+GAP];if(i<loaded)stack+=g.height+g.footRadius+GAP;
  const b=physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...p).setCanSleep(false).setCcdEnabled(true)),c=physics.createCollider(RAPIER.ColliderDesc.cylinder(g.height/2,g.radius).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}).setMass(masses[i]).setFriction(.85).setRestitution(0).setCollisionGroups(groups(4,1|2|4|8|16)),b);weightBodies.push(b);weightColliders.push(c);weightShapes.push([c]);moving.push({c,id:'weight:'+i,owner:'weight:'+i});for(let j=0;j<3;j++){const a=j*2*Math.PI/3,foot=physics.createCollider(RAPIER.ColliderDesc.ball(g.footRadius).setTranslation(g.footOrbit*Math.cos(a),g.footOrbit*Math.sin(a),-g.height/2).setDensity(0).setFriction(.85).setRestitution(0).setCollisionGroups(groups(4,1|2|4|8|16)),b);weightShapes[i].push(foot);moving.push({c:foot,id:'weight:'+i+':foot:'+j,owner:'weight:'+i});}s.weights.push({id:'weight:'+i,mass:masses[i],...g,p,q:{x:0,y:0,z:0,w:1},velocity:[0,0,0]});}
 const sourceParts=[];const sourceBody=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const sourceMain=physics.createCollider(RAPIER.ColliderDesc.cylinder(readout==='telescope'?78:45,readout==='telescope'?24:20).setTranslation(0,readout==='telescope'?-75:-42,0).setCollisionGroups(groups(1,4)),sourceBody);sourceParts.push({c:sourceMain,id:'source:barrel'});if(readout==='telescope'){const c=physics.createCollider(RAPIER.ColliderDesc.cylinder(41,19).setTranslation(0,-155,0).setCollisionGroups(groups(1,4)),sourceBody);sourceParts.push({c,id:'source:ocular'});}fixed.push(...sourceParts);
 for(const x of [-29,29])fixedPart({id:'source:yoke',type:'box',size:[8,30,45],p:[L.mx-70+x,L.ry-70,L.mz-17.5]});
 for(const p of [[L.mx-23,L.ry-75,L.mz-9],[L.mx-117,L.ry-40,L.mz-9],...(readout==='telescope'?[[L.mx-30,L.ry-120,L.mz+8],[L.mx-111,L.ry-170,L.mz+8]]:[])]){fixedPart({id:'control',type:'cylinder',radius:12,length:10,p});fixedPart({id:'control:shaft',type:'cylinder',radius:3,length:15,p:[p[0],p[1],p[2]-9]});}
 if(readout==='telescope')for(const [x,y]of [[L.mx-35,L.ry-120],[L.mx-105,L.ry-170]])fixedPart({id:'focus:bracket',type:'box',size:[24,14,12],p:[x,y,L.mz-3]});
 fixedPart({id:'power',type:'cylinder',radius:10,length:9,p:[L.mx-115,L.ry-90,22]});
 if(s.micrometer){station=createDiameterStation(s,physics,()=>[...fixed,...moving],bounds);for(const c of weightShapes.flat())c.setCollisionGroups(groups(4,1|2|4|8|16|32));}
 function syncSource(){if(sourceParts[1])sourceParts[1].c.setTranslationWrtParent({x:0,y:-155-(s.imageDistance-160)-(s.ocularDistance-25),z:0});const mc=moving.find(o=>o.id==='lever:mirror:body')?.c;if(mc){const a=rad(s.mirrorPitch);mc.setRotationWrtParent({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)});mc.setTranslationWrtParent({x:0,y:2*Math.cos(a),z:36+2*Math.sin(a)});}const e=emitGeometry(s),from=[0,1,0],d=e.direction,v=cross(from,d),w=1+from[0]*d[0]+from[1]*d[1]+from[2]*d[2],qnorm=Math.hypot(...v,w);sourceBody.setTranslation(vec(e.origin),false);sourceBody.setRotation({x:v[0]/qnorm,y:v[1]/qnorm,z:v[2]/qnorm,w:w/qnorm},false);physics.propagateModifiedBodyPositionsToColliders();}
 function sync(){const pp=pan.translation();s.delta=L.panTop-pp.z;s.panVelocity=pan.linvel().z;s.panPosition=arr(pp);s.leverPose={p:arr(leverBody.translation()),q:{...leverBody.rotation()}};for(let i=0;i<4;i++){const b=weightBodies[i];s.weights[i].p=arr(b.translation());s.weights[i].q={...b.rotation()};s.weights[i].velocity=arr(b.linvel());}}
 function pairs(){const pairs=[];for(const a of moving){for(const b of fixed){if(a.owner==='pan'&&b.id==='wire:envelope'||a.owner==='lever'&&b.id==='wire:envelope')continue;if(a.owner==='lever'&&['saddle','saddle:arm'].includes(b.id)&&a.id==='lever:front-foot')continue;pairs.push([a,b]);}}for(let i=0;i<moving.length;i++)for(let j=i+1;j<moving.length;j++){const a=moving[i],b=moving[j];if(a.owner===b.owner)continue;pairs.push([a,b]);}return pairs;}

 // Bound the convex EPA distance by valid world-axis separating distances;
 // this avoids a floating-point degeneracy of exactly coplanar cylinder caps.
 const checkedPairs=pairs(),ids=new Map([...moving,...fixed,...(station?.colliders??[])].map(o=>[o.c.handle,o.id])),owners=new Map(moving.map(o=>[o.c.handle,o.owner])),movingIndex=new Map(moving.map((o,i)=>[o.c.handle,i]));
 function forEachContactPair(visit){
  // Rapier's undirected contact graph reports a moving/moving edge from both
  // endpoints. Visit it from the earlier moving index, exactly as the former
  // per-step string-key Set did. Fixed/station edges are always visited.
  for(let i=0;i<moving.length;i++){const a=moving[i],ga=a.c.collisionGroups();physics.contactPairsWith(a.c,b=>{
   const j=movingIndex.get(b.handle);if(j!==undefined&&j<i)return;
   const gb=b.collisionGroups();if(owners.get(b.handle)===a.owner||!((ga>>>16)&gb)||!((gb>>>16)&ga))return;
   visit(a,b);
  });}
 }
 const collisionEvents=new RAPIER.EventQueue(true),activeContacts=new Map();
 for(const a of moving)a.c.setActiveEvents(a.c.activeEvents()|RAPIER.ActiveEvents.COLLISION_EVENTS);
 function updateContactGraph(){collisionEvents.drainCollisionEvents((h1,h2,started)=>{
  const key=h1<h2?h1+':'+h2:h2+':'+h1;
  if(!started){activeContacts.delete(key);return;}
  const i=movingIndex.get(h1),j=movingIndex.get(h2);
  if(i===undefined&&j===undefined)return;
  const a=moving[i!==undefined&&(j===undefined||i<j)?i:j],other=a.c.handle===h1?h2:h1,b=physics.getCollider(other);
  if(b)activeContacts.set(key,{a,b});
 });}
 function forEachTrackedPair(visit){for(const {a,b}of activeContacts.values()){
  const ga=a.c.collisionGroups(),gb=b.collisionGroups();if(owners.get(b.handle)===a.owner||!((ga>>>16)&gb)||!((gb>>>16)&ga))continue;visit(a,b);
 }}
 function trackContacts(){
  // Collision start/stop events maintain the active undirected graph. Every
  // active contact still receives an independent geometric penetration query
  // on EVERY substep. Full all-pair audits remain at every action boundary.
  updateContactGraph();forEachTrackedPair((a,b)=>{const depth=penetration(a.c,b);if(depth>s.maxPenetration){s.maxPenetration=depth;s.peakContactPair=[a.id,ids.get(b.handle)??'fixture'];s.peakContactState={time:s.time,a:arr(a.c.translation()),b:arr(b.translation())};}});
 }
 function audit(){let max=0,worst=null;for(const [a,b]of checkedPairs){const depth=penetration(a.c,b.c);if(depth>max){max=depth;worst=[a.id,b.id];}}const metrology=station?.audit();if(metrology)max=Math.max(max,metrology.max_penetration);s.maxPenetration=Math.max(s.maxPenetration,max,metrology?.max_recorded_penetration??0);return {...(metrology?{diameter_metrology:metrology}:{}),model:'Rapier gravity/contact, axial wire elasticity, viscous dashpot, revolute optical lever, reflected 3D ray',max_penetration:max,max_recorded_penetration:s.maxPenetration,worst_pair:worst,wire_tension_N:tension(s),wire_extension_mm:s.delta-thermalShift(s),hinge_error_mm:Math.hypot(...s.leverPose.p.map((v,i)=>v-[L.mx,L.py,L.pz+2][i])),rear_foot_gap_mm:s.leverPose.p[2]+rotateQ([0,s.arm,0],s.leverPose.q)[2]-2-(L.pz-s.delta)};}
 function advance(seconds){for(let t=0;t<seconds-1e-12;){let speed=1;for(const b of [pan,leverBody,...weightBodies]){const v=b.linvel(),a=b.angvel();speed=Math.max(speed,Math.hypot(v.x,v.y,v.z)+100*Math.hypot(a.x,a.y,a.z));}const dt=Math.min(1/2400,.01/speed,seconds-t);ip.dt=dt;s.delta=L.panTop-pan.translation().z;s.panVelocity=pan.linvel().z;const elastic=stiffness(s)*Math.max(0,s.delta-thermalShift(s)),damping=-s.damping*s.panVelocity;pan.resetForces(true);pan.addForce({x:0,y:0,z:elastic+damping},true);
  physics.step(collisionEvents);trackContacts();
  s.time+=dt;t+=dt;}sync();audit();}
 function pick(id){const i=Number(id?.split(':')[1]);if(!id?.startsWith('weight:')||!Number.isInteger(i)||!weightBodies[i])return;if(s.held)release();s.held=id;const b=weightBodies[i];b.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);b.setLinvel(zero,true);b.setAngvel(zero,true);}
 function allObstacles(i){return [...fixed.map(o=>o.c),...moving.filter(o=>o.owner!=='weight:'+i).map(o=>o.c),...(station?.colliders.map(o=>o.c)??[])];}
 function move(d){if(!s.held)return;const i=Number(s.held.split(':')[1]),b=weightBodies[i],c=weightColliders[i],p=arr(b.translation()),delta=d.map((v,k)=>clamp(p[k]+v,k===0?-800:k===1?-1000:-60,k===0?800:k===1?850:1350)-p[k]),vel=vec(delta);let fraction=1;
  for(const c of weightShapes[i])for(const other of allObstacles(i)){const contact=c.contactCollider(other,GAP*2);if(contact&&contact.distance<GAP*2&&(contact.normal1.x*vel.x+contact.normal1.y*vel.y+contact.normal1.z*vel.z)<=1e-6*Math.hypot(...delta))continue;const h=c.castCollider(vel,other,zero,GAP,1,false);if(h)fraction=Math.min(fraction,Math.max(0,h.time_of_impact));}
  b.setTranslation(vec(p.map((v,k)=>v+delta[k]*fraction)),true);b.setNextKinematicTranslation(b.translation());physics.propagateModifiedBodyPositionsToColliders();sync();audit();}
 function rotate(a){if(!s.held)return;const i=Number(s.held.split(':')[1]),b=weightBodies[i],c=weightColliders[i],n=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.25));
  const multiply=(q,r)=>({x:q.w*r.x+q.x*r.w+q.y*r.z-q.z*r.y,y:q.w*r.y-q.x*r.z+q.y*r.w+q.z*r.x,z:q.w*r.z+q.x*r.y-q.y*r.x+q.z*r.w,w:q.w*r.w-q.x*r.x-q.y*r.y-q.z*r.z});
  for(let step=0;step<n;step++){const old=b.rotation();let q={...old};for(const [axis,key]of [['x','pitch'],['y','yaw'],['z','roll']]){const angle=rad((a[key]??0)/n)/2;q=multiply({x:0,y:0,z:0,w:Math.cos(angle),[axis]:Math.sin(angle)},q);}b.setRotation(q,true);physics.propagateModifiedBodyPositionsToColliders();if(weightShapes[i].some(c=>allObstacles(i).some(o=>penetration(c,o)>LIMIT))){b.setRotation(old,true);physics.propagateModifiedBodyPositionsToColliders();break;}}b.setNextKinematicRotation(b.rotation());sync();audit();}
 function release(){if(!s.held)return;const b=weightBodies[Number(s.held.split(':')[1])];b.setBodyType(RAPIER.RigidBodyType.Dynamic,true);b.setLinvel(zero,true);b.setAngvel(zero,true);s.held=null;}
 function turn(id,turns){if(station&&id?.startsWith('micrometer:')){station.turn(id,turns);audit();return;}const spec={'aim:pitch':['aimPitch',.1,-1.2,1.2,.02],'aim:yaw':['aimYaw',.1,-1.2,1.2,.02],'mirror:tilt':['mirrorPitch',.05,-1,1,.01],objective:['imageDistance',1,153,175,.1],ocular:['ocularDistance',.5,20,30,.1]}[id];if(!spec)return;const [key,rate,lo,hi,increment]=spec,start=s[key],end=clamp(start+turns*rate,lo,hi),steps=Math.max(1,Math.ceil(Math.abs(end-start)/increment));for(let i=1;i<=steps;i++){const old=s[key];s[key]=start+(end-start)*i/steps;syncSource();const changed=id==='mirror:tilt'?moving.filter(o=>o.id==='lever:mirror:body'):sourceParts;if(changed.some(o=>weightShapes.flat().some(c=>penetration(o.c,c)>LIMIT))){s[key]=old;syncSource();break;}}audit();}
 function press(id){if(id==='power')s.power=!s.power;}
 function answer(a){const error=Math.abs(a.E-s.modulus)/s.modulus,ok=Number.isFinite(a.E)&&error<=.03;s.result={submitted:a,relative_error:error,tolerance:.03,score:ok?1:0};s.phase=ok?'success':'failure';}
 syncSource();sync();physics.propagateModifiedBodyPositionsToColliders();const initialAudit=audit();if(initialAudit.max_penetration>.02){physics.free();throw Error('Initial solids intersect '+JSON.stringify(initialAudit));}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,reading:()=>observedReading(s),destroy(){collisionEvents.free();physics.free();},diagnostics:{physics,pan,lever:leverBody,weights:weightBodies,bounds,forEachContactPair,forEachTrackedPair,certifiedSeparation,stiffness:()=>stiffness(s),...(station?{station}:{})}};
}
