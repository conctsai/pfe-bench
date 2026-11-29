// Native reading gates and geometric light occlusion. No target quantities.
import {THREE,cameraFor,project} from '../shared/stage.js';

export function nativePanel(stage,size,pos,tex,axis='y'){
 let p=stage.panel(stage.root,size,pos,tex,axis);
 // Geometry-only tests still instantiate the same physical display surface.
 // Browser observations always use the actual canvas texture above.
 if(!p){p=stage.mesh(stage.root,new THREE.PlaneGeometry(...size),new THREE.MeshBasicMaterial({color:'#c2d0bd',side:THREE.DoubleSide}),pos);if(axis==='y')p.rotation.x=Math.PI/2;}
 p.castShadow=false;return p;
}
function under(object,parent){for(let p=object;p;p=p.parent)if(p===parent)return true;return false;}
function live(object){for(let p=object;p;p=p.parent)if(!p.visible)return false;return true;}
function photons(object){for(let p=object;p;p=p.parent)if(p.userData.opticalRay)return true;return false;}
function transparent(object){const ms=Array.isArray(object.material)?object.material:[object.material];return ms.length&&ms.every(m=>m?.transparent&&m.opacity<.5);}

export function firstOpaque(stage,a,b,{ignore=[],target=null}={}){
 const av=new THREE.Vector3(...a),d=new THREE.Vector3(...b).sub(av),length=d.length();
 if(!(length>1e-6))return null;d.divideScalar(length);
 const objects=[];stage.root.traverse(o=>{
  if(!o.isMesh||!live(o)||ignore.some(p=>under(o,p)))return;
  if(target&&under(o,target)){objects.push(o);return;}
  if(photons(o)||transparent(o))return;objects.push(o);
 });
 const ray=new THREE.Raycaster(av.clone().addScaledVector(d,.002),d,0,length+.02);
 const hit=ray.intersectObjects(objects,false)[0];
 return hit?{object:hit.object,point:hit.point.toArray(),distance:hit.distance+.002}:null;
}
export function clearSegment(stage,a,b,ignore=[]){
 const hit=firstOpaque(stage,a,b,{ignore}),length=new THREE.Vector3(...b).distanceTo(new THREE.Vector3(...a));
 return {clear:!hit||hit.distance>=length-.015,end:hit&&hit.distance<length-.015?hit.point:b};
}
export function visiblePoint(stage,view,point,object){
 if(!object||!live(object))return false;
 const cam=cameraFor(view),p=new THREE.Vector3(...point).project(cam);
 if(p.z< -1||p.z>1||Math.abs(p.x)>.995||Math.abs(p.y)>.995)return false;
 const hit=firstOpaque(stage,cam.position.toArray(),point,{target:object});
 return Boolean(hit&&under(hit.object,object));
}
export function readableFace(stage,view,object,center,width,height,minWidth=90,minHeight=22){
 if(!object)return false;const cam=cameraFor(view);
 // The native numeral face is read from its front, not as mirrored back text.
 if(cam.position.y>=center[1])return false;
 const points=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,z])=>[center[0]+x*width,center[1],center[2]+z*height]);
 const ps=points.map(p=>project(view,p));
 if(ps.some(p=>p.x<0||p.x>1||p.y<0||p.y>1))return false;
 const dx=Math.hypot((ps[1].x-ps[0].x)*1280,(ps[1].y-ps[0].y)*720),dz=Math.hypot((ps[3].x-ps[0].x)*1280,(ps[3].y-ps[0].y)*720);
 if(dx<minWidth||dz<minHeight)return false;
 return [[0,0],[-.3,-.3],[.3,-.3],[-.3,.3],[.3,.3]].every(([x,z])=>visiblePoint(stage,view,[center[0]+x*width,center[1],center[2]+z*height],object));
}
