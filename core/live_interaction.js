import * as THREE from './lib3d/vendor/three.module.js';
// Human preview uses live raycasting. The Agent renderer keeps its immutable
// observation snapshots; none of this module is imported by the Agent task.
export function createLiveInteraction(root){
 const owners=new Map(),targets=new Map();let camera,meshes=[],clicks=[];
 function visible(o){for(let p=o;p;p=p.parent)if(!p.visible||p.userData.raycastIgnore)return false;return true;}
 function hits(x,y){
  if(!camera)return [];
  const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(2*x-1,1-2*y),camera);
  return ray.intersectObjects(meshes,false).filter(h=>visible(h.object));
 }
 function owner(o){for(let p=o;p;p=p.parent){const id=owners.get(p);if(id)return id;}return null;}
 return {
  register(t){targets.set(t.id,t);owners.set(t.id==='carriage'?t.object.parent:t.object,t.id);},
  capture(c){camera=c;if(!meshes.length)root.traverse(o=>{if(o.isMesh)meshes.push(o);});},
  at(x,y){const h=hits(x,y)[0];return h?{id:owner(h.object),point:[h.point.x,-h.point.y,h.point.z]}:null;},
  focusPoint(x,y){return this.at(x,y)?.point??null;},
  click(a,step){const hit=this.at(a.x,a.y),id=hit?.id??null;clicks.push({step,action:a.action,x:a.x,y:a.y,target:id});return id;},
  snapshot(){return [...clicks];},restore(saved){clicks=[...saved];},destroy(){owners.clear();targets.clear();meshes=[];}
 };
}
