import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {BATH,RACK,fixtures,STEP_TIMER} from './geometry.js';
import {temperatureReading} from './physics.js';
import {makeTimer} from '../viscosity/timer.js';
export const FRONT={horizontal:12,vertical:48,zoom:1.35,target:[-30,0,115]};
export function makeThermocoupleRenderer(canvas,s,renderSize){
 const step=s.task==='thermocouple-step';
 const stage=createStage(canvas,renderSize?{renderSize}:undefined),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage);
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(-20,15,80);Object.assign(o.shadow.camera,{left:-600,right:600,top:400,bottom:-400});o.shadow.normalBias=.1;}});
 const glass=new THREE.MeshPhysicalMaterial({color:'#c5e0e4',transparent:true,opacity:.2,roughness:.11,metalness:0,side:THREE.DoubleSide,depthWrite:false}),water=new THREE.MeshStandardMaterial({color:'#81b5c3',transparent:true,opacity:.36,roughness:.24,side:THREE.DoubleSide,depthWrite:false}),red=new THREE.MeshStandardMaterial({color:'#98493b',roughness:.6}),blue=new THREE.MeshStandardMaterial({color:'#355f8d',roughness:.6});
 for(const f of fixtures(s.baths,step)){
  if(f.type==='hull'||f.hidden)continue;
  if(f.type==='box')box(root,f.size,f.pos,m[f.material]);else cylinder(root,f.r,f.length,f.pos,m[f.material]);
 }
 const thermometers={};
 for(const b of s.baths){
  const tube=ring(root,BATH.inner,BATH.outer,110,[b.x,b.y,67],glass,'z');tube.castShadow=false;
  ring(root,35.8,40.2,3,[b.x,b.y,122],m.steel,'z');
  const liquidGeo=new THREE.CylinderGeometry(35.8,35.8,93,64,1,true);liquidGeo.rotateX(Math.PI/2);const liquid=mesh(root,liquidGeo,water,[b.x,b.y,58.5]),surface=mesh(root,new THREE.CircleGeometry(35.8,64),water,[b.x,b.y,105]);for(const part of [liquid,surface]){part.castShadow=false;part.userData.ignoreRay=true;}
  ring(root,4,10,4,[b.x,b.y,125],m.metal,'z');
  for(const dy of [-32,32])stage.bolt(root,[b.x,b.y+dy,127.1],2);
  const label=texture(256,144,c=>{c.fillStyle='#e7e6dd';c.fillRect(0,0,256,144);c.fillStyle='#233d49';c.textAlign='center';c.textBaseline='middle';c.font='100px sans-serif';c.fillText(b.id==='ice'?'0':b.id,128,76);});panel(root,[38,20],[b.x,b.y-41.01,44],label,'y');
  if(b.id!=='X'){
   const tex=texture(512,176,c=>{c.fillStyle='#c2d0bd';c.fillRect(0,0,512,176);c.fillStyle='#173025';c.font='88px monospace';c.textAlign='right';c.fillText(temperatureReading(s,b.id).toFixed(1),375,122);c.font='49px sans-serif';c.fillText('°C',492,122);});
   const p=panel(root,[56,20],[b.x,b.y-57.1,93],tex,'y');if(p)p.castShadow=false;thermometers[b.id]=p;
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
 const meterTex=texture(768,400,()=>{}),face=panel(root,[196,75],[45,-177.6,98],meterTex,'y');if(face)face.castShadow=false;
 const pointer=box(root,[60,.7,.6],[45,-178.5,80],red),pivot=cylinder(root,3,1,[45,-178.4,66.125],m.black,'y');pointer.visible=pivot.visible=s.instrument.meter==='analog';
 const power=stage.knob(root,[-35,-183,28],9,'y'),zero=stage.knob(root,[126,-183,28],9,'y');register('power',power,['press']);register('zero',zero,['turn']);
 for(const x of [-59,149])for(const z of [14,136])stage.bolt(root,[x,-178.5,z],2,'y');
 for(const [id,x]of [['cold',10],['hot',80]]){cylinder(root,5,5,[x,-70,27],id==='cold'?blue:red);h.print(root,id==='hot'?'+':'−',[8,8],[x,-76,40],'#d9e1e5');}
 let last='',lastPose='';
 function update(){
  updateTimer?.();
  for(const id of ['cold','hot']){const p=s.probes[id],g=probes[id];g.position.set(p.pose.x,p.pose.y,p.pose.z);g.rotation.set(p.pose.pitch*Math.PI/180,p.pose.yaw*Math.PI/180,p.pose.roll*Math.PI/180);}
  const poseKey=JSON.stringify(Object.values(s.probes).map(p=>p.pose));if(poseKey!==lastPose){lastPose=poseKey;
   for(const [id,x]of [['cold',10],['hot',80]]){const g=probes[id];g.updateWorldMatrix(true,true);const start=new THREE.Vector3(0,0,130).applyMatrix4(g.matrixWorld),path=new THREE.CatmullRomCurve3([start,start.clone().add(new THREE.Vector3(0,35,35)),new THREE.Vector3(start.x,160,240),new THREE.Vector3(x,165,250),new THREE.Vector3(x,-58,45),new THREE.Vector3(x,-70,30)]);cables[id].geometry.dispose();cables[id].geometry=new THREE.TubeGeometry(path,96,1.6,8,false);}
  }
  power.quaternion.copy(power.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.power?Math.PI/2:0));zero.quaternion.copy(zero.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.zeroAdjust/.03*Math.PI*2));
  if(meterTex){const key=[s.indication.toFixed(5),s.power].join();if(key!==last){last=key;const c=meterTex.canvas.getContext('2d');c.fillStyle=s.instrument.meter==='digital'?'#aebfac':'#eae8d9';c.fillRect(0,0,768,400);c.fillStyle='#243632';c.strokeStyle='#243632';c.textAlign='center';c.textBaseline='middle';
   if(s.instrument.meter==='digital'){if(s.power){c.font='135px monospace';c.fillText(Math.abs(s.indication)>5.5?'OL':s.indication.toFixed(3),384,176);c.font='48px sans-serif';c.fillText('mV',384,307);}}
   else{for(let n=0;n<=100;n++){const a=(-150+n*1.2)*Math.PI/180,r=n%20===0?272:n%2===0?284:292;c.lineWidth=n%20===0?2:1;c.beginPath();c.moveTo(384+r*Math.cos(a),370+r*Math.sin(a));c.lineTo(384+300*Math.cos(a),370+300*Math.sin(a));c.stroke();if(n%20===0){c.font='28px sans-serif';c.fillText(n/20,384+332*Math.cos(a),370+332*Math.sin(a));}}c.font='34px sans-serif';c.fillText('mV',384,330);}
   meterTex.texture.needsUpdate=true;
  }}
  const a=(-150+Math.max(-.15,Math.min(5.15,s.indication))/5*120)*Math.PI/180,dx=300*Math.cos(a)*196/768,dz=-300*Math.sin(a)*75/400;pointer.scale.x=Math.hypot(dx,dz)/60;pointer.position.set(45+dx/2,-178.5,66.125+dz/2);pointer.rotation.y=-Math.atan2(dz,dx);
 }
 return {...stage,render(view){update();stage.render(view);},controlPoint(id,view){if(!probes[id])return stage.controlPoint(id,view);const g=probes[id];g.updateWorldMatrix(true,true);const point=new THREE.Vector3(0,-7.1,110).applyMatrix4(g.matrixWorld),p=project(view,point.toArray());for(const [dx,dy]of [[0,0],[-.003,0],[.003,0],[0,-.003],[0,.003]])if(stage.hit(p.x+dx,p.y+dy)?.id===id)return {x:p.x+dx,y:p.y+dy};return stage.controlPoint(id,view);}};
}
