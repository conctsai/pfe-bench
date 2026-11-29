import * as THREE from '../../core/lib3d/vendor/three.module.js';
import {rad,clamp} from '../optics/physics.js';
export {THREE};
export const FRONT={horizontal:18,vertical:24,zoom:1,target:[600,0,90]};
export function cameraFor(v){
 const c=new THREE.PerspectiveCamera(30,1280/720,1,20000),distance=1500/v.zoom,h=rad(v.horizontal),e=rad(v.vertical);
 c.up.set(0,0,1);c.position.set(v.target[0]+distance*Math.sin(h)*Math.cos(e),v.target[1]-distance*Math.cos(h)*Math.cos(e),v.target[2]+distance*Math.sin(e));
 if(v.viewOffsetY)c.setViewOffset(1280,720,0,v.viewOffsetY*720,1280,720);
 c.lookAt(...v.target);c.updateMatrixWorld(true);return c;
}
export function project(view,point){const p=new THREE.Vector3(...point).project(cameraFor(view));return {x:(p.x+1)/2,y:(1-p.y)/2};}
export function cameraDelta(view,a){
 if(a.frame!=='camera')return [a.right??0,a.down??0,a.lift??0];
 const c=cameraFor(view),right=new THREE.Vector3().setFromMatrixColumn(c.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(c.matrixWorld,1),back=new THREE.Vector3().setFromMatrixColumn(c.matrixWorld,2);
 return right.multiplyScalar(a.right??0).addScaledVector(up,-(a.down??0)).addScaledVector(back,a.lift??0).toArray();
}
export function createStage(canvas,{buildOnly=false,renderSize=[1280,720]}={}){
 buildOnly=buildOnly||canvas?.dataset?.ulabBuildOnly==='1';
 const [width,height]=renderSize;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1280||width>3840||width*9!==height*16)throw Error('Expected a 16:9 render size from 1280×720 to 3840×2160');
 const renderer=canvas&&!buildOnly?new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true}):null;
 renderer?.setSize(width,height,false);renderer?.setPixelRatio(1);
 if(renderer){renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;}
 const scene=new THREE.Scene();scene.background=new THREE.Color('#d9dfe4');
 scene.add(new THREE.HemisphereLight('#edf4ff','#555b61',2.8));
 const key=new THREE.DirectionalLight('#fff8ee',3.1);key.position.set(300,-400,850);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-1000,right:1000,top:650,bottom:-650,near:5,far:2000});key.shadow.bias=-.0003;key.target.position.set(600,0,50);scene.add(key,key.target);
 const fill=new THREE.DirectionalLight('#bacfff',1.2);fill.position.set(800,350,600);scene.add(fill);
 const root=new THREE.Group();scene.add(root);const resources=[],targets=new Map();let observedCamera=null;
 function mat(color,metalness=0,roughness=.5){const m=new THREE.MeshStandardMaterial({color,metalness,roughness});resources.push(m);return m;}
 const materials={black:mat('#28333c',.55,.34),metal:mat('#b7c4cd',.8,.25),steel:mat('#e0e4e7',.9,.23),rubber:mat('#192127',0,.9),white:mat('#e7e6dd',0,.8),ink:mat('#131c22'),blue:mat('#315577',.55),bench:mat('#b7b2a9',0,.92)};
 function mesh(parent,geometry,material,pos=[0,0,0]){resources.push(geometry);const m=new THREE.Mesh(geometry,material);m.position.set(...pos);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 function box(parent,size,pos,material=materials.black){return mesh(parent,new THREE.BoxGeometry(...size),material,pos);}
 function cylinder(parent,r,length,pos,material=materials.metal,axis='z'){
  const g=new THREE.CylinderGeometry(r,r,length,64);if(axis==='z')g.rotateX(Math.PI/2);if(axis==='x')g.rotateZ(Math.PI/2);return mesh(parent,g,material,pos);
 }
 function ring(parent,inner,outer,length,pos,material=materials.black,axis='x'){
  const sh=new THREE.Shape();sh.absarc(0,0,outer,0,Math.PI*2,false);const hole=new THREE.Path();hole.absarc(0,0,inner,0,Math.PI*2,true);sh.holes.push(hole);
  const g=new THREE.ExtrudeGeometry(sh,{depth:length,bevelEnabled:false,curveSegments:64});g.translate(0,0,-length/2);if(axis==='x')g.rotateY(Math.PI/2);return mesh(parent,g,material,pos);
 }
 function bolt(parent,pos,r=2,axis='z'){
  const g=new THREE.Group();g.position.set(...pos);if(axis==='x')g.rotation.y=Math.PI/2;if(axis==='y')g.rotation.x=Math.PI/2;parent.add(g);
  cylinder(g,r,1.1,[0,0,0],materials.steel);box(g,[r*1.2,.45,.1],[0,0,.59],materials.ink);return g;
 }
 function knob(parent,pos,r=8,axis='y'){
  const g=new THREE.Group();g.position.set(...pos);if(axis==='y')g.rotation.x=Math.PI/2;if(axis==='x')g.rotation.y=Math.PI/2;parent.add(g);
  cylinder(g,r,7,[0,0,0],materials.black);cylinder(g,r-1,1,[0,0,4],materials.metal);
  for(let i=0;i<36;i++){const a=i*Math.PI/18;const ridge=box(g,[1.1,1.2,6],[r*Math.cos(a),r*Math.sin(a),0],materials.black);ridge.rotation.z=a;}
  box(g,[r*1.35,.8,.2],[0,0,4.6],materials.ink);g.userData.baseQuaternion=g.quaternion.clone();return g;
 }
 function texture(width,height,draw){
  if(!canvas)return null;const c=document.createElement('canvas');c.width=width;c.height=height;draw(c.getContext('2d'),c);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;resources.push(t);return {canvas:c,texture:t};
 }
 function panel(parent,size,pos,tex,axis='z'){
  if(!tex)return null;const m=new THREE.MeshBasicMaterial({map:tex.texture,side:THREE.DoubleSide});resources.push(m);const o=mesh(parent,new THREE.PlaneGeometry(...size),m,pos);
  if(axis==='x')o.rotation.set(Math.PI/2,Math.PI/2,0); // plane u along Y, v along Z
  else if(axis==='y')o.rotation.x=Math.PI/2;
  return o;
 }
 function register(id,object,actions){targets.set(id,{object,actions});object.userData.control=id;}
 function ray(x,y){const r=new THREE.Raycaster();r.setFromCamera(new THREE.Vector2(2*x-1,1-2*y),observedCamera);return r;}
 function intersections(x,y){
  if(!observedCamera)return [];return ray(x,y).intersectObject(root,true).filter(h=>{for(let p=h.object;p;p=p.parent)if(!p.visible||p.userData.ignoreRay)return false;return true;});
 }
 function hit(x,y,action=null){const h=intersections(x,y)[0];if(!h)return null;let id=null;for(let p=h.object;p;p=p.parent)if(p.userData.control){id=p.userData.control;break;}
  if(action&&(!id||!targets.get(id).actions.includes(action)))return null;return {id,point:h.point.toArray()};
 }
 function focus(x,y){return intersections(x,y)[0]?.point.toArray()??null;}
 function render(view){observedCamera=cameraFor(view);root.updateWorldMatrix(true,true);renderer?.render(scene,observedCamera);}
 function controlPoint(id,view){
  // Private reference helper. Search only rendered visible surfaces; no padded
  // hit boxes or automatic focus is part of the Agent action interface.
  const t=targets.get(id);if(!t)return null;const b=new THREE.Box3().setFromObject(t.object),center=b.getCenter(new THREE.Vector3()),p=project(view,center.toArray());
  for(const offset of [[0,0],...Array.from({length:100},(_,i)=>[(i%10-4.5)*.003,(Math.floor(i/10)-4.5)*.003])]){
   const x=p.x+offset[0],y=p.y+offset[1];if(x<0||x>1||y<0||y>1)continue;if(hit(x,y)?.id===id)return {x,y};
  }return null;
 }
 function destroy(){const all=new Set(resources);scene.traverse(o=>{if(o.geometry)all.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])all.add(m);});all.forEach(x=>x.dispose());renderer?.dispose();}
 return {scene,root,materials,mat,box,cylinder,ring,bolt,knob,texture,panel,mesh,register,hit,focus,render,controlPoint,destroy,targets};
}
export function look(view,a,stage,front=FRONT){
 if(a.action==='front')return structuredClone(front);
 const v=structuredClone(view);if(a.focus_x!==undefined||a.focus_y!==undefined){const p=stage.focus(a.focus_x??.5,a.focus_y??.5);if(p){v.target=p;delete v.viewOffsetY;}}
 v.horizontal=((v.horizontal+(a.horizontal??0)+540)%360)-180;v.vertical=clamp(v.vertical+(a.vertical??0),-85,85);v.zoom=clamp(v.zoom*(a.zoom??1),.4,35);return v;
}
