// Mechanical coordinates are millimetres, Z up; s increases downhill.
export const G = Object.freeze({
 g:9.80665,
 angleMin:0, angleMax:40, angleQuantum:.05,
 screwPitch:4, // mm / clockwise revolution of the elevating leadscrew
 trackDepth:16, trackWidth:126,
 blockLength:72, blockWidth:48, blockHeight:22,
 flagWidth:40, flagHeight:30, beamHeight:42,
 stopInset:12, rollerRadius:8,
 timeQuantum:.0001, rulerQuantum:1,
 layouts:{
  bench:{length:820, pivot:[990,45,100], jackArm:530,
   gates:[270,570], timer:[870,-175,49], timerSize:[280,190,86],
   base:[600,55,17], baseSize:[1010,310,22]},
  module:{length:720, pivot:[970,75,144], jackArm:530,
   gates:[235,495], timer:[800,-144,95], timerSize:[300,164,18],
   base:[600,-8,46], baseSize:[900,460,80]}
 }
});
export const FRONT = Object.freeze({horizontal:10,vertical:24,zoom:.91,target:[595,30,245]});
export const layout = variant => G.layouts[variant];
export const bounds = variant => ({min:G.stopInset+G.blockLength/2,
 max:layout(variant).length-G.stopInset-G.blockLength/2});
export const radians = degrees => degrees*Math.PI/180;
export function trackPoint(variant,angleDeg,s,y=0,z=0) {
 const L=layout(variant), a=radians(angleDeg), x=s-L.length;
 return [L.pivot[0]+x*Math.cos(a)+z*Math.sin(a),L.pivot[1]+y,
  L.pivot[2]-x*Math.sin(a)+z*Math.cos(a)];
}
// Roller tangent to the underside at a fixed world X. Its axis stays horizontal.
export function jackHeight(variant,angleDeg) {
 const L=layout(variant),a=radians(angleDeg);
 return L.pivot[2]+L.jackArm*Math.tan(a)
  -(G.trackDepth+G.rollerRadius)/Math.cos(a);
}
export function angleForJack(variant,height) {
 let lo=G.angleMin,hi=G.angleMax;
 for(let i=0;i<45;i++) {
  const mid=(lo+hi)/2;
  if(jackHeight(variant,mid)<height)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}
