import {THREE} from '../shared/stage.js';

// Batch only rigid opaque geometry, retaining its indexed triangles and normals.
export function batchRigidMeshes(parent,excluded=new Set()) {
 parent.updateWorldMatrix(true,true);
 const inverse=parent.matrixWorld.clone().invert(),groups=new Map();
 function collect(object) {
  if(excluded.has(object)||object.userData.control)return;
  if(object.isMesh&&!object.isInstancedMesh&&!Array.isArray(object.material)&&
     !object.material.transparent&&Object.keys(object.geometry.morphAttributes).length===0) {
   const attributes=Object.entries(object.geometry.attributes);
   if(attributes.every(([,a])=>!a.isInterleavedBufferAttribute)) {
    const signature=JSON.stringify([object.material.uuid,object.castShadow,object.receiveShadow,
     object.renderOrder,Boolean(object.userData.ignoreRay),
     attributes.map(([name,a])=>[name,a.itemSize,a.normalized,a.array.constructor.name])]);
    if(!groups.has(signature))groups.set(signature,[]);
    groups.get(signature).push(object);
   }
  }
  object.children.forEach(collect);
 }
 parent.children.forEach(collect);
 const batches=[];
 for(const objects of groups.values()) {
  if(objects.length<2)continue;
  const geometries=objects.map(object=>object.geometry.clone().applyMatrix4(
   inverse.clone().multiply(object.matrixWorld)));
  const geometry=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometries[0].attributes)) {
   const array=new attribute.array.constructor(geometries.reduce((n,g)=>n+g.attributes[name].array.length,0));
   let offset=0;
   for(const g of geometries) {
    array.set(g.attributes[name].array,offset);offset+=g.attributes[name].array.length;
   }
   geometry.setAttribute(name,new THREE.BufferAttribute(array,attribute.itemSize,attribute.normalized));
  }
  const indices=new Uint32Array(geometries.reduce((n,g)=>n+(g.index?.count??g.attributes.position.count),0));
  let offset=0,base=0;
  for(const g of geometries) {
   const count=g.index?.count??g.attributes.position.count;
   for(let i=0;i<count;i++)indices[offset++]=base+(g.index?g.index.getX(i):i);
   base+=g.attributes.position.count;
  }
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const first=objects[0],batch=new THREE.Mesh(geometry,first.material);
  batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
  batch.renderOrder=first.renderOrder;batch.userData.ignoreRay=first.userData.ignoreRay;
  batch.userData.rigidMeshCount=objects.length;
  parent.add(batch);objects.forEach(object=>object.removeFromParent());
  geometries.forEach(g=>g.dispose());batches.push(batch);
 }
 return batches;
}
