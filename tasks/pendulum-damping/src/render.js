import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {PIVOT,FIXTURES,DAMPING_FIXTURES,TIMER_X,DAMPING_TIMER_X,DAMPING_TIMER_Y} from './geometry.js';
import {REEL_PARTS} from './winch.js';
import {paintAngleScale,scaleReading} from './damping-scale.js';
import {makeWinchRenderer} from './winch-render.js';
import {makeTraceRenderer} from './trace-render.js';
import {TRACE_PARTS} from './optical-trace.js';
export const FRONT={horizontal:0,vertical:4,zoom:.67,target:[0,0,520]};
export function makePendulumRenderer(canvas,s,renderSize,trace=null){
 const stage=createStage(canvas,renderSize?{renderSize}:undefined),{root,materials:m,box,cylinder,ring,mesh,texture,register}=stage,h=hardware(stage);
 const panel=(...args)=>{const o=stage.panel(...args);if(o){o.material.polygonOffset=true;o.material.polygonOffsetFactor=-1;o.material.polygonOffsetUnits=-2;}return o;};
 const damping=s.task==='pendulum-damping';
 for(const f of (s.winch?FIXTURES.filter(f=>!['arm','pivotShaft','pivotCollar'].includes(f.id)).concat(REEL_PARTS):damping?DAMPING_FIXTURES.concat(TRACE_PARTS):FIXTURES))if(!f.collisionOnly&&f.id!=='timer'&&f.id!=='trace'){
  if(f.type==='annulus'){const o=ring(root,f.innerRadius,f.radius,2*f.halfLength,f.position,m[f.material],f.axis);if(f.axis==='y')o.rotation.x=Math.PI/2;}
  else if(f.type==='cylinder')cylinder(root,f.radius,2*f.halfLength,f.position,m[f.material],f.axis??'y');
  else box(root,f.size,f.position,m[f.material]);
 }
 if(damping)paintAngleScale(stage,s);
 for(const x of [-480,480])for(const z of [55,1020])stage.bolt(root,[x,86,z],5,'y');
 // Native engraved index marks the ideal suspension point inside the collar.
 const pivotIndex=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({length:128},(_,i)=>new THREE.Vector3(6.005*Math.cos(i*Math.PI/64),6.005*Math.sin(i*Math.PI/64),1000))),new THREE.LineBasicMaterial({color:'#121b23'}));pivotIndex.userData.ignoreRay=true;root.add(pivotIndex);
 const ruler=texture(160,4096,c=>{
  c.fillStyle='#e5d9b6';c.fillRect(0,0,160,4096);c.strokeStyle='#212e38';c.fillStyle='#212e38';c.lineWidth=2;c.font='28px sans-serif';c.textBaseline='middle';
  for(let mm=0;mm<=1040;mm++){const y=4096-mm/1040*4096;c.beginPath();c.moveTo(160-(mm%10===0?45:mm%5===0?30:18),y);c.lineTo(160,y);c.stroke();if(mm%10===0)c.fillText(mm,10,Math.max(18,Math.min(4077,y)));}
 });panel(root,[40,1040],[-85,152.95,520],ruler,'y');h.print(root,'mm',[15,12],[-85,152.95,1060],'#27343d','y');
 // Fine equatorial construction seam helps a human identify the sphere centre.
 const bob=new THREE.Group();root.add(bob);const mat=new THREE.MeshStandardMaterial({color:s.instrument.bob==='brass'?'#c8a64b':'#a7bbc6',metalness:.75,roughness:.25});
 mesh(bob,new THREE.SphereGeometry(s.radius,64,40),mat);const seam=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({length:128},(_,i)=>new THREE.Vector3((s.radius+.01)*Math.cos(i*Math.PI/64),(s.radius+.01)*Math.sin(i*Math.PI/64),0))),new THREE.LineBasicMaterial({color:damping&&s.instrument.bob==='steel'?'#394650':'#655b3e'}));seam.userData.ignoreRay=true;bob.add(seam);register('bob',bob,['pick']);
 const ropeGeo=new THREE.BufferGeometry().setFromPoints(Array.from({length:65},()=>new THREE.Vector3())),ropeMaterial=new THREE.LineBasicMaterial({color:'#544331'}),rope=new THREE.Line(ropeGeo,ropeMaterial);rope.userData.ignoreRay=true;root.add(rope);
 const timer=new THREE.Group();timer.position.set(damping?DAMPING_TIMER_X:TIMER_X,damping?DAMPING_TIMER_Y:-61,400);timer.rotation.x=Math.PI/2;root.add(timer);
 h.housing(timer,[172,174,50],[0,0,-26],m.black,9);
 ring(timer,69,75,3,[0,12,1],m.steel,'z');
 const dial=texture(512,512,c=>{
  c.clearRect(0,0,512,512);c.fillStyle='#f0ecdf';c.beginPath();c.arc(256,256,256,0,Math.PI*2);c.fill();c.translate(256,256);c.fillStyle='#25323a';c.strokeStyle='#25323a';c.lineWidth=1.5;c.textAlign='center';c.textBaseline='middle';c.font='24px sans-serif';
  for(let n=0;n<300;n++){const a=n*Math.PI/150-Math.PI/2,r=n%5===0?230:237;c.beginPath();c.moveTo(r*Math.cos(a),r*Math.sin(a));c.lineTo(245*Math.cos(a),245*Math.sin(a));c.stroke();if(n%25===0)c.fillText(n/5,198*Math.cos(a),198*Math.sin(a));}
  c.translate(0,-92);c.font='18px sans-serif';for(let n=0;n<30;n++){const a=n*Math.PI/15-Math.PI/2;c.beginPath();c.moveTo(43*Math.cos(a),43*Math.sin(a));c.lineTo(49*Math.cos(a),49*Math.sin(a));c.stroke();if(n%5===0)c.fillText(n,65*Math.cos(a),65*Math.sin(a));}
 });const face=panel(timer,[132,132],[0,12,3],dial);if(face){face.visible=s.instrument.timer==='analog';face.material.transparent=true;face.material.alphaTest=.1;face.castShadow=false;}
 const needlePivot=new THREE.Group();needlePivot.position.set(0,12,4);timer.add(needlePivot);box(needlePivot,[.65,60,.8],[0,30,0],m.ink);cylinder(needlePivot,3,1,[0,0,0],m.black);needlePivot.visible=s.instrument.timer==='analog';
 const minutePivot=new THREE.Group();minutePivot.position.set(0,35.72,3.6);timer.add(minutePivot);box(minutePivot,[.6,12,.5],[0,6,0],m.ink);minutePivot.visible=s.instrument.timer==='analog';
 const digit=texture(768,360,()=>{}),display=panel(timer,[120,55],[0,12,4],digit);if(display)display.visible=s.instrument.timer==='digital';
 const buttons={};for(const [id,x,label] of [['timer:start',-40,'▶ / ■'],['timer:reset',40,'0']]){const g=new THREE.Group();g.position.set(x,-65,3);timer.add(g);cylinder(g,10,6,[0,0,0],m.metal);buttons[id]=g;register(id,g,['press']);h.print(timer,label,[28,8],[x,-47,3.5],'#c3cbd0');}
 const winchUpdate=s.winch?makeWinchRenderer(stage,s):()=>{};
 const traceRenderer=trace?makeTraceRenderer(stage,trace,h):null;
 let lastClock=-1;
 function update(){winchUpdate();traceRenderer?.update();
  bob.position.set(...s.position);bob.quaternion.set(...s.orientation);needlePivot.rotation.z=-2*Math.PI*s.clock/60;minutePivot.rotation.z=-2*Math.PI*s.clock/1800;
  if(digit&&s.instrument.timer==='digital'&&lastClock!==s.clock){lastClock=s.clock;const c=digit.canvas.getContext('2d');c.fillStyle='#1a2c25';c.fillRect(0,0,768,360);c.fillStyle='#c5dfbc';c.textAlign='center';c.textBaseline='middle';c.font='94px monospace';const centis=Math.floor((s.clock+1e-7)*100);c.fillText(String(Math.floor(centis/6000)).padStart(2,'0')+':'+String(Math.floor(centis/100)%60).padStart(2,'0')+'.'+String(centis%100).padStart(2,'0'),384,170);digit.texture.needsUpdate=true;}
  const start=new THREE.Vector3(...PIVOT),center=new THREE.Vector3(...s.position),d=center.clone().sub(start),distance=d.length(),dir=d.clone().normalize(),end=center.clone().addScaledVector(dir,-s.radius),length=Math.max(0,s.length-s.radius),straight=start.distanceTo(end);
  let normal=new THREE.Vector3(0,0,-1).addScaledVector(dir,dir.z);if(normal.length()<.01)normal.set(0,-1,0);normal.normalize();
  function points(sag){return Array.from({length:65},(_,i)=>start.clone().lerp(end,i/64).addScaledVector(normal,4*sag*(i/64)*(1-i/64)));}
  let lo=0,hi=length/2;for(let j=0;j<16&&length-straight>.01;j++){const mid=(lo+hi)/2,p=points(mid),arc=p.slice(1).reduce((sum,v,i)=>sum+v.distanceTo(p[i]),0);if(arc>length)hi=mid;else lo=mid;}
  const p=points(length-straight>.01?(lo+hi)/2:0);const a=ropeGeo.attributes.position;for(let i=0;i<p.length;i++)a.setXYZ(i,...p[i].toArray());a.needsUpdate=true;ropeGeo.computeBoundingSphere();
 }
 return {...stage,readScale:()=>scaleReading(s),readTrace:()=>trace?.read(),render(view){update();stage.render(view);}};
}
