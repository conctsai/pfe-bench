import {THREE} from '../shared/stage.js';

// Batch a rigid subassembly only. Triangle positions, normals, UVs and
// materials are preserved in the parent's local coordinates. No visibility
// flags, LOD, optical surfaces, motion or control hit volumes are changed.
export function batchRigidMeshes(stage,parent) {
 const groups=new Map();
 for(const child of [...parent.children]) {
  if(!child.isMesh||Array.isArray(child.material)||child.children.length)continue;
  child.updateMatrix();
  const transformed=child.geometry.clone().applyMatrix4(child.matrix);
  const geometry=transformed.index?transformed.toNonIndexed():transformed;
  if(geometry!==transformed)transformed.dispose();
  const parts=groups.get(child.material)??[];
  parts.push({child,geometry});groups.set(child.material,parts);
 }
 for(const [material,parts] of groups) {
  if(parts.length<2){parts[0].geometry.dispose();continue;}
  const result=new THREE.BufferGeometry();
  for(const name of ['position','normal','uv']) {
   const arrays=parts.map(p=>p.geometry.getAttribute(name));
   if(arrays.some(a=>!a))continue;
   const n=arrays.reduce((sum,a)=>sum+a.array.length,0),values=new Float32Array(n);
   let offset=0;for(const a of arrays){values.set(a.array,offset);offset+=a.array.length;}
   result.setAttribute(name,new THREE.BufferAttribute(values,arrays[0].itemSize));
  }
  for(const p of parts){parent.remove(p.child);p.geometry.dispose();}
  stage.mesh(parent,result,material).name='batched-rigid-knob-surface';
 }
}
