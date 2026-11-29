// Manufacturing geometry of the optional array. No thermometry or answers.
import {OPT,opticalLayout} from './optical-geometry.js';
import {THREE} from '../shared/stage.js';
export const ARRAY_GEOMETRY=Object.freeze({
 rearFootSeparationMm:90,
 selectorPivot:[-62,-83,88],selectorConsole:[-16,-85,55],selectorRadiusMm:17,
 selectorStepRad:40*Math.PI/180,selectorMinRad:-120*Math.PI/180,
 selectorMaxRad:120*Math.PI/180,mappingFace:[27,-85,82.2],
 jacketBoreMm:10,jacketOutsideMm:30,guardOutsideMm:34,
 wireRadiusMm:.025,braidWidthMm:20,braidThicknessMm:1.5,braidPathMm:40,
});
export const channelFromAngle=angle=>Math.round((angle-ARRAY_GEOMETRY.selectorMinRad)/ARRAY_GEOMETRY.selectorStepRad);
export const channelAngle=channel=>ARRAY_GEOMETRY.selectorMinRad+channel*ARRAY_GEOMETRY.selectorStepRad;
export function detentedAngle(angle,turns) {
 return channelAngle(Math.max(0,Math.min(6,Math.round(channelFromAngle(angle)+turns*9))));
}
export function arrayLayout(L,b,D) {
 const p=opticalLayout(L,b,D),x=p.rodX;
 return {...p,
  datumLeftX:x-25,
  sink:[x-65,100,47.5],blower:[x-112,185,90],
  lowerPortZ:OPT.anchorZ+40+24,upperPortZ:OPT.anchorZ+L-40-24,
  braidStart:[x-9,100,50],braidEnd:[x-35,100,47.5],
  terminal:[x,62,77],
 };
}
// A slack, 40 mm arc, not a straight rigid bar. This exact path drives the
// braid mesh and thermal length. Width is along Y; thickness follows XZ normal.
export function braidPath(start,end,segments=80) {
 const points=height=>Array.from({length:segments+1},(_,i)=>{
  const u=i/segments;return start.map((v,k)=>v+(end[k]-v)*u+(k===2?height*Math.sin(Math.PI*u):0));
 });
 const length=ps=>ps.slice(1).reduce((s,p,i)=>s+Math.hypot(...p.map((v,k)=>v-ps[i][k])),0);
 let lo=0,hi=40;
 for(let i=0;i<50;i++){const mid=(lo+hi)/2;if(length(points(mid))>40)hi=mid;else lo=mid;}
 return points((lo+hi)/2);
}
// Shared geometric paths: skin capacities and conductances use exactly the
// same rounded centreline as the rendered hollow supply/return ducts.
export function roundedRoute(points,radius=.35) {
 const v=points.map(p=>new THREE.Vector3(...p)),path=new THREE.CurvePath();let previous=v[0];
 for(let i=1;i<v.length-1;i++) {
  const incoming=v[i-1].clone().sub(v[i]),outgoing=v[i+1].clone().sub(v[i]);
  const cut=Math.min(radius,incoming.length()/3,outgoing.length()/3);
  const a=v[i].clone().add(incoming.normalize().multiplyScalar(cut));
  const c=v[i].clone().add(outgoing.normalize().multiplyScalar(cut));
  path.add(new THREE.LineCurve3(previous,a));path.add(new THREE.QuadraticBezierCurve3(a,v[i],c));previous=c;
 }
 path.add(new THREE.LineCurve3(previous,v.at(-1)));return path;
}
export function arrayDuctRoutes(p) {
 const x=p.rodX;
 return [
  [[x-10,100,p.lowerPortZ],[x-48,100,p.lowerPortZ],[x-64,147,p.lowerPortZ],[x-86,185,88]],
  [[x-10,100,p.upperPortZ],[x-48,100,p.upperPortZ],[x-83,151,p.upperPortZ],
   [x-95,185,p.upperPortZ-25],[x-95,185,136],[x-100,185,115]],
 ];
}
export const arrayViews={
 selector:()=>({horizontal:0,vertical:82,zoom:5,target:[-16,-85,82.2]}),
 mapping:()=>({horizontal:0,vertical:82,zoom:10,target:[27,-85,82.2]}),
 controls:()=>({horizontal:0,vertical:78,zoom:3.3,target:[-124,-85,82.2]}),
 anchor:s=>{const p=arrayLayout(s.sample.referenceLengthMm,s.calibration.baselineMm,s.controls.distanceMm);
  return {horizontal:-8,vertical:28,zoom:7,target:[p.rodX-35,98,61]};},
 circulation:s=>{const p=arrayLayout(s.sample.referenceLengthMm,s.calibration.baselineMm,s.controls.distanceMm);
  return {horizontal:-30,vertical:25,zoom:4.3,target:[p.rodX-83,161,112]};},
 upperDuct:s=>{const p=arrayLayout(s.sample.referenceLengthMm,s.calibration.baselineMm,s.controls.distanceMm);
  return {horizontal:-60,vertical:20,zoom:6,target:[p.rodX-28,110,p.upperPortZ]};},
 endSensor:s=>({horizontal:-12,vertical:35,zoom:22,
  target:[s.sample.end[0],OPT.mirrorY-3,s.sample.end[2]]}),
};
