import RAPIER from '../../core/vendor/rapier.mjs';
import {THREE} from '../shared/stage.js';
import {random} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {PIVOT,FIXTURES,DAMPING_FIXTURES} from './geometry.js';
import {WINCH,REEL_PARTS,reelAngle,payout,ropeLengthSetter} from './winch.js';
import {createOpticalTrace,TRACE_PARTS} from './optical-trace.js';
let initialized;
const v3=v=>({x:v[0],y:v[1],z:v[2]}),array=v=>[v.x,v.y,v.z];
// maxStep is an author/test integration control, not part of the Agent interface.
export async function createPendulumWorld(config,{maxStep=1/3840}={}){
 const viscous=config.task==='pendulum-damping',task=viscous?'pendulum-damping':'pendulum';
 const seed=common(config,task),rng=random(seed),instrument=keys(config.instrument??{},['timer','bob','suspension','quadraticDrag','bearingFriction','transverseRatio','angleScaleZero'],'instrument'),initial=keys(config.initial??{},['gravity','length','radius','angle','azimuth',viscous?'gamma':'damping'],'initial');
 const timer=instrument.timer??'digital',bobType=instrument.bob??'brass',suspension=instrument.suspension??'fixed',adjustable=suspension==='adjustable';
 if(!['digital','analog'].includes(timer)||!['brass','steel'].includes(bobType)||!['fixed','adjustable'].includes(suspension))throw Error('Invalid instrument');
 if(viscous&&adjustable)throw Error('Viscous measurement requires a fixed suspension');
 const sample=viscous?{gravity:3+rng()*20,length:430+rng()*340,radius:12+rng()*6,angle:(rng()<.5?-1:1)*(15+rng()*6),gamma:.065+.105*rng()}:null;
 const gravity=number(initial.gravity??sample?.gravity??(3+rng()*20),3,23,'gravity'),length=number(initial.length??sample?.length??(430+rng()*340),400,800,'length'),radius=number(initial.radius??sample?.radius??(12+rng()*6),10,20,'radius');
 const limit=viscous?22:20;
 const angle=number(initial.angle??sample?.angle??0,-limit,limit,'angle')*Math.PI/180,azimuth=number(initial.azimuth??0,-180,180,'azimuth')*Math.PI/180;
 const damping=viscous?0:number(initial.damping??.001,0,.01,'damping');
 const gamma=viscous?number(initial.gamma??sample.gamma,.05,.20,'gamma'):null;
 const quadratic=number(instrument.quadraticDrag??0,0,2,'quadraticDrag'),friction=number(instrument.bearingFriction??0,0,.03,'bearingFriction');
 const transverse=number(instrument.transverseRatio??1,1,4,'transverseRatio'),scaleZero=number(instrument.angleScaleZero??0,-2,2,'angleScaleZero');
 number(maxStep,1/7680,1/120,'integration step');
 initialized??=RAPIER.init();await initialized;
 const world=new RAPIER.World({x:0,y:0,z:-gravity});world.integrationParameters.numSolverIterations=12;world.integrationParameters.maxCcdSubsteps=4;world.timestep=maxStep;
 const obstacles=[];
 function add(f,shape,lo,hi){
  shape.setTranslation(...f.position.map(v=>v/1000)).setFriction(.2).setRestitution(.05);
  if(f.axis==='z'&&f.type==='cylinder')shape.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});
  const collider=world.createCollider(shape);obstacles.push({collider,id:f.id,lo,hi});
 }
 for(const f of (adjustable?FIXTURES.filter(f=>!['arm','pivotShaft','pivotCollar'].includes(f.id)).concat(REEL_PARTS):viscous?DAMPING_FIXTURES.concat(TRACE_PARTS):FIXTURES)){
  if(f.type==='annulus'){
   const vertices=[],indices=[],N=128;
   for(const z of [-f.halfLength,f.halfLength])for(const r of [f.innerRadius,f.radius])for(let i=0;i<N;i++){const a=i*2*Math.PI/N;vertices.push(...(f.axis==='y'?[r*Math.cos(a),z,r*Math.sin(a)]:[r*Math.cos(a),r*Math.sin(a),z]).map(v=>v/1000));}
   const quad=(a,b,c,d)=>{indices.push(a,b,c,a,c,d);};
   for(let i=0;i<N;i++){const n=(i+1)%N;quad(N+i,N+n,3*N+n,3*N+i);quad(i,2*N+i,2*N+n,n);quad(i,n,N+n,N+i);quad(2*N+i,3*N+i,3*N+n,2*N+n);}
   if(f.axis==='y')for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
   const half=f.axis==='y'?[f.radius,f.halfLength,f.radius]:[f.radius,f.radius,f.halfLength];
   add(f,RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices)),half.map((v,i)=>f.position[i]-v),half.map((v,i)=>f.position[i]+v));
  }else{
   const half=f.type==='cylinder'?(f.axis==='z'?[f.radius,f.radius,f.halfLength]:[f.radius,f.halfLength,f.radius]):f.size.map(v=>v/2);
   const shape=f.type==='cylinder'?RAPIER.ColliderDesc.cylinder(f.halfLength/1000,f.radius/1000):RAPIER.ColliderDesc.cuboid(...half.map(v=>v/1000));
   add(f,shape,half.map((v,i)=>f.position[i]-v),half.map((v,i)=>f.position[i]+v));
  }
 }
 const bins=new Map();for(const o of obstacles)for(let k=Math.floor((o.lo[2]-radius-.01)/100);k<=Math.floor((o.hi[2]+radius+.01)/100);k++){if(!bins.has(k))bins.set(k,[]);bins.get(k).push(o);}
 const candidates=(a,b=a)=>{const lo=Math.floor(Math.min(a[2],b[2])/100),hi=Math.floor(Math.max(a[2],b[2])/100);if(lo===hi)return bins.get(lo)??[];const found=new Set();for(let k=lo;k<=hi;k++)for(const o of bins.get(k)??[])found.add(o);return found;};
 const anchor=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...PIVOT.map(v=>v/1000)));
 const initialPose=[length*Math.sin(angle)*Math.cos(azimuth),length*Math.sin(angle)*Math.sin(azimuth),1000-length*Math.cos(angle)];
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setTranslation(...initialPose.map(v=>v/1000)).setLinearDamping(damping).setAngularDamping(viscous?0:.01).setCcdEnabled(true));
 const mass=(bobType==='brass'?8500:7800)*4*Math.PI*(radius/1000)**3/3;
 const collider=world.createCollider(RAPIER.ColliderDesc.ball(radius/1000).setMass(mass).setFriction(.15).setRestitution(.05),body);
 const ropeJoint=world.createImpulseJoint(RAPIER.JointData.rope(length/1000,{x:0,y:0,z:0},{x:0,y:0,z:0}),anchor,body,true);
 const s={task,seed,instrument:{timer,bob:bobType,...(adjustable?{suspension}: {})},gravity,length,radius,mass,damping,position:initialPose,velocity:[0,0,0],time:0,clock:0,running:false,held:null,phase:'active',action_index:0,result:null,clicks:[],maxPenetration:0,maxRopeExtension:0,contactCorrections:0,maxSolverPenetration:0};
 if(viscous){s.gamma=gamma;s.angleScaleZero=scaleZero;}
 const trace=viscous?createOpticalTrace(s,rng):null;
 if(adjustable)s.winch={angle:reelAngle(length),command:0,rate:0,stalled:false,tension:0,work:0,elapsed:0,jointHandle:ropeJoint.handle};
 const setLength=adjustable?ropeLengthSetter(RAPIER,world,ropeJoint):null;
 function changeLength(mm){s.winch.angle=reelAngle(mm);s.length=payout(s.winch.angle);setLength(s.length);}
 function turn(id,turns){trace?.turn(id,turns);if(adjustable&&id==='winch:speed')s.winch.command=Math.max(-.25,Math.min(.25,s.winch.command+turns));}
 function motorStep(dt){
  if(!adjustable)return null;const m=s.winch,oldLength=s.length,oldRate=m.rate;body.resetForces(true);m.stalled=false;
  const target=-WINCH.maxSpeed*m.command/.25;let rate=oldRate+Math.max(-WINCH.acceleration*dt,Math.min(WINCH.acceleration*dt,target-oldRate));
  let next=Math.max(WINCH.minLength,Math.min(WINCH.maxLength,oldLength+rate*dt));
  const radial=new THREE.Vector3(...s.position).sub(new THREE.Vector3(...PIVOT)),distance=radial.length();radial.normalize();
  if(s.held&&next<distance){next=Math.min(oldLength,Math.max(next,distance));m.stalled=true;}
  if(Math.abs(next-oldLength)<1e-8&&Math.abs(target)>.001)m.stalled=true;
  rate=(next-oldLength)/dt;let tension=0;
  if(!s.held&&(Math.abs(rate)+Math.abs(oldRate)>.00001)&&distance>oldLength-.2){
   const v=new THREE.Vector3(...s.velocity).multiplyScalar(.001),vr=v.dot(radial),vt2=Math.max(0,v.lengthSq()-vr*vr);
   tension=Math.max(0,mass*(-gravity*radial.z+vt2/(distance/1000)-(rate-oldRate)/1000/dt));
   if(tension>WINCH.maxTension){next=oldLength;rate=0;tension=0;m.stalled=true;}
   else body.addForce(v3(radial.clone().multiplyScalar(-tension).toArray()),true);
  }
  m.rate=rate;m.tension=tension;m.elapsed+=Math.abs(rate)>.00001?dt:0;if(Math.abs(next-oldLength)>1e-9)changeLength(next);return {oldLength,tension};
 }
 function sync(){s.position=array(body.translation()).map(v=>v*1000);s.velocity=array(body.linvel()).map(v=>v*1000);const q=body.rotation();s.orientation=[q.x,q.y,q.z,q.w];}
 const near=(o,a,b=a)=>o.lo.every((lo,i)=>Math.max(a[i],b[i])+radius+.01>=lo&&Math.min(a[i],b[i])-radius-.01<=o.hi[i]);
 function penetration(){let value=0;world.propagateModifiedBodyPositionsToColliders();for(const o of candidates(s.position))if(near(o,s.position)){const c=collider.contactCollider(o.collider,0);if(c)value=Math.max(value,-c.distance*1000);}return value;}
 function audit(){
  const p=penetration();s.maxPenetration=Math.max(s.maxPenetration,p);const extension=Math.max(0,Math.hypot(s.position[0],s.position[1],s.position[2]-1000)-s.length);s.maxRopeExtension=Math.max(s.maxRopeExtension,extension);
  return {model:viscous?'Rapier gravity, anisotropic viscous and quadratic drag, bearing friction, and swept contact':'Rapier gravity and maximum-length rope; swept solid contact guard',max_penetration:p,max_recorded_penetration:s.maxPenetration,ropeExtension:extension,maxRopeExtension:s.maxRopeExtension,contactCorrections:s.contactCorrections,max_solver_penetration:s.maxSolverPenetration};
 }
 function setPosition(p){body.setTranslation(v3(p.map(v=>v/1000)),true);world.propagateModifiedBodyPositionsToColliders();sync();}
 // Impulse constraints can move a body through a fixture after CCD has run.
 // Sweep the actual sphere along that solver displacement; discard only an
 // inward velocity component at an obstructing surface. No period correction.
 function sweep(from,to){
  setPosition(from);const delta=to.map((v,i)=>(v-from[i])/1000);let fraction=1,obstacle=null,hit=null;
  if(Math.hypot(...delta)>1e-10)for(const o of candidates(from,to))if(near(o,from,to)){
   const h=collider.castCollider(v3(delta),o.collider,{x:0,y:0,z:0},.000002,1,false);
   if(h&&h.time_of_impact<fraction){fraction=h.time_of_impact;obstacle=o;hit=h;}
  }
  setPosition(from.map((v,i)=>v+delta[i]*1000*fraction));
  if(hit){const q=obstacle.collider.rotation(),normal=new THREE.Vector3(hit.normal2.x,hit.normal2.y,hit.normal2.z).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w)).normalize();return normal;}
  return null;
 }
 function pick(id){if(id!=='bob')return;s.held='bob';body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);sync();}
 function move(delta){
  if(s.held!=='bob')return;let to=s.position.map((v,i)=>v+delta[i]);const r=to.map((v,i)=>v-PIVOT[i]),dist=Math.hypot(...r);if(dist>s.length)to=r.map((v,i)=>PIVOT[i]+v*s.length/dist);
  sweep([...s.position],to);body.setNextKinematicTranslation(body.translation());audit();
 }
 function rotate(a){if(s.held!=='bob')return;const q=new THREE.Quaternion(...s.orientation).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((a.pitch??0)*Math.PI/180,(a.yaw??0)*Math.PI/180,(a.roll??0)*Math.PI/180)));body.setRotation({x:q.x,y:q.y,z:q.z,w:q.w},true);body.setNextKinematicRotation({x:q.x,y:q.y,z:q.z,w:q.w});sync();}
 function release(){if(!s.held)return;s.held=null;body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);sync(); }
 function press(id){trace?.press(id);if(id==='timer:start')s.running=!s.running;if(id==='timer:reset'&&!s.running)s.clock=0;}
 function advance(seconds){
  for(let t=0;t<seconds-1e-12;){
   const dt=Math.min(maxStep,seconds-t),before=[...s.position],motor=motorStep(dt);
   if(viscous){
    body.resetForces(false);
    if(!s.held){const v=body.linvel(),speed=Math.hypot(v.x,v.y,v.z),drag=-mass*(gamma+quadratic*speed),pos=body.translation(),r=new THREE.Vector3(pos.x,pos.y,pos.z-1).normalize(),vel=new THREE.Vector3(v.x,v.y,v.z),tangent=vel.clone().addScaledVector(r,-vel.dot(r));
     const dry=tangent.length()>1e-5?tangent.normalize().multiplyScalar(-mass*friction):new THREE.Vector3();
     body.addForce({x:drag*v.x+dry.x,y:-mass*(gamma*transverse+quadratic*speed)*v.y+dry.y,z:drag*v.z+dry.z},false);}

   }
   world.timestep=dt;world.step();sync();
   let obstructed=false;const raw=penetration();s.maxSolverPenetration=Math.max(s.maxSolverPenetration,raw);
   if(!s.held){const normal=sweep(before,[...s.position]);if(normal){obstructed=true;const v=new THREE.Vector3(...array(body.linvel())),inward=v.dot(normal);if(inward<0)v.addScaledVector(normal,-inward);body.setLinvel(v3(v.toArray()),true);s.contactCorrections++;sync();}}
   if(motor){const distance=Math.hypot(s.position[0],s.position[1],s.position[2]-1000);if(distance>s.length+.002&&s.length<motor.oldLength){changeLength(Math.min(motor.oldLength,distance));s.winch.rate=0;s.winch.stalled=true;}s.winch.work-=motor.tension*(s.length-motor.oldLength)/1000;
    // Rapier's static rope limit lacks a moving-boundary velocity. Apply the
    // corresponding radial motor constraint impulse without moving the body.
    if(!s.held&&!obstructed&&!s.winch.stalled&&Math.abs(s.winch.rate)>.00001&&distance>=s.length-.2){const r=new THREE.Vector3(...s.position).sub(new THREE.Vector3(...PIVOT)).normalize(),v=new THREE.Vector3(...array(body.linvel()));v.addScaledVector(r,s.winch.rate/1000-v.dot(r));body.setLinvel(v3(v.toArray()),true);sync();}
   }
   s.time+=dt;if(s.running)s.clock+=dt;t+=dt;trace?.advance(dt);audit();

  }
 }
 function answer(a){
  if(viscous){
   const error=Math.abs(a.gamma-gamma),tolerance=.065*gamma;
   const ok=Number.isFinite(a.gamma)&&error<=tolerance;
   s.result={score:Number(ok),error,tolerance,submitted:a};s.phase=ok?'success':'failure';return;
  }
  const error=Math.abs(a.g-gravity)/gravity,ok=Number.isFinite(a.g)&&error<=.015;s.result={score:ok?1:0,target:gravity,relativeError:error,submitted:a};s.phase=ok?'success':'failure';}
 sync();if(audit().max_penetration>.001){world.free();throw Error('Initial collision');}
 return {state:s,trace,pick,move,rotate,release,press,turn,advance,answer,audit,destroy(){world.free();}};
}
