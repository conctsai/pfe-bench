import RAPIER from './vendor/rapier.mjs';
import * as THREE from './vendor/three.module.js';
import {clone, rad, createRng, handDelta, clamp} from './core.js';
import {box} from './scene.js';
let initialized;
const quat = p => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(p.pitch), rad(p.yaw), rad(p.roll), 'XYZ'));
const defaultPose = p => ({x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, ...p});
// Rapier narrow-phase contacts on independent coarse proxies; no measurement values.
export async function createHandling({seed = 1, stage, pick = () => null, maxStep = .2, skin = 0,
  fallDistance = 2000, noise = {base: .005, relative: .001, cap: .03}} = {}) {
  if (!(maxStep > 0) || skin < 0) throw new Error('Invalid collision resolution');
  initialized ??= RAPIER.init(); await initialized;
  const world = new RAPIER.World({x: 0, y: 0, z: 0}); world.timestep = 1 / 240;
  const objects = new Map(), rng = createRng(seed); let held = null;
  function sync(o, p, q = quat(p)) {
    o.body.setTranslation({x: p.x, y: p.y, z: p.z}, false); o.body.setRotation(q, false);
    world.propagateModifiedBodyPositionsToColliders();
  }
  function penetration(o) {
    let depth = 0;
    for (const other of objects.values()) if (other !== o) for (const a of o.colliders) for (const b of other.colliders) {
      const contact = a.contactCollider(b, 0); if (contact) depth = Math.max(depth, -contact.distance);
    }
    return depth;
  }
  function travel(o, target, deltaRotation = null) {
    const start = clone(o.pose), q0 = quat(start), q1 = quat(target);
    const distance = Math.hypot(target.x-start.x,target.y-start.y,target.z-start.z);
    const arc = (deltaRotation ? Object.values(deltaRotation).reduce((s,v)=>s+Math.abs(rad(v)),0) : q0.angleTo(q1))*o.radius;
    if(distance+arc<1e-10)return;
    const steps=Math.max(1,Math.ceil((distance+arc)/maxStep));
    const at=t=>{
      const q=deltaRotation?q0.clone().multiply(quat(Object.fromEntries(Object.entries(deltaRotation).map(([k,v])=>[k,v*t])))):q0.clone().slerp(q1,t);
      const e=new THREE.Euler().setFromQuaternion(q,'XYZ'),p={pitch:e.x*180/Math.PI,yaw:e.y*180/Math.PI,roll:e.z*180/Math.PI};
      for(const k of ['x','y','z'])p[k]=start[k]+(target[k]-start[k])*t;
      return {p,q};
    };
    let last=at(0),lastT=0,depth=penetration(o);
    for(let i=1;i<=steps;i++) {
      const t=i/steps,next=at(t);sync(o,next.p,next.q);
      if(penetration(o)>Math.max(skin,depth)+1e-6) {
        // Refine the first contact instead of leaving a maxStep-sized visible gap.
        let lo=lastT,hi=t;
        for(let j=0;j<28;j++){const mid=(lo+hi)/2,p=at(mid);sync(o,p.p,p.q);if(penetration(o)>Math.max(skin,depth)+1e-6)hi=mid;else lo=mid;}
        last=at(lo);break;
      }
      last=next;lastT=t;depth=penetration(o);
    }
    o.pose=last.p;sync(o,last.p,last.q);
  }
  function slide(o, delta) {
    const c=o.constraint;if(c.locked?.())return;
    const limits=c.limits?.()??{},lo=Math.max(c.min,limits.min??c.min),hi=Math.min(c.max,limits.max??c.max);
    if(lo>hi)return;
    const position=['x','y','z'].reduce((v,k,i)=>v+(o.pose[k]-c.origin[i])*c.axis[i],0);
    const request=delta.reduce((v,x,i)=>v+x*c.axis[i],0),next=clamp(position+request,lo,hi);
    const target={...o.pose};for(const [i,k] of ['x','y','z'].entries())target[k]=c.origin[i]+next*c.axis[i];
    travel(o,target);
  }
  return {
    // shapes: {type:'box',size:[x,y,z]}, sphere, cylinder (axis Y), convex.
    add({id, pose = {}, fixed = false, shapes, constraint, object, gripSize}) {
      if (objects.has(id) || !shapes?.length) throw new Error('Unique id and shapes required');
      const body = world.createRigidBody(fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.kinematicPositionBased());
      const o = {id, fixed, object, constraint, pose: defaultPose(pose), body, colliders: [], radius: 0};
      for (const s of shapes) {
        let desc, r;
        if (s.type === 'box') { desc = RAPIER.ColliderDesc.cuboid(...s.size.map(v => v / 2)); r = Math.hypot(...s.size) / 2; }
        else if (s.type === 'sphere') { desc = RAPIER.ColliderDesc.ball(s.radius); r = s.radius; }
        else if (s.type === 'cylinder') { desc = RAPIER.ColliderDesc.cylinder(s.height / 2, s.radius); r = Math.hypot(s.height / 2, s.radius); }
        else if (s.type === 'convex') { desc = RAPIER.ColliderDesc.convexHull(new Float32Array(s.points.flat())); r = Math.max(...s.points.map(p => Math.hypot(...p))); }
        else throw new Error('Unknown shape');
        if (!desc) throw new Error('Invalid convex shape');
        const offset = s.offset ?? [0, 0, 0]; desc.setTranslation(...offset);
        if (s.rotation) desc.setRotation(quat(defaultPose(s.rotation)));
        o.radius = Math.max(o.radius, r + Math.hypot(...offset));
        o.colliders.push(world.createCollider(desc, body));
      }
      if(constraint) {
        const length=Math.hypot(...constraint.axis);
        if(!(length>0)||!Number.isFinite(constraint.min)||!Number.isFinite(constraint.max)||!(constraint.min<=constraint.max))throw new Error('A rail requires an axis and finite ordered limits');
        o.constraint={...constraint,axis:constraint.axis.map(v=>v/length),origin:constraint.origin??[o.pose.x,o.pose.y,o.pose.z]};
      }
      if(object&&!fixed) {
        const size=gripSize??[o.radius*1.4,o.radius*1.4,o.radius];
        const marker=new THREE.Group();marker.userData.raycastIgnore=true;object.add(marker);
        for(const sign of [-1,1]) {
          box(marker,[1.6,size[1]+3,1.5],[sign*(size[0]/2+1),0,size[2]/2+1],'#f0b64b',false);
          for(const y of [-1,1])box(marker,[3.5,1.6,1.5],[sign*(size[0]/2),y*(size[1]/2+1),size[2]/2+1],'#f0b64b',false);
        }
        o.marker=marker;marker.visible=false;
        stage?.registerTarget({id,object,actions:['pick']});
      }
      objects.set(id, o); sync(o, o.pose); return id;
    },
    apply(a, targetId) {
      if(a.action==='pick') {
        // There is one hand: a second pick releases the previous body normally.
        if(held)this.apply({action:'release'});
        const id=targetId===undefined?pick(a.x,a.y):targetId,o=objects.get(id);
        held=o&&!o.fixed?id:null;return;
      }
      const o=objects.get(held);if(!o)return;
      const target={...o.pose};
      if(a.action==='move') {
        const delta=['right','down','lift'].map(k=>handDelta(rng,a[k]??0,noise));
        if(o.constraint)slide(o,delta);
        else {for(const [i,k] of ['x','y','z'].entries())target[k]+=delta[i];travel(o,target);}
      } else if(a.action==='rotate') {
        if(o.constraint)return;
        const delta=Object.fromEntries(['pitch','yaw','roll'].map(k=>[k,handDelta(rng,a[k]??0,noise)]));
        travel(o,target,delta);
      } else if(a.action==='release') {
        if(!o.constraint){target.z-=fallDistance;travel(o,target);}held=null;
      }
    },
    render(){for(const o of objects.values())if(o.object){o.object.position.set(o.pose.x,o.pose.y,o.pose.z);o.object.quaternion.copy(quat(o.pose));if(o.marker)o.marker.visible=held===o.id;}},
    pose: id => clone(objects.get(id).pose),
    snapshot: () => ({held, rng: rng.snapshot(), objects: [...objects.values()].map(o => ({id: o.id, pose: clone(o.pose)}))}),
    restore(s) { held = s.held; rng.restore(s.rng); for (const row of s.objects) { const o = objects.get(row.id); o.pose = clone(row.pose); sync(o, o.pose); } },
    destroy() { world.free(); },
  };
}
