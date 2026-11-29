import {THREE} from '../shared/stage.js';
import {V} from './video-geometry.js';

// Independent of the dynamic integrator: bounds of actual rendered geometry.
export function videoAudit(root,moving,probe,obstacles,knobs){
 root.updateWorldMatrix(true,true);
 const parts=[],probeParts=[];
 moving.traverse(o=>{if(o.isMesh){parts.push(o);o.userData.clearanceRotor=true;}});
 probe.traverse(o=>{if(o.isMesh){probeParts.push(o);o.userData.clearanceProbe=true;}});
 const inverse=new THREE.Matrix4().copy(moving.matrixWorld).invert(),[px,py,pz]=V.pivot;
 function sweptBox(mesh){
  mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox,out=new THREE.Box3();
  const matrix=new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld),limit=12*Math.PI/180;
  for(const x of [b.min.x,b.max.x]) for(const y of [b.min.y,b.max.y]) for(const z of [b.min.z,b.max.z]){
   const v=new THREE.Vector3(x,y,z).applyMatrix4(matrix),angles=[-limit,limit];
   for(const a of [Math.atan2(-v.z,v.x),Math.atan2(v.x,v.z)])
    for(let k=-2;k<=2;k++) if(Math.abs(a+k*Math.PI)<=limit) angles.push(a+k*Math.PI);
   for(const a of angles) out.expandByPoint(new THREE.Vector3(
    px+v.x*Math.cos(a)-v.z*Math.sin(a),py+v.y,pz+v.x*Math.sin(a)+v.z*Math.cos(a)));
  }
  return out;
 }
 const fixed=[];
 for(const {mesh,kind} of obstacles){
  if(mesh.geometry.type==='TubeGeometry'){
   const a=mesh.geometry.attributes.position,stride=mesh.geometry.parameters.radialSegments+1;
   for(let i=0;i<mesh.geometry.parameters.tubularSegments;i++){
    const b=new THREE.Box3();
    for(let j=i*stride;j<(i+2)*stride;j++) b.expandByPoint(new THREE.Vector3().fromBufferAttribute(a,j).applyMatrix4(mesh.matrixWorld));
    fixed.push({box:b,kind});
   }
  }else fixed.push({box:new THREE.Box3().setFromObject(mesh),kind});
 }
 const separation=(a,b)=>Math.max(b.min.x-a.max.x,a.min.x-b.max.x,b.min.y-a.max.y,a.min.y-b.max.y,b.min.z-a.max.z,a.min.z-b.max.z);
 const bound=o=>new THREE.Box3().setFromObject(o);
 function staticClearance(boxes){
  const r={};
  for(const {box:b,kind} of fixed) for(const a of boxes) r[kind+'_mm']=Math.min(r[kind+'_mm']??Infinity,separation(a,b));
  return r;
 }
 const sweptBoxes=parts.map(sweptBox),minimum=staticClearance(sweptBoxes),envelope=new THREE.Box3();
 sweptBoxes.forEach(b=>envelope.union(b));
 minimum.knob_mm=Math.min(...Object.values(knobs).map(k=>k.position.z-3.5-2.2));
 minimum.parked_probe_sweep_mm=Math.min(...sweptBoxes.flatMap(a=>probeParts.map(p=>separation(a,bound(p)))));
 let maxPenetration=Math.max(0,...Object.values(minimum).map(x=>-x));
 function observe(){
  root.updateWorldMatrix(true,true);
  const rotor=parts.map(bound),probes=probeParts.map(bound),r=staticClearance(rotor);
  r.probe_to_rotor_mm=Math.min(...rotor.flatMap(a=>probes.map(b=>separation(a,b))));
  r.probe_to_shoes_mm=Math.min(...fixed.filter(b=>b.kind==='pole_faces').flatMap(b=>probes.map(a=>separation(a,b.box))));
  // Carriage/lead-screw guide mating surfaces are intentional contacts.
  r.probe_to_surroundings_mm=Math.min(...fixed.filter(b=>b.kind!=='probe_guide').flatMap(b=>probes.map(a=>separation(a,b.box))));
  for(const key of Object.keys(r)) minimum[key]=Math.min(minimum[key]??Infinity,r[key]);
  maxPenetration=Math.max(maxPenetration,...Object.values(minimum).map(x=>Math.max(0,-x)));
 }
 return {observe,report:()=>({max_recorded_penetration:maxPenetration,minimum_clearance:{...minimum},
  swept_range_deg:[-12,12],swept_envelope_mm:{min:envelope.min.toArray(),max:envelope.max.toArray()},
  scope:'mm; analytic continuous rotor envelopes against actual fixed meshes and segmented leads; '+
   'full sweep with Hall blade parked, instantaneous blade/rotor/shoe clearances during insertion. '+
   'Release interlock excludes a swing with the Hall blade inserted. Knob backs versus dial faces. '+
   'Intentional pivot/bearing, fixed assembly, and slide/carriage/lead-screw joints excluded.'})};
}
