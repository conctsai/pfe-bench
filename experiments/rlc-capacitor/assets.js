import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';

export const CAP_MODULE={view:[-147,-207,23],center:[-147,-205,21]};

export function addCapacitorModule(st,kind){
 const {root,box,cylinder,ring,materials:m}=st,h=hardware(st);
 const [x,y,z]=CAP_MODULE.center;
 const silver=new THREE.MeshStandardMaterial({color:'#bac5cd',metalness:.76,roughness:.29});
 const caseMat=new THREE.MeshStandardMaterial({color:kind==='can'?'#36576f':'#8c5140',metalness:.24,roughness:.51});
 box(root,[64,44,5],[x,y,5.5],m.black);
 for(const dx of [-25,25])for(const dy of [-16,16])cylinder(root,3.4,3,[x+dx,y+dy,1.5],m.rubber);
 if(kind==='can'){
  cylinder(root,11,34,[x,y,z],caseMat,'x');
  ring(root,9.9,11.3,2,[x-14,y,z],silver,'x');
  ring(root,9.9,11.3,2,[x+14,y,z],silver,'x');
  for(const side of [-1,1])cylinder(root,10.1,1.2,[x+side*17.6,y,z],m.rubber,'x');
  for(const dx of [-11,11])box(root,[5,23,5],[x+dx,y,10],m.black);
 }else{
  box(root,[35,25,22],[x,y,z],caseMat);
  box(root,[32,23,1],[x,y,z+11.5],m.black);
  for(const dx of [-13,13])for(const dy of [-8,8])st.bolt(root,[x+dx,y+dy,z+12],1.5);
 }
 for(const side of [-1,1]){
  const t=x+side*25;
  cylinder(root,4,6,[t,y,11],m.rubber);
  cylinder(root,2.2,6,[t,y,16],silver);
  h.cable(root,[[x+side*17.5,y,z],[t,y,z],[t,y,18]],silver,1.05);
 }
 box(root,[30,1.4,7],[x,y-16,12],m.black);
 h.print(root,'CAP X',[25,5],[x,y-16.72,12],'#e9ecec','y');

 // Two panel sockets on the existing tray side carry the component leads.
 const jacks=[[-169,-69,22],[-169,-47,18]];
 for(const [a,b,c]of jacks){
  cylinder(root,4.8,4,[a,b,c],m.rubber,'x');
  cylinder(root,3.1,7,[a-3,b,c],silver,'x');
 }
 h.cable(root,[[-106,-48,31],[-124,-56,22],[-153,-68,22],jacks[0]],m.blue,1.15);
 h.cable(root,[[-49,-48,20],[-79,-38,18],[-153,-45,18],jacks[1]],m.rubber,1.15);
 h.cable(root,[[x-25,y,18],[-183,-194,11],[-193,-148,13],[-184,-78,22],[-175,-69,22]],m.blue,1.2);
 h.cable(root,[[x+25,y,18],[-112,-210,18],[-105,-218,10],[-106,-232,5],[-121,-241,5],[-184,-238,6],[-204,-149,8],[-192,-62,16],[-175,-47,18]],m.rubber,1.2);
}
