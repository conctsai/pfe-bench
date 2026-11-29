// Read-only native transcription, tied to a real completed render. This is
// reference/test infrastructure local to this apparatus, NOT an evaluator
// tool or an instrument display. It never exposes geometry, target or poses.
import {THREE,cameraFor} from '../shared/stage.js';

export function nativeFrameReader(root,rawRead,renderSize=[1280,720]) {
 const fields=new Map(),history=[];let frame=null,serial=0;
 const [W,H]=renderSize;
 const vector=p=>p?.isVector3?p.clone():new THREE.Vector3(...p);
 function define(name,specification){fields.set(name,specification);}
 function rendered(view) {
  // Values are captured at the SAME instant as the LCD/spot/mesh update.
  // A later world.advance without rendering cannot update this snapshot.
  frame={view:structuredClone(view),values:typeof rawRead==='function'?structuredClone(rawRead()):{},serial:++serial};
 }
 function screen(camera,p) {
  const q=vector(p).project(camera);
  return {x:(q.x+1)*W/2,y:(1-q.y)*H/2,z:q.z};
 }
 function inside(p){return p.z>-1&&p.z<1&&p.x>=2&&p.x<=W-2&&p.y>=2&&p.y<=H-2;}
 function span(camera,a,b) {
  const p=screen(camera,a),q=screen(camera,b);
  if(!inside(p)||!inside(q))return 0;
  return Math.hypot(p.x-q.x,p.y-q.y);
 }
 function visible(camera,p) {
  const point=vector(p);if(!inside(screen(camera,point)))return false;
  const direction=point.clone().sub(camera.position),distance=direction.length();direction.normalize();
  const cast=new THREE.Raycaster(camera.position,direction,0,distance+.17);
  const hits=cast.intersectObjects(root.children,true).filter(hit=>{
   if(!hit.object.isMesh || hit.object.userData.ignoreRay)return false;
   for(let node=hit.object;node;node=node.parent)if(!node.visible)return false;
   return true;
  });
  // Thin printed/decal/index layers are <=0.1 mm apart. A stop head, knob,
  // adjacent member or rear face cannot masquerade as the measuring face.
  return hits.length>0 && Math.abs(hits[0].distance-distance)<.17;
 }
 function readable(camera,spec) {
  const origin=vector(spec.points[0]),normal=vector(spec.normal).normalize();
  if(normal.dot(camera.position.clone().sub(origin).normalize())<.7)return false;
  const quantumPixels=spec.quantum?span(camera,...spec.quantum):null;
  if(spec.quantum && quantumPixels<spec.minimumQuantumPixels)return false;
  for(const glyph of spec.glyphs??[])if(span(camera,...glyph)<(spec.minimumGlyphPixels??10))return false;
  for(const p of spec.points)if(!visible(camera,p))return false;
  return {quantumPixels};
 }
 function read() {
  if(!frame)return Object.freeze({});
  root.updateWorldMatrix(true,true);const camera=cameraFor(frame.view),out={},evidence={};
  for(const [name,specification] of fields) {
   const spec=specification(frame.values);
   if(!spec || spec.value===undefined)continue;
   const quality=readable(camera,spec);
   if(quality){out[name]=structuredClone(spec.value);evidence[name]=quality;}
  }
  history.push({frame:frame.serial,fields:Object.keys(out),evidence});
  return Object.freeze(out);
 }
 // No camera setter, alternate-view argument, raw values or private positions
 // are returned. Audit is for author tests, not reference numeric acquisition.
 return {define,rendered,read,audit:()=>structuredClone(history)};
}
