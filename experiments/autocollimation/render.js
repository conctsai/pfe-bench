import {THREE} from '../shared/stage.js';
import {RETURN_HEAD as HEAD,SCREEN_DISTANCE,MIRROR} from './geometry.js';

export function addReturnHead(stage,optic){
 const {materials:m,box,bolt,mesh,texture,panel,cylinder}=stage;
 const frame=new THREE.Group();frame.position.x=HEAD.splitterX;optic.add(frame);
 // The local +X normal is turned toward −Y for the returned reflection.
 frame.rotation.z=-Math.PI/4;
 const uw=HEAD.splitterWidth/2,vh=HEAD.splitterHeight/2;
 for(const y of [-uw-1,uw+1])box(frame,[3,2,HEAD.splitterHeight+4],[0,y,0],m.black);
 for(const z of [-vh-1,vh+1])box(frame,[3,HEAD.splitterWidth,2],[0,0,z],m.black);
 const membrane=new THREE.MeshPhysicalMaterial({color:'#aac7ce',roughness:.07,metalness:.35,opacity:.34,
  transparent:true,side:THREE.DoubleSide,depthWrite:false});
 mesh(frame,new THREE.BoxGeometry(.18,HEAD.splitterWidth,HEAD.splitterHeight),membrane);
 box(optic,[60,30,4],[56,0,-26],m.metal);
 for(const sign of [-1,1])box(optic,[5,5,4],[HEAD.splitterX+sign*15,sign*15,-23.4],m.black);
 box(optic,[26,21,7],[34,0,-24.5],m.black);
 for(const x of [42,82])bolt(optic,[x,0,-23.6],1.9);
 const D=SCREEN_DISTANCE,S=HEAD.screenSize;
 // A translucent screen shows the image on its observer-facing surface.
 for(const sign of [-1,1]){
  const edge=sign*(S/2+1.75);
  box(optic,[3.5,4,S+7],[HEAD.splitterX+edge,-D+1.8,0],m.black);
  box(optic,[S,4,3.5],[HEAD.splitterX,-D+1.8,edge],m.black);
 }
 const diffuser=new THREE.MeshStandardMaterial({color:'#6c7b80',roughness:.84});
 box(optic,[S,.24,S],[HEAD.splitterX,-D+.13,0],diffuser);
 box(optic,[14,D-16,4],[HEAD.splitterX,(-D-17)/2,-20],m.metal);
 box(optic,[14,8,7],[HEAD.splitterX,-17,-23.5],m.black);
 const tex=texture(384,384,()=>{});
 const face=panel(optic,[S,S],[HEAD.splitterX,-D,0],tex,'y');
 if(face)face.castShadow=false;
 for(const x of [HEAD.splitterX-18.7,HEAD.splitterX+18.7])
  for(const z of [-18.7,18.7])bolt(optic,[x,-D-.2,z],.85,'y');
 const mark=new THREE.MeshBasicMaterial({color:'#546266'});
 for(const sign of [-1,1]){
  const c=sign*5;
  const v=box(optic,[.08,.02,7],[HEAD.splitterX,-D-.025,c],mark);
  const h=box(optic,[7,.02,.08],[HEAD.splitterX+c,-D-.025,0],mark);
  for(const tick of [v,h]){tick.castShadow=false;tick.userData.ignoreRay=true;}
 }
 for(const z of [-21,21])cylinder(optic,1.5,2,[HEAD.splitterX-12,-15,z],m.steel);
 return tex;
}

export function addMirror(stage,optic,s){
 const {materials:m,box,ring,cylinder,register,knob}=stage;
 ring(optic,MIRROR.inner,MIRROR.outer,12,[0,0,0],m.black);
 const yaw=new THREE.Group(),disc=new THREE.Group();optic.add(yaw);yaw.add(disc);
 const metal=new THREE.MeshStandardMaterial({color:'#c0cad0',metalness:.87,roughness:.15});
 const backing=new THREE.MeshStandardMaterial({color:'#576068',metalness:.65,roughness:.33});
 cylinder(disc,MIRROR.radius,4.28,[.06,0,0],backing,'x');
 cylinder(disc,MIRROR.radius,.12,[MIRROR.face+.06,0,0],metal,'x');
 ring(disc,MIRROR.radius,MIRROR.carrierRadius,4.8,[0,0,0],m.metal);
 ring(yaw,MIRROR.gimbalInner,MIRROR.gimbalOuter,5.6,[0,0,0],m.steel);
 for(const sign of [-1,1]){
  cylinder(yaw,1.3,2.1,[0,sign*24.6,0],m.steel,'y');
  cylinder(optic,2.1,6,[0,0,sign*28],m.steel,'z');
 }
 const controls={};
 for(const [name,x,z] of [['pitch',-13,13],['yaw',13,-13]]){
  box(optic,[12,15,8],[x,-29,z],m.black);
  cylinder(optic,2,4.4,[x,-37.6,z],m.steel,'y');
  controls[name]=knob(optic,[x,-42,z],s.instrument.mount==='fine'?5.2:6.6,'y');
  register('mirror:'+name,controls[name],['turn']);
 }
 return {yaw,disc,controls};
}
