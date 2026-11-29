import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {AXIS,BEARING,RAILS,STOP_LENGTH,STOP_CENTRES,DRIVE,LEAD,TRAVEL,CABLE_TERMINALS} from './geometry.js';

class HelixX extends THREE.Curve {
 constructor(radius,length,turns,direction=1){
  super();
  Object.assign(this,{radius,length,turns,direction});
 }
 getPoint(t,out=new THREE.Vector3()){
  const theta=2*Math.PI*this.turns*t;
  return out.set((t-.5)*this.length*this.direction,this.radius*Math.cos(theta),this.radius*Math.sin(theta));
 }
}

export function buildFixture(stage,primary,secondary){
 const {root,materials:m,mesh,box,cylinder,ring,bolt,knob,register}=stage,h=hardware(stage);
 const aluminum=new THREE.MeshStandardMaterial({color:'#a1b1bb',metalness:.62,roughness:.38});
 const bobbin=new THREE.MeshStandardMaterial({color:'#ddd2b4',roughness:.64});
 const copper=new THREE.MeshStandardMaterial({color:'#ba6531',metalness:.78,roughness:.33});
 const darkCopper=new THREE.MeshStandardMaterial({color:'#a95228',metalness:.72,roughness:.36});
 const plate=new THREE.MeshStandardMaterial({color:'#3a5365',metalness:.54,roughness:.45});
 const {x,y,z}=AXIS;
 const fixed=new THREE.Group(),moving=new THREE.Group();
 root.add(fixed,moving);
 fixed.position.set(x,y,0);
 moving.position.set(x+TRAVEL[0],y,0);
 const tube=(parent,curve,radius,segments,material)=>mesh(parent,new THREE.TubeGeometry(curve,segments,radius,8,false),material);

 function boredBlock(parent,length,localX,localY,localZ,material){
  const {width,height}=BEARING;
  const shape=new THREE.Shape();
  shape.moveTo(-height/2,-width/2);
  shape.lineTo(height/2,-width/2);
  shape.lineTo(height/2,width/2);
  shape.lineTo(-height/2,width/2);
  shape.closePath();
  for(const [offset,radius] of [[-RAILS.offset,RAILS.radius],[0,RAILS.screw],[RAILS.offset,RAILS.radius]]){
   const hole=new THREE.Path();
   hole.absarc(0,offset,radius+RAILS.clearance,0,2*Math.PI,true);
   shape.holes.push(hole);
  }
  const geom=new THREE.ExtrudeGeometry(shape,{depth:length,bevelEnabled:false,curveSegments:40});
  geom.translate(0,0,-length/2);
  geom.rotateY(Math.PI/2);
  return mesh(parent,geom,material,[localX,localY,localZ]);
 }
 function coil(parent,pack,baseZ){
  const flangeRadius=pack.outer+3.2;
  ring(parent,pack.inner-2,pack.inner,17,[0,0,z],bobbin,'x');
  for(const sign of [-1,1]){
   ring(parent,pack.inner-2,flangeRadius-1.3,2,[sign*9.4,0,z],bobbin,'x');
   ring(parent,flangeRadius-1.3,flangeRadius,2,[sign*9.4,0,z],m.black,'x');
   const height=z-flangeRadius-baseZ;
   box(parent,[3.2,14,height+.7],[sign*9.1,0,baseZ+(height+.7)/2],aluminum);
  }
  const winding=new THREE.Group();
  parent.add(winding);
  winding.position.z=z;
  const turnCount=pack.axial.length,length=turnCount*pack.pitch;
  let previous=null;
  const ends=[];
  for(const [layer,radius] of pack.radial.entries()){
   const curve=new HelixX(radius,length,turnCount,layer%2?-1:1);
   const material=layer%2?copper:darkCopper;
   const start=curve.getPoint(0),end=curve.getPoint(1);
   if(previous)tube(winding,new THREE.LineCurve3(previous,start),pack.pitch*.455,2,material);
   else ends.push(start);
   tube(winding,curve,pack.pitch*.455,turnCount*28,material);
   previous=end;
  }
  ends.push(previous);
  // A separate insulating carrier keeps the binding posts clear of the spool.
  const ty=flangeRadius+12,tz=z-12;
  box(parent,[18,12,5],[0,ty,tz-2.5],bobbin);
  box(parent,[7,4,tz-baseZ-5],[0,ty,(baseZ+tz-5)/2],aluminum);
  box(parent,[16,ty-30,3],[0,(ty+30)/2,baseZ+1.5],aluminum);
  const terminals=[-5,5].map((dx,i)=>h.terminal(parent,[dx,ty,tz],i?m.rubber:m.blue));
  for(const [i,end] of ends.entries()){
   const terminal=terminals[i];
   h.cable(parent,[[end.x,end.y,end.z+z],[end.x,flangeRadius+1,z+2],[terminal[0],ty-5,tz+11],terminal],copper,.5);
  }
  return terminals;
 }
 // Bench rail base, bearing supports, through-bored end plates and spindle.
 box(root,[157,151,7],[x+35,y,3.5],plate);
 for(const stop of STOP_CENTRES){
  box(root,[STOP_LENGTH+4,74,21],[stop,y,17.5],plate);
  boredBlock(root,STOP_LENGTH,stop,y,BEARING.z,aluminum);
  for(const dy of [-33,33])bolt(root,[stop,y+dy,BEARING.z+7.8],1.7);
 }
 for(const [i,limit] of TRAVEL.entries()){
  box(root,[10,14,1],[x+limit,y-54,7.5],m.black);
  h.print(root,i?'B':'A',[6,7],[x+limit,y-55,8.1],'#edf0ed');
 }
 for(const dy of [-RAILS.offset,RAILS.offset]){
  cylinder(root,RAILS.radius,85,[695,y+dy,BEARING.z],m.steel,'x');
 }
 const spindle=new THREE.Group();
 root.add(spindle);
 spindle.position.set(700,y,BEARING.z);
 cylinder(spindle,2.13,91,[0,0,0],m.steel,'x');
 tube(spindle,new HelixX(2.18,81,81/LEAD),.28,27*12,m.metal);
 const drive=knob(root,DRIVE,12,'x');
 register('spacing',drive,['turn']);
 box(fixed,[18,59,4],[0,0,9],m.metal);
 box(fixed,[15,46,30],[0,0,26],plate);
 box(fixed,[19,53,4],[0,0,42],aluminum);
 boredBlock(moving,BEARING.length,0,0,BEARING.z,aluminum);
 box(moving,[18,64,4],[0,0,44],plate);
 box(moving,[2,16,2],[0,-44,33],m.steel);
 box(moving,[1.6,2,24],[0,-51,21],m.steel);
 for(const dx of [-6,6])for(const dy of [-24,24])bolt(moving,[dx,dy,46.6],1.9);
 const terminals=[coil(fixed,primary,44),coil(moving,secondary,46)];
 let previous=null,cables=[];
 function sync(separation){
  moving.position.x=x+separation;
  const angle=(separation-TRAVEL[0])/LEAD*2*Math.PI;
  h.spin(drive,angle);
  spindle.rotation.x=angle;
  if(separation===previous)return;
  previous=separation;
  for(const cable of cables){root.remove(cable);cable.geometry.dispose();}
  cables=[];
  for(const [i,ts] of terminals.entries())for(const [j,[dx,dy,dz]] of ts.entries()){
   const xx=x+(i?separation:0)+dx,yy=y+dy;
   const tailX=i?781+j*4:616-j*4;
   const terminal=(i?CABLE_TERMINALS.secondary:CABLE_TERMINALS.primary)[j];
   const points=[[xx,yy,dz],[xx,yy+11,dz-4],[tailX,yy+18,36],[tailX,yy+11,12],[tailX,yy-5,12],[tailX,-85,11],terminal];
   cables.push(h.cable(root,points,i?m.blue:m.rubber,1.45));
  }
 }
 return {fixed,moving,sync};
}
