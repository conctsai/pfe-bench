import {instrument,alignmentIndex} from '../core/instruments.js';
import * as THREE from '../core/lib3d/vendor/three.module.js';
import {imagePoint,cameraFor} from '../core/lib3d/camera.js';
import {quaternion,visual} from '../core/geometry.js';
const quantize=(R,step=.02)=>+(Math.round(R/step)*step).toFixed(2);
const move=(right=0,down=0,lift=0)=>({action:'move',right,down,lift});
const point=(s,p)=>imagePoint(s.camera,p);
export function focus(s,p,zoom){return {action:'look',...Object.fromEntries(Object.entries(point(s,p)).map(([k,v])=>['focus_'+k,v])),zoom:zoom/s.camera.zoom,horizontal:-s.camera.horizontal,vertical:-s.camera.vertical};}
export function readingView(s,level='detail',R=s.R,horizontal=0){
 const spec=instrument(s.params);
 if(spec.kind==='digital')return focus(s,[s.opening+30,6,8.1],18);
 const i=alignmentIndex(R,spec),p=[level==='full'?R+23:R+i*spec.vernier.pitch+(level==='detail'?spec.vernier.pitch/2:0),level==='full'?8:level==='medium'?10.7:10.1,0];
 return {...focus(s,p,{full:22,medium:Math.min(140,4/spec.resolution),detail:20/spec.resolution}[level]),horizontal:horizontal-s.camera.horizontal};
}
export function click(s,id,turns){
 let p;
 if(id==='carriage')p=[visual(s.displayOpening)+20,22,3.2];
 else if(id==='screw')p=[visual(s.displayOpening)+10,-8,6.55-1.5*s.screwValue];
 else if(id==='support')p=[115,112,-36.2];
 else{
  const q=new THREE.Quaternion().fromArray(quaternion(s.pose)),a=new THREE.Vector3(0,0,1).applyQuaternion(q);
  const c=new THREE.Vector3(visual(s.displayPoseX),visual(s.pose.y),visual(s.pose.z));
  const cam=cameraFor(s.camera).position;cam.y=-cam.y;const v=cam.sub(c).normalize(),along=v.dot(a),radial=v.clone().addScaledVector(a,-along).normalize();
  if(Math.abs(along)>.5){radial.set(s.pose.y<0?0:1,s.pose.y<0?-1:0,0);radial.addScaledVector(a,-radial.dot(a)).normalize();}
  // Visible annular cap or front side, never the hollow centre.
  p=c.addScaledVector(radial,Math.abs(along)>.5?(visual(s.params.D)+visual(s.params.d))/4:visual(s.params.D)/2)
    .addScaledVector(a,Math.abs(along)>.5?Math.sign(along)*visual(s.params.H)/2:visual(s.params.H)/4).toArray();
 }
 return {action:turns===undefined?'pick':'turn',...point(s,p),...(turns===undefined?{}:{turns})};
}
function deltaRotation(pose,target){const q=new THREE.Quaternion().fromArray(quaternion(pose)).invert().multiply(new THREE.Quaternion().fromArray(quaternion(target)));const e=new THREE.Euler().setFromQuaternion(q,'XYZ');return {action:'rotate',pitch:e.x*180/Math.PI,yaw:e.y*180/Math.PI,roll:e.z*180/Math.PI};}
// This policy reads snapshots only to emulate visual pose estimation and reading.
// The feedback-free variant deliberately executes only the estimated first move.
export function createPolicy(options={samples:1}){
 let gen;
 function* sequence(s){
  const raw={D:[],d:[],H:[]};let zero;
  function* send(a){s=yield a;}
  function* front(){const c=s.camera;if(c.horizontal!==0||c.vertical!==0||c.zoom!==2.8||c.target.some((v,i)=>v!==[125,25,0][i]))yield* send({action:'front'});}
  function* push(amount){yield* front();yield* send(click(s,'carriage'));yield* send(move(amount));yield* send({action:'release'});}
  function* support(z){yield* front();for(let i=0;i<4&&Math.abs(z-s.supportTop)>.2;i++)yield* send(click(s,'support',(z-s.supportTop)/10));}
  function* translate(target,tolerance=1){for(let i=0;i<(options.openLoop?1:7);i++){const d=['x','y','z'].map(k=>(target[k]??s.pose[k])-(k==='x'?s.displayPoseX:s.pose[k]));if(Math.max(...d.map(Math.abs))<tolerance)break;yield* send(move(...d.map(x=>Math.max(-220,Math.min(220,x)))));}}
  function* orient(target){for(let i=0;i<(options.openLoop?1:8);i++){const a=deltaRotation(s.pose,target);if(Math.max(Math.abs(a.pitch),Math.abs(a.yaw),Math.abs(a.roll))<.00025)break;yield* send(a);}}
  function* read(){for(const level of (s.params.model?.startsWith('digital')?['full']:['full','medium','detail']))yield* send(readingView(s,level,options.oblique?s.R-.3*Math.tan(35*Math.PI/180):s.R,options.oblique?35:0));return quantize(s.R,instrument(s.params).resolution);}
  if(s.screwValue>0){yield* front();yield* send(click(s,'screw',-2));}
  if(s.params.model?.startsWith('digital')&&!s.power){yield* front();yield* send({action:'press',...point(s,[s.opening+43,17,8.4])});}
  yield* push(-250);
  // Zero is always viewed square-on, including the oblique-reading negative.
  for(const level of ['full','medium','detail'])yield* send(readingView(s,level));
  zero=quantize(s.R,instrument(s.params).resolution);
  for(const key of ['D','d','H'])for(let j=0;j<(options.samples??3);j++){
   yield* front();yield* push(key==='d'?-250:250);
   yield* support(-visual(s.params.D)/2-.001);
   yield* send(click(s,'cylinder'));yield* translate({x:300});yield* translate({z:120});
   const target={pitch:key==='H'?0:90,yaw:key==='H'?90:0,roll:j*120};
   if(options.tilt&&key==='D')target.yaw=8;
   yield* orient(target);
   const cx=key==='d'?0:visual(s.params[key])/2+3;
   yield* translate({x:cx,y:key==='d'?-visual(s.params.H)/2-45:key==='D'?visual(s.params.H)/2+24+j*3:visual(s.params.D)/2+24+j*2});
   yield* translate({z:options.offCenter&&key==='d'?3:0},.05);
   if(key==='d')yield* translate({y:-visual(s.params.H)/2-20-j*1.5},.025);
   yield* send({action:'release'});
   yield* push(key==='d'?250:-250);
   if(j===0){const a=focus(s,[s.pose.x,s.pose.y,s.pose.z],key==='d'?6:5);a.horizontal=30-s.camera.horizontal;a.vertical=-55-s.camera.vertical;yield* send(a);}
   let reading=options.unlocked?null:yield* read();
   if(options.oblique)reading=quantize(s.R-.3*Math.tan(35*Math.PI/180),instrument(s.params).resolution);
   if(options.mainOnly)reading=Math.floor(s.R);
   if(key==='H'&&j===(options.samples??3)-1&&!options.unlocked){raw[key].push(reading);break;}
   yield* front();
   if(key!=='d'&&!options.unlocked)yield* push(10);
   yield* send(click(s,'cylinder'));
   if(key==='d')yield* translate({y:-visual(s.params.H)/2-45},.025);
   yield* translate({z:120});
   if(options.unlocked)reading=yield* read();
   raw[key].push(reading);
   yield* translate({x:300,y:69});yield* send({action:'release'});
  }
  const means=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length-(options.omitZero?0:zero)]));
  yield {action:'answer',...means};
 }
 return {next(s){if(s.phase!=='active')return null;if(s.action_index===0||!gen)gen=sequence(s);return gen.next(s).value;}};
}
// One calibrated contact for each dimension of the uniform right cylinder.
// All zero, exterior, interior and height operations remain public actions.
// The experiment's physical model, initial state and answer tolerance are unchanged.
export default createPolicy({samples:1});
