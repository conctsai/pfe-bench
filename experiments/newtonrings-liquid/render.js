import {THREE} from '../shared/stage.js';
import {PLATE_Z,LENS_RADIUS} from '../newtonrings/physics.js';
import {FLUID,metering,TAB,TAB_STOPS,VALVE,portOpen} from './geometry.js';

const TAU=2*Math.PI;
export function makeFluidHardware(stage,h,s){
 const {root,materials:m,box,cylinder,ring,mesh,register,bolt}=stage;
 const {axisY:y,axisZ:z,barrelStart,barrelEnd,pistonStart,pistonLength,stemLength}=FLUID;
 const {bore,pitch}=metering(s);
 const glass=new THREE.MeshPhysicalMaterial({color:'#c1dce2',transparent:true,opacity:.37,roughness:.13,metalness:0,
  side:THREE.DoubleSide,depthWrite:false});
 const tint=new THREE.MeshStandardMaterial({color:'#3d98a5',transparent:true,opacity:.62,roughness:.3,depthWrite:false});
 const knobMaterial=new THREE.MeshStandardMaterial({color:'#9e5d37',roughness:.49,metalness:.32});

 box(root,[121,28,5],[61,y,2.5],m.blue);
 box(root,[12,16,34],[12,y,20],m.black);
 for(const x of [48,105]){
  box(root,[9,16,28],[x,y,20],m.blue);
  ring(root,3.7,7,7,[x,y,z],m.metal,'x');
  for(const b of [-7,7])bolt(root,[x,y+b,5.6],1.7);
 }
 ring(root,bore,3.6,barrelEnd-barrelStart,[(barrelStart+barrelEnd)/2,y,z],glass,'x');
 for(const x of [barrelStart,barrelEnd])ring(root,bore,4.5,2.6,[x,y,z],m.steel,'x');
 ring(root,.72,3.8,7,[barrelEnd+3,y,z],m.metal,'x');
 const contents=cylinder(root,bore-.04,1,[0,y,z],tint,'x');
 box(root,[23,1,5.4],[60,y-4.2,z-3.7],m.steel);
 const scaleZero=pistonStart+pistonLength/2,area=Math.PI*bore**2;
 for(let dose=0;dose<=FLUID.travel*area;dose+=10){
  const x=scaleZero+dose/area;
  box(root,[.12,.035,dose%40===0?1.85:1.05],[x,y-4.73,z-1.9],m.ink);
  if(dose%40===0)h.print(root,String(dose),[2.5,1.55],[x,y-4.75,z-4.2],'#293843','y');
 }
 h.print(root,'μL',[3,1.65],[69.1,y-4.75,z-4.2],'#293843','y');
 const piston=cylinder(root,bore,pistonLength,[pistonStart,y,z],m.rubber,'x');
 cylinder(root,.53,26,[29,y,z],m.metal,'x');
 const stem=ring(root,.57,bore*.57,stemLength,[pistonStart-stemLength/2,y,z],m.steel,'x');
 const tab=box(root,TAB.size,TAB.origin,m.metal);
 const arm=box(root,[9,9,3],[TAB.origin[0]-2.5,y-5,32],m.metal);
 const bracket=box(root,[2,1.2,7],[TAB.origin[0]-5,y,35],m.metal);
 box(root,[27,6,3],[34,-135,28],m.steel);
 for(const {size,pos} of TAB_STOPS)box(root,size,pos,m.black);
 const knob=stage.knob(root,[16,-143,38],8,'y');
 register('fluid:piston',knob,['turn']);
 cylinder(root,2,10,[16,-137.7,38],m.steel,'y');
 const [vx,vy,vz]=FLUID.valve;
 box(root,[14,18,31],[vx,vy,18.5],m.black);
 cylinder(root,6.7,14,[vx,vy,vz],m.metal,'x');
 ring(root,VALVE.radius,5.2,3,[vx,vy-5.3,vz],m.metal,'y');
 const valve=stage.knob(root,[vx,vy-9,vz],6,'y');
 const flag=box(valve,[15,3,2],[4,0,4.8],knobMaterial);
 flag.userData.ignoreRay=true;
 register('fluid:valve',valve,['turn']);
 h.print(root,'I',[2,3],[vx+9,vy-6,vz],'#dedad0','y');
 h.print(root,'O',[3,3],[vx,vy-6,vz-9],'#dedad0','y');
 const gain=stage.knob(root,FLUID.exposure,6,'y');
 register('lamp:exposure',gain,['turn']);
 h.print(root,'−  ☀  +',[19,4],[-164,-18.2,29],'#d7dfd9','y');
 cylinder(root,2,5,[-164,-22.9,40],m.steel,'y');

 // Fixed plumbing stays below the translating front carriage frame.
 h.cable(root,[[122,y,z],[132,y,17],[124,-115,12],[85,-109,12],[38,-109,19],[vx+7,vy,vz]],glass,1.6);
 h.cable(root,[[vx-7,vy,vz],[15,-100,20],[-19,-82,13],[-26,-43,15],[-24,0,36]],glass,1.6);
 h.cable(root,[[24,0,36],[26,16,15],[4,25,14],[-32,21,14],[-43,-46,13],[-64,-100,14],[-67,-106,30],
  [FLUID.waste[0],FLUID.waste[1],32],[FLUID.waste[0],FLUID.waste[1],15]],glass,1.6);
 for(const x of [-24,24])cylinder(root,2.3,6,[x,0,36],m.metal,'x');
 ring(root,LENS_RADIUS+.15,LENS_RADIUS+1.45,.8,[0,0,PLATE_Z+.4],m.rubber,'z');

 const [wx,wy,wz]=FLUID.waste,receiverRadius=3.3;
 cylinder(root,7,4,[wx,wy,wz-10],m.black);
 cylinder(root,receiverRadius+.7,1,[wx,wy,wz-7.6],glass);
 ring(root,receiverRadius,receiverRadius+.7,15,[wx,wy,wz],glass,'z');
 ring(root,receiverRadius,receiverRadius+1.3,1.4,[wx,wy,wz+7.5],m.metal,'z');
 const overflow=cylinder(root,receiverRadius-.03,1,[wx,wy,wz-7],tint);
 for(const dz of [-4,0,4])box(root,[2,.1,.16],[wx+1.3,wy-3.9,wz+dz],m.ink);

 return ()=>{
  const f=s.fluid,offset=f.piston;
  piston.position.x=pistonStart+offset;
  stem.position.x=pistonStart-stemLength/2+offset;
  tab.position.x=TAB.origin[0]+offset;
  arm.position.x=tab.position.x-2.5;
  bracket.position.x=tab.position.x-5;
  const liquidStart=piston.position.x+pistonLength/2;
  contents.position.x=(liquidStart+barrelEnd)/2;
  contents.scale.x=barrelEnd-liquidStart;
  const height=f.overflow/(Math.PI*receiverRadius**2);
  overflow.visible=height>0;
  overflow.scale.z=Math.max(.0001,height);
  overflow.position.z=wz-7+height/2;
  h.spin(knob,-offset/pitch*TAU);
  h.spin(valve,-f.valve*Math.PI/2);
  h.spin(gain,-f.exposure/2*TAU);
  flag.material=portOpen(f)?m.steel:knobMaterial;
 };
}
