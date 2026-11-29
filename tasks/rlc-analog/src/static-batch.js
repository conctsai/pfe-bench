// Rendering-only batching of immutable fixture surfaces. No tessellation,
// material, scale, control hit envelope or numerical acquisition is changed.
// Registered control subtrees and transparent objects are deliberately retained.
import {THREE} from '../shared/stage.js';
export function batchStaticFixtures(root){
 root.updateWorldMatrix(true,true);
 const inverse=root.matrixWorld.clone().invert(),buckets=new Map();
 root.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)||o.material.transparent||o.material.opacity!==1)return;
  for(let p=o;p&&p!==root;p=p.parent)if(p.userData.control||!p.visible)return;
  const g=o.geometry;if(g.morphAttributes&&Object.keys(g.morphAttributes).length)return;
  const names=Object.keys(g.attributes).sort();
  if(names.some(n=>!['position','normal','uv'].includes(n)))return;
  const key=[o.material.uuid,o.castShadow,o.receiveShadow,...names.map(n=>n+':'+g.attributes[n].itemSize)].join('|');
  if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(o);
 });
 const batches=[];
 for(const originals of buckets.values()){
  if(originals.length<2)continue;
  const parts=originals.map(o=>{
   const g=o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld));
   const expanded=g.index?g.toNonIndexed():g;if(expanded!==g)g.dispose();return expanded;
  });
  const geometry=new THREE.BufferGeometry();
  for(const name of Object.keys(parts[0].attributes)){
   const attributes=parts.map(g=>g.attributes[name]),count=attributes.reduce((n,a)=>n+a.count,0),size=attributes[0].itemSize,values=new Float32Array(count*size);let offset=0;
   for(const a of attributes){values.set(a.array,offset);offset+=a.array.length;}
   geometry.setAttribute(name,new THREE.BufferAttribute(values,size));
  }
  const first=originals[0],mesh=new THREE.Mesh(geometry,first.material);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  originals.forEach(o=>o.removeFromParent());root.add(mesh);parts.forEach(g=>g.dispose());
  // Author tests can inspect these geometry objects; no public readout uses them.
  batches.push({mesh,originals});
 }
 root.updateWorldMatrix(true,true);return batches;
}
