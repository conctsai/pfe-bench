import {CENTER_NM} from './coherence.js';

export function makeLineSource(stage,h,profile){
 const {root,materials:m,box,cylinder,ring,bolt}=stage;
 const gaussian=profile==='gaussian';
 const body=gaussian?m.blue:m.black;
 box(root,[68,73,8],[218,0,-12],m.black);
 for(const x of [192,244])for(const y of [-29,29])bolt(root,[x,y,-7.5],2.1);
 for(const x of [197,239]){
  cylinder(root,6.5,148,[x,0,66],m.steel);
  cylinder(root,10,5,[x,0,-5.5],m.black);
  cylinder(root,10,5,[x,0,137.5],m.black);
 }
 box(root,[68,65,8],[218,0,144],m.metal);
 h.housing(root,[60,64,52],[218,0,180],body,5);
 box(root,[48,42,2],[218,0,207],m.metal);
 for(const x of [198,238])for(const y of [-17,17])bolt(root,[x,y,208.3],1.4);
 if(gaussian){
  box(root,[34,32,3],[218,0,209.5],m.black);
  for(let i=0;i<7;i++)box(root,[1.8,30,4],[203+i*5,0,213],m.metal);
 }else{
  box(root,[35,19,8],[218,0,212],m.black);
  box(root,[32,16,1],[218,0,216.5],m.metal);
  for(const y of [-15,15])for(let i=0;i<6;i++)box(root,[1.8,7,5],[205.5+i*5,y,211],m.steel);
 }
 for(const y of [-12,12]){
  cylinder(root,4.3,3.5,[185.2,y,174],m.metal,'x');
  cylinder(root,2.9,1,[183.1,y,174],m.rubber,'x');
 }
 cylinder(root,9,8,[249,0,180],m.steel,'x');
 ring(root,8.9,16.2,2,[251,0,180],m.metal,'x');
 ring(root,16.2,19,7,[254,0,180],m.metal,'x');
 box(root,[51,1.2,21],[218,-33.4,180],m.white);
 h.print(root,profile.toUpperCase(),[45,7],[218,-34.05,184],'#17242c','y');
 h.print(root,`${CENTER_NM} nm`,[37,6],[218,-34.05,176],'#17242c','y');
 for(const x of [194,242])bolt(root,[x,-34.08,180],1.25,'y');
}
