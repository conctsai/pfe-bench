import {THREE} from '../shared/stage.js';
import {face} from '../conductivity/geometry.js';
import {contactArea} from '../conductivity/physics.js';
import {massFixtures} from './mass-geometry.js';
import {DOCK,DIELECTRIC,pairConductancePerArea} from './dock-spec.js';

// The perforated dielectric is the same solid for rendering and collision.
export function dielectricFaceGeometry(f){
  const shape=new THREE.Shape();shape.absarc(0,0,f.r,0,2*Math.PI,false);
  for(const x of [0,DOCK.returnX]){
    const hole=new THREE.Path();hole.absarc(x,0,DOCK.bore,0,2*Math.PI,true);shape.holes.push(hole);
  }
  const g=new THREE.ExtrudeGeometry(shape,{depth:f.length,bevelEnabled:false,curveSegments:64});
  g.translate(0,0,-f.length/2);return g;
}

const cylinder = (r,length,pos,material) => ({type:'cylinder',r,length,pos,material});
const box = (size,pos,material) => ({type:'box',size,pos,material});
const prism = (r,length,pos,material) => ({type:'prism',r,length,pos,material});
export const PLATE = {x:-102,y:-40,r:25,top:38};
export const REST = {x:62,y:-56,top:6};
export const CABINET = {x:9,y:108,front:69,z:72};
export const CARD = {x:190,y:-110,z:48};
export const CONTROL = {voltage:[129,63,43],power:[175,65,43],meterReset:[175,65,21],excitation:[151,63,163]};
export const COUPLINGS = {round:4600,hex:4100}; // W/(m² K), contact pair calibration.
export const AIR = {x:-190,y:-40,z:63.93,mouthX:-151};
// A finite-height, downstream steady jet; the comparator is outside its path.
// The exposed lid is already part of the calibrated inner-cup heat capacity.
export function lidExposure(s){
  const lid=s.instrument.crucible==='hex'?28.93:25.93;
  const q=quaternion(s.pose),normal=new THREE.Vector3(0,0,1).applyQuaternion(q);
  const centre=new THREE.Vector3(0,0,lid).applyQuaternion(q).add(new THREE.Vector3(s.pose.x,s.pose.y,s.pose.z));
  const x=centre.x,inside=x>AIR.mouthX&&x<15;
  if(!inside)return 0;
  return Math.max(0,normal.z)**2*Math.exp(-(((centre.y-AIR.y)/25)**2+((centre.z-AIR.z)/13)**2));
}
export const lidConductance=s=>.02+.10*lidExposure(s);

export function crucibleParts(kind) {
  const hex = kind === 'hex', shell = hex ? prism : cylinder;
  const r = hex ? 27.5 : 26, height = hex ? 24 : 21, b = 1.13;
  return [
    // Calibrated copper transfer base; its limited-conductance specimen
    // bond lies inside the sealed jacket, not in the plate contact gap.
    // Exact union collider avoids an artificial internal contact seam. The
    // two material layers below tile this same external cylinder exactly.
    {...cylinder(hex ? 20 : 22, b, [0,0,b/2], 'shoe'),hidden:true},
    {...cylinder(hex ? 20 : 22, DIELECTRIC.cellThickness, [0,0,DIELECTRIC.cellThickness/2], 'alumina'),renderOnly:true},
    {...cylinder(hex ? 20 : 22, b-DIELECTRIC.cellThickness, [0,0,(b+DIELECTRIC.cellThickness)/2], 'shoe'),renderOnly:true},
    shell(r, height, [0,0,b+height/2], hex ? 'graphite' : 'aluminium'),
    shell(r+.5, 1.7, [0,0,height+b+.85], 'seal'),
    shell(r-.7, 2.1, [0,0,height+b+2.75], hex ? 'graphite' : 'aluminium'),
    cylinder(7, 5, [0,0,height+b+6.3], 'metal'),
    cylinder(9.3, 3.3, [0,0,height+b+10.45], 'rubber'),
  ];
}

export function fixtures() {
  const {x,y,r,top} = PLATE;
  const positions = [];
  for (const dx of [-27,27]) for (const dy of [-27,27]) {
    positions.push(cylinder(5,16,[x+dx,y+dy,17],'ceramic'));
  }
  return [
    box([780,520,20],[0,32,-10],'bench'),
    box([94,91,9],[x,y,4.5],'black'),
    ...positions,
    box([74,74,10],[x,y,30],'ceramic'),
    cylinder(r,2.4,[x,y,top-1.8],'ceramic'),
    {type:'dielectricFace',r,length:DIELECTRIC.heaterThickness,
      pos:[x,y,top-DIELECTRIC.heaterThickness/2],material:'alumina'},
    box([84,74,6],[REST.x,REST.y,3],'rubber'),
    ...[-38,38].map(dx=>box([7,74,8],[REST.x+dx,REST.y,10],'black')),
    box([370,78,130],[CABINET.x,CABINET.y,CABINET.z],'blue'),
    box([370,78,52],[CABINET.x,CABINET.y,163],'blue'),
    {...cylinder(12.9,12,CONTROL.excitation,'black'),axis:'y',hidden:true},
    ...[-154,172].flatMap(dx=>[80,137].map(y=>cylinder(8,7,[dx,y,3.5],'rubber'))),
    box([165,8,94],[CARD.x,CARD.y,CARD.z],'ceramic'),
    box([171,18,2],[CARD.x,CARD.y,1],'rubber'),
    {...cylinder(12.9,12,CONTROL.voltage,'black'),axis:'y',hidden:true},
    ...['power','meterReset'].map(id=>({...box([22,9,11],CONTROL[id],'black'),hidden:true})),
    // External fan/nozzle: room-air boundary, not part of the weighed cell.
    box([34,44,7],[AIR.x,AIR.y,3.5],'black'),
    box([9,14,39],[AIR.x,AIR.y,26.5],'metal'),
    box([35,40,32],[AIR.x,AIR.y,AIR.z],'blue'),
    box([22,30,20],[AIR.mouthX-11,AIR.y,AIR.z],'black'),
    ...massFixtures(),
  ];
}

export function prismVertices(r, length) {
  const xyz = [];
  for (const z of [-length/2,length/2]) for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    xyz.push(r*Math.cos(a),r*Math.sin(a),z);
  }
  return xyz;
}

export function thermalContact(s) {
  const bottom = face(s.pose,-1,0,crucibleParts(s.instrument.crucible)[0].r);
  const flat={x:PLATE.x,y:PLATE.y,z:PLATE.top,pitch:0,yaw:0,roll:0};
  const top = face(flat,1,0,PLATE.r);
  const bores=[0,DOCK.returnX].reduce((a,x)=>a+contactArea(bottom,face({...flat,x:flat.x+x},1,0,DOCK.bore),512),0);
  const area = Math.max(0,contactArea(bottom,top,4096)-bores);
  // Fourier resistance through both dielectric layers plus the calibrated
  // dry interface. Face heat stores are included in plate/base addenda.
  return {area,conductance:area*pairConductancePerArea(COUPLINGS[s.instrument.crucible])};
}

export const quaternion = pose => new THREE.Quaternion().setFromEuler(new THREE.Euler(
  pose.pitch*Math.PI/180,pose.yaw*Math.PI/180,pose.roll*Math.PI/180
));
