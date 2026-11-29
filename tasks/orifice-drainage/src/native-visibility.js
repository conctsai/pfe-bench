import {THREE,cameraFor} from '../shared/stage.js';
import {freezeReadings} from './native-readings.js';

// Not an evaluator API. This read-only reference facade acquires only a panel
// which the most recent rendered public view actually presents, at its painted
// precision. No camera change, focus, state advance or remembered data occurs.
export function nativePanels(stage,epoch,renderSize=[1280,720]) {
 const surfaces=new Map(),[width,height]=renderSize;
 let observed=null;
 function panel(key,parent,size,pos,tex,axis='z',minimum=[380,210]) {
  let face=stage.panel(parent,size,pos,tex,axis);
  if(!face) {
   // A headless test retains the identical physical reading plane. Canvas
   // availability must not change its occlusion/acquisition geometry.
   face=stage.mesh(parent,new THREE.PlaneGeometry(...size),new THREE.MeshBasicMaterial({color:'#e6e4da',side:THREE.DoubleSide}),pos);
   if(axis==='x')face.rotation.set(Math.PI/2,Math.PI/2,0);else if(axis==='y')face.rotation.x=Math.PI/2;
  }
  face.castShadow=false;face.receiveShadow=false;
  face.material.polygonOffset=true;face.material.polygonOffsetFactor=-2;face.material.polygonOffsetUnits=-2;
  face.userData.nativeReading=key;
  surfaces.set(key,{face,size:[...size],minimum:[...minimum]});
  return face;
 }
 function clearRay(surface,worldPoint,camera) {
  const screen=worldPoint.clone().project(camera),ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(screen.x,screen.y),camera);
  const hit=ray.intersectObject(stage.root,true).find(h=>{
   for(let p=h.object;p;p=p.parent)if(!p.visible||p.userData.ignoreRay)return false;
   // Weakly tinted transparent vessel walls are not opaque reading shutters.
   const m=h.object.material;
   return !(m&&!Array.isArray(m)&&m.transparent&&m.opacity<.25);
  });
  return hit?.object===surface.face;
 }
 function visible(surface,view) {
  const camera=cameraFor(view),{face,size,minimum}=surface;
  const center=face.getWorldPosition(new THREE.Vector3());
  const normal=new THREE.Vector3(0,0,1).transformDirection(face.matrixWorld);
  if(normal.dot(camera.position.clone().sub(center).normalize())<.35)return false;
  const point=(u,v)=>face.localToWorld(new THREE.Vector3(u*size[0],v*size[1],0));
  const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v])=>point(u,v).project(camera));
  if(corners.some(p=>p.z< -1||p.z>1||Math.abs(p.x)>.99||Math.abs(p.y)>.99))return false;
  const px=p=>[(p.x+1)*width/2,(1-p.y)*height/2],c=corners.map(px);
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(Math.min(distance(c[0],c[1]),distance(c[2],c[3]))<minimum[0]||
     Math.min(distance(c[1],c[2]),distance(c[3],c[0]))<minimum[1])return false;
  // Sample the actual text-bearing face, including the auxiliary status rows.
  for(const u of [-.42,-.21,0,.21,.42])for(const v of [-.4,-.2,0,.2,.4])if(!clearRay(surface,point(u,v),camera))return false;
  return true;
 }
 return {
  panel,
  presented(view,readings){observed={view:structuredClone(view),readings,epoch:epoch()};},
  readVisible() {
   if(!observed||observed.epoch!==epoch())return Object.freeze({});
   const result={};
   for(const [key,surface] of surfaces)if(observed.readings[key]&&visible(surface,observed.view))result[key]=structuredClone(observed.readings[key].values);
   return freezeReadings(result);
  }
 };
}
