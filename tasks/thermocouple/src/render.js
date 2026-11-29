import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {BATH,RACK,fixtures,STEP_TIMER} from './geometry.js';
import {temperatureReading,meterReading,nativeMeterReading} from './physics.js';
import {makeTimer} from '../viscosity/timer.js';
import {GALV} from './galvanometer.js';
import {makeGalvanometer} from './galvanometer-render.js';
import {nativePanel,readableFace} from './native-view.js';
export const FRONT={horizontal:12,vertical:48,zoom:1.35,target:[-30,0,115]};
export function makeThermocoupleRenderer(canvas,s,renderSize){
 const step=s.task==='thermocouple-step';
 const stage=createStage(canvas,renderSize?{renderSize}:undefined),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage);
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(-20,15,80);Object.assign(o.shadow.camera,{left:-600,right:600,top:400,bottom:-400});o.shadow.normalBias=.1;}});
 const glass=new THREE.MeshPhysicalMaterial({color:'#c5e0e4',transparent:true,opacity:.2,roughness:.11,metalness:0,side:THREE.DoubleSide,depthWrite:false}),water=new THREE.MeshStandardMaterial({color:'#81b5c3',transparent:true,opacity:.36,roughness:.24,side:THREE.DoubleSide,depthWrite:false}),red=new THREE.MeshStandardMaterial({color:'#98493b',roughness:.6}),blue=new THREE.MeshStandardMaterial({color:'#355f8d',roughness:.6});
 for(const f of fixtures(s.baths,step,s.optical)){
  if(f.type==='hull'||f.hidden)continue;
  if(f.type==='box')box(root,f.size,f.pos,m[f.material]);else cylinder(root,f.r,f.length,f.pos,m[f.material],f.axis??'z');
 }
 const thermometers={},thermometerValues={};
 for(const b of s.baths){
  const tube=ring(root,BATH.inner,BATH.outer,110,[b.x,b.y,67],glass,'z');tube.castShadow=false;
  ring(root,35.8,40.2,3,[b.x,b.y,122],m.steel,'z');
  const liquidGeo=new THREE.CylinderGeometry(35.8,35.8,93,64,1,true);liquidGeo.rotateX(Math.PI/2);const liquid=mesh(root,liquidGeo,water,[b.x,b.y,58.5]),surface=mesh(root,new THREE.CircleGeometry(35.8,64),water,[b.x,b.y,105]);for(const part of [liquid,surface]){part.castShadow=false;part.userData.ignoreRay=true;}
  ring(root,4,10,4,[b.x,b.y,125],m.metal,'z');
  for(const dy of [-32,32])stage.bolt(root,[b.x,b.y+dy,127.1],2);
  const label=texture(256,144,c=>{c.fillStyle='#e7e6dd';c.fillRect(0,0,256,144);c.fillStyle='#233d49';c.textAlign='center';c.textBaseline='middle';c.font='100px sans-serif';c.fillText(b.id==='ice'?'0':b.id,128,76);});
  const nameplate=panel(root,[38,20],[b.x,b.y-(step?41.01:41.2),44],label,'y');
  if(nameplate&&!step)nameplate.castShadow=false;
  if(b.id!=='X'){
   const tex=texture(512,176,c=>{c.fillStyle='#c2d0bd';c.fillRect(0,0,512,176);c.fillStyle='#173025';c.font='88px monospace';c.textAlign='right';c.fillText(temperatureReading(s,b.id).toFixed(step?1:2),375,122);c.font='49px sans-serif';c.fillText('°C',step?492:476,122);});
   const p=nativePanel(stage,[56,20],[b.x,b.y-57.1,93],tex);thermometers[b.id]=p;thermometerValues[b.id]=temperatureReading(s,b.id);
   for(const dx of [-27,27])stage.bolt(root,[b.x+dx,b.y-57.7,93],1.5,'y');
  }
 }
 const updateTimer=step?makeTimer(stage,s,STEP_TIMER):null;
 for(const [id,[x,y]]of Object.entries(RACK))ring(root,3,7,4,[x,y,70],m.metal,'z');
 const bead=new THREE.MeshStandardMaterial({color:'#b0a590',roughness:.34,metalness:.76});
 const probes={},cables={},cableMaterial=new THREE.MeshStandardMaterial({color:'#303c46',roughness:.85});
 for(const id of ['cold','hot']){
  const p=s.probes[id],g=new THREE.Group();root.add(g);mesh(g,new THREE.SphereGeometry(p.radius,40,24),step&&s.instrument.probe==='bead'?bead:m.steel);
  cylinder(g,1.5,97,[0,0,49.5],m.steel);box(g,[14,14,24],[0,0,110],id==='hot'?red:blue);cylinder(g,3,8,[0,0,126],m.rubber);
  for(const z of [101,105,109,113,117])box(g,[14.001,14.001,.65],[0,0,z],m.rubber);
  h.print(g,id==='hot'?'+':'−',[6,7],[0,-7.1,110],'#e6edf0','y');register(id,g,['pick']);probes[id]=g;
  const path=new THREE.CatmullRomCurve3(Array.from({length:6},(_,i)=>new THREE.Vector3(i,0,0))),geo=new THREE.TubeGeometry(path,64,1.6,8,false),c=mesh(root,geo,cableMaterial);c.userData.ignoreRay=true;c.castShadow=false;cables[id]=c;
 }
 const opticalRig=s.optical?makeGalvanometer(stage,s):null;
 const meterTex=s.optical?null:texture(768,400,()=>{}),face=s.optical?null:nativePanel(stage,[196,75],[45,-177.6,98],meterTex);
 const pointer=box(root,[60,.7,.6],[45,-178.5,80],red),pivot=cylinder(root,3,1,[45,-178.4,66.125],m.black,'y');pointer.visible=pivot.visible=!s.optical&&s.instrument.meter==='analog';
 let power,zero;
 if(!s.optical){
 power=stage.knob(root,[-35,-183,28],9,'y');zero=stage.knob(root,[126,-183,28],9,'y');register('power',power,['press']);register('zero',zero,['turn']);
 if(step){h.print(root,'⏻',[14,12],[-35,-177.7,48],'#c9d7de','y');h.print(root,'0',[12,10],[126,-177.7,48],'#c9d7de','y');}
 else{
  h.print(root,'⏻',[27,9],[-35,-177.8,48],'#d5e2e9','y');
  h.print(root,'0',[25,9],[126,-177.8,48],'#d5e2e9','y');
  h.print(root,'mV',[119,9],[45,-177.8,39],'#d5e2e9','y');
  h.print(root,s.instrument.meter==='digital'?'±5.5 mV  |  0.001 mV':'0–5 mV  |  0.05 mV div',[121,8],[45,-177.8,23],'#d5e2e9','y');
 }
 for(const x of [-59,149])for(const z of [14,136])stage.bolt(root,[x,-178.5,z],2,'y');
 }
 const ports=s.optical?GALV.ports:{cold:[10,-70,27],hot:[80,-70,27]};
 for(const [id,p]of Object.entries(ports)){
  cylinder(root,5,5,p,id==='cold'?blue:red);
  if(s.optical)h.print(root,id==='hot'?'+':'-',[8,8],[p[0],p[1]-3.85,p[2]+18],'#d9e1e5','y');
  else h.print(root,id==='hot'?'+':'−',[8,8],[p[0],p[1]-6,p[2]+13],'#d9e1e5');
 }
 let last='',lastPose='',lastViewKey='',paintedMeter=NaN;
 function update(){
  updateTimer?.();
  for(const id of ['cold','hot']){const p=s.probes[id],g=probes[id];g.position.set(p.pose.x,p.pose.y,p.pose.z);g.rotation.set(p.pose.pitch*Math.PI/180,p.pose.yaw*Math.PI/180,p.pose.roll*Math.PI/180);}
  const poseKey=JSON.stringify(Object.values(s.probes).map(p=>p.pose));if(poseKey!==lastPose){lastPose=poseKey;
   for(const [id,p]of Object.entries(ports)){const g=probes[id];g.updateWorldMatrix(true,true);const start=new THREE.Vector3(0,0,130).applyMatrix4(g.matrixWorld),path=new THREE.CatmullRomCurve3([start,start.clone().add(new THREE.Vector3(0,35,35)),new THREE.Vector3(start.x,160,240),new THREE.Vector3(p[0],165,250),new THREE.Vector3(p[0],p[1]+12,45),new THREE.Vector3(p[0],p[1],p[2]+3)]);cables[id].geometry.dispose();cables[id].geometry=new THREE.TubeGeometry(path,96,1.6,8,false);}
  }
  opticalRig?.update();paintedMeter=!s.optical?nativeMeterReading(s):NaN;
  if(!s.optical){power.quaternion.copy(power.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.power?Math.PI/2:0));zero.quaternion.copy(zero.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.zeroAdjust/.03*Math.PI*2));}
  if(meterTex){const key=[s.indication.toFixed(5),s.power].join();if(key!==last){last=key;const c=meterTex.canvas.getContext('2d');c.fillStyle=s.instrument.meter==='digital'?'#aebfac':'#eae8d9';c.fillRect(0,0,768,400);c.fillStyle='#243632';c.strokeStyle='#243632';c.textAlign='center';c.textBaseline='middle';
   if(s.instrument.meter==='digital'){if(s.power){c.font='135px monospace';c.fillText(Math.abs(s.indication)>5.5?'OL':(step?s.indication:meterReading(s)).toFixed(3),384,176);c.font='48px sans-serif';c.fillText('mV',384,307);}}
   else{for(let n=0;n<=100;n++){const a=(-150+n*1.2)*Math.PI/180,r=n%20===0?272:n%2===0?284:292;c.lineWidth=n%20===0?2:1;c.beginPath();c.moveTo(384+r*Math.cos(a),370+r*Math.sin(a));c.lineTo(384+300*Math.cos(a),370+300*Math.sin(a));c.stroke();if(n%20===0){c.font='28px sans-serif';c.fillText(n/20,384+332*Math.cos(a),370+332*Math.sin(a));}}c.font='34px sans-serif';c.fillText('mV',384,330);}
   meterTex.texture.needsUpdate=true;
  }}
  const a=(-150+Math.max(-.15,Math.min(5.15,s.indication))/5*120)*Math.PI/180,dx=300*Math.cos(a)*196/768,dz=-300*Math.sin(a)*75/400;pointer.scale.x=Math.hypot(dx,dz)/60;pointer.position.set(45+dx/2,-178.5,66.125+dz/2);pointer.rotation.y=-Math.atan2(dz,dx);
 }
 function nativeReadings(view){
  if(JSON.stringify(view)!==lastViewKey)return {};
  const out=opticalRig?opticalRig.readings(view):{};out.standards={};
  for(const b of s.baths)if(b.id!=='X'&&readableFace(stage,view,thermometers[b.id],[b.x,b.y-57.1,93],56,20,90,22))out.standards[b.id]=thermometerValues[b.id];
  if(!s.optical&&Number.isFinite(paintedMeter)&&readableFace(stage,view,face,[45,-177.6,98],196,75,250,90))out.mV=paintedMeter;
  return out;
 }
 return {...stage,nativeReadings,render(view){update();stage.render(view);lastViewKey=JSON.stringify(view);},controlPoint(id,view){if(!probes[id])return stage.controlPoint(id,view);const g=probes[id];g.updateWorldMatrix(true,true);const point=new THREE.Vector3(0,-7.1,110).applyMatrix4(g.matrixWorld),p=project(view,point.toArray());for(const [dx,dy]of [[0,0],[-.003,0],[.003,0],[0,-.003],[0,.003]])if(stage.hit(p.x+dx,p.y+dy)?.id===id)return {x:p.x+dx,y:p.y+dy};return stage.controlPoint(id,view);}};
}
