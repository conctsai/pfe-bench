import {throughLens,add,mul,sub,dot,unit,rotate,rad} from '../optics/physics.js';
export {add,mul,sub,dot,unit,rotate,rad};
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const wrap=x=>(x%360+360)%360,signed=x=>wrap(x+180)-180;
export const GLASS={radius:185,thickness:4,aperture:11.5,index:1.5168};
const calibration=throughLens([-400,.01,0],[1,0,0],{x:0,y:0,z:0,angles:[0,0,0]},GLASS);
export const FOCAL_DISTANCE=calibration.origin[0]-calibration.origin[1]/calibration.direction[1]*calibration.direction[0];
export const Z=150,FIELD_MM=8,CIRCLE_R=100,SCALE_Z=74.2,SCREW_R=28,SCREW_BASE=84;
export function telescope(s){const angles=[0,-s.telePitch,s.theta],axis=rotate([1,0,0],angles),side=rotate([0,1,0],angles),up=rotate([0,0,1],angles),pivot=[210*Math.cos(rad(s.theta)),210*Math.sin(rad(s.theta)),Z],objective=add(pivot,mul(axis,-75)),reticle=add(objective,mul(axis,FOCAL_DISTANCE+s.teleFocus));return {angles,axis,side,up,pivot,objective,reticle,eye:add(reticle,mul(axis,20.1)),lens:{x:objective[0],y:objective[1],z:objective[2],angles}};}
export function collimator(s){const angles=[0,-s.collPitch,s.collYaw],axis=rotate([1,0,0],angles),side=rotate([0,1,0],angles),up=rotate([0,0,1],angles),pivot=[-220,0,Z],objective=add(pivot,mul(axis,85)),slit=add(objective,mul(axis,-FOCAL_DISTANCE-s.collFocus));return {angles,axis,side,up,pivot,objective,slit,lens:{x:objective[0],y:objective[1],z:objective[2],angles}};}
export function table(s){
 const centers=s.levels.map((q,i)=>[SCREW_R*Math.cos(i*2*Math.PI/3),SCREW_R*Math.sin(i*2*Math.PI/3),SCREW_BASE+q]);let up=unit(cross(sub(centers[1],centers[0]),sub(centers[2],centers[0])));if(up[2]<0)up=mul(up,-1);
 const side=unit(cross(up,[1,0,0])),normal=unit(cross(side,up)),height=(dot(up,centers[0])+3)/up[2],bottom=[0,0,height];
 const rz=v=>rotate(v,[0,0,s.tableYaw]),top=add(bottom,mul(up,4)),center=rz(add(top,mul(up,42)));
 return {normal:rz(normal),side:rz(side),up:rz(up),center,top:rz(top),bottom:rz(bottom),centers:centers.map(rz),basis:[rz(normal),rz(side),rz(up)]};
}
export function mainAngle(s,which='A'){
 const a=rad(s.theta+(which==='A'?90:270)),u=[Math.cos(a),Math.sin(a)],e=s.eccentricity,along=e[0]*u[0]+e[1]*u[1],r=along+Math.sqrt(CIRCLE_R*CIRCLE_R-e[0]*e[0]-e[1]*e[1]+along*along),p=[r*u[0]-e[0],r*u[1]-e[1]];
 return wrap(Math.atan2(p[1],p[0])*180/Math.PI+s.circleZero);
}
export function nativeAngle(s,which='A'){
 if(s.instrument.readout==='digital')return wrap(Math.round((s.theta+s.circleZero-s.digitalZero)*1000)/1000);
 // Read the coincident engraved lines, including the local pitch change caused
 // by circle eccentricity. Rounding only the zero-line coordinate would ignore it.
 const pointer=mainAngle(s,which),base=Math.floor(pointer*2)/2;let best=Infinity,index=0;
 for(let j=0;j<=30;j++){const a=mainAngle({...s,theta:s.theta+j*29/60},which),error=Math.abs(a-Math.round(a*2)/2);if(error<best){best=error;index=j;}}
 const candidate=base+index/60,value=candidate+Math.round((pointer-candidate)*2)/2;return wrap(Math.round(value*60)/60);
}
export function vernierPoint(s,which='A'){const a=rad(s.theta+(which==='A'?90:270)+7);return [98.5*Math.cos(a),98.5*Math.sin(a),SCALE_Z];}
export function gratingLabel(s){const t=table(s);return add(t.top,add(mul(t.normal,0),add(mul(t.side,-24.1),mul(t.up,11))));}
export const SOURCE_LABEL=[-380,-27.1,65];
