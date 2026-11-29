import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {fixtures,markerParts,TUBE,BALL_X,markerRing,probeX} from './geometry.js';
import {makeTimer} from './timer.js';
import {sphereCertificate,GRAVITY} from './physics.js';
import {makeMicrometerStation} from './micrometer-render.js';
import {makePilotObservation} from './micrometer-observation.js';
export const FRONT={horizontal:9,vertical:12,zoom:1.05,target:[10,0,285]};
export function makeViscosityRenderer(canvas,s,renderSize){
 const tube=s.tube??TUBE,dual=s.task==='viscosity-density',pilot=s.instrument.diameterMeasurement==='micrometer',marker=markerRing(tube);
 const stage=createStage(canvas,renderSize?{renderSize}:undefined),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage);
 const printed={certificate:Object.values(s.balls).map(b=>({id:b.id,density:String(b.density)})),plate:{tubeDiameter:(2*tube.inner).toFixed(2),fluidDensity:String(s.fluidDensity),gravity:String(GRAVITY)},temperature:s.temperature.toFixed(1)};
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(0,0,280);Object.assign(o.shadow.camera,{left:-500,right:500,top:650,bottom:-250});o.shadow.normalBias=.1;}});
 for(const f of fixtures(tube)){if(f.type==='hull'||f.tag==='timer'||f.tag==='marker-lead'||f.collisionOnly)continue;if(f.type==='box')box(root,f.size,f.pos,m[f.material]);else cylinder(root,f.r,f.length,f.pos,m[f.material],f.axis??'z');}
 cylinder(root,1.65,510,[-70,0,285],m.steel,'z');
 const helix=new THREE.CatmullRomCurve3(Array.from({length:2041},(_,i)=>{const z=i/4,a=z/5*Math.PI*2;return new THREE.Vector3(-70+1.97*Math.cos(a),1.97*Math.sin(a),30+z);}));
 mesh(root,new THREE.TubeGeometry(helix,2040,.2,5,false),m.steel);
 const glass=new THREE.MeshPhysicalMaterial({color:'#d5e3e5',transparent:true,opacity:.13,roughness:.12,metalness:0,side:THREE.DoubleSide,depthWrite:false}),fluid=new THREE.MeshStandardMaterial({color:'#d5b978',transparent:true,opacity:.17,roughness:.3,side:THREE.DoubleSide,depthWrite:false}),red=new THREE.MeshStandardMaterial({color:'#984b43',metalness:.2}),blue=new THREE.MeshStandardMaterial({color:'#365b7b',metalness:.3});
 const wall=ring(root,tube.inner,tube.outer,tube.top-tube.bottom,[0,0,(tube.top+tube.bottom)/2],glass,'z');wall.castShadow=wall.receiveShadow=false;ring(root,tube.inner-.2,tube.outer+1.5,4,[0,0,tube.top],m.steel,'z');
 const waterGeo=new THREE.CylinderGeometry(tube.inner-.1,tube.inner-.1,tube.water-tube.bottom,64,1,true);waterGeo.rotateX(Math.PI/2);const liquid=mesh(root,waterGeo,fluid,[0,0,(tube.water+tube.bottom)/2]),surface=mesh(root,new THREE.CircleGeometry(tube.inner-.1,64),fluid,[0,0,tube.water]);for(const o of [liquid,surface]){o.castShadow=o.receiveShadow=false;o.userData.ignoreRay=true;}
 const ruler=texture(256,4096,c=>{c.fillStyle='#e9dfc6';c.fillRect(0,0,256,4096);c.fillStyle='#22303a';c.strokeStyle='#22303a';c.lineWidth=2;c.font='58px sans-serif';c.textBaseline='middle';for(let mm=0;mm<=530;mm++){const y=4096-mm/530*4096;c.beginPath();c.moveTo(256-(mm%10===0?75:mm%5===0?48:25),y);c.lineTo(256,y);c.stroke();if(mm%10===0)c.fillText(mm,12,Math.max(24,Math.min(4071,y)));}});const rulerFace=panel(root,[26,530],[-105,-.5,295],ruler,'y');h.print(root,'mm',[22,12],[-105,-.1,575],'#253642','y');
 const markers={},knobs={};
 for(const id of ['upper','lower']){const g=new THREE.Group();root.add(g);ring(g,marker.inner,marker.outer,1.1,[0,0,0],id==='upper'?red:blue,'z');for(const p of markerParts(tube))if(p.type==='box')box(g,p.size,p.pos,p.tag==='index'?m.ink:m.metal);for(const y of [-10,10])ring(g,3.1,5,10,[-70,y,0],m.metal,'z');cylinder(g,1.6,7,[-77,0,0],m.steel,'x');register('marker:'+id,g,['pick']);const knob=stage.knob(g,[-81,0,0],6,'x');register('adjust:'+id,knob,['turn']);h.print(g,id==='upper'?'N1':'N2',[18,10],[-53,-2,9],id==='upper'?'#883d35':'#254866','y');markers[id]=g;knobs[id]=knob;}
 const balls={};
 for(const b of Object.values(s.balls)){const g=new THREE.Group();root.add(g);const mat=new THREE.MeshStandardMaterial({color:b.material==='brass'?'#b49843':b.material==='glass'?(dual?'#9ec2c4':'#d5dde3'):'#677d8b',metalness:b.material==='glass'?.1:.85,roughness:.23});mesh(g,new THREE.SphereGeometry(b.radius,48,32),mat);const seam=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({length:80},(_,i)=>new THREE.Vector3(b.radius*Math.cos(i*Math.PI/40),b.radius*Math.sin(i*Math.PI/40),0))),new THREE.LineBasicMaterial({color:'#354c58'}));seam.userData.ignoreRay=true;g.add(seam);register(b.id,g,['pick']);balls[b.id]=g;}
 for(let i=0;i<3;i++)h.print(root,String(i+1),[12,9],[BALL_X[i],-87.01,13],'#e8edef','y');
 const certificate=texture(1024,768,c=>{
  c.fillStyle='#e7e6dd';c.fillRect(0,0,1024,768);
  c.fillStyle='#263a46';c.textAlign='center';c.font='53px sans-serif';
  c.fillText(pilot?'SPHERE CERTIFICATE':'CALIBRATED SPHERES',512,85);
  if(pilot){
   c.font='48px sans-serif';c.fillText('ID          ρₛ / kg/m³',512,205);
   c.strokeStyle='#68828a';c.lineWidth=5;c.beginPath();c.moveTo(55,245);c.lineTo(969,245);c.stroke();
   c.font='70px monospace';for(let i=0;i<3;i++)c.fillText((i+1)+'        '+printed.certificate[i].density,512,365+i*150);
  }else if(dual){
   const xs=[120,440,795];
   c.font='44px sans-serif';
   for(const [i,label] of ['ID','d / mm','ρ / kg/m³'].entries())c.fillText(label,xs[i],200);
   c.strokeStyle='#68828a';c.lineWidth=5;c.beginPath();c.moveTo(38,239);c.lineTo(986,239);c.stroke();
   c.font='62px monospace';
   for(const [i,b] of Object.values(s.balls).entries()){
    const row=sphereCertificate(b),y=360+i*145;
    [i+1,row.diameter.toFixed(2),row.density].forEach((value,j)=>c.fillText(value,xs[j],y));
   }
  }else{
   c.font='67px monospace';
   for(let i=0;i<3;i++)c.fillText((i+1)+'    d = '+sphereCertificate(s.balls['ball:'+(i+1)]).diameter.toFixed(2)+' mm',512,220+i*125);
   c.font='52px sans-serif';c.fillText('ρₛ = '+s.balls['ball:1'].density+' kg/m³',512,665);
  }
 });const certificateFace=panel(root,[154,110],[-185,-29.5,136],certificate,'y');
 const label=texture(1100,560,c=>{
  c.fillStyle='#e7e6dd';c.fillRect(0,0,1100,560);
  c.fillStyle='#263a46';c.textAlign='center';c.font='54px sans-serif';
  c.fillText('VERTICAL VISCOMETER',550,85);
  c.font='64px monospace';c.fillText('D = '+printed.plate.tubeDiameter+' mm',550,dual?258:215);
  if(!dual)c.fillText('ρₗ = '+printed.plate.fluidDensity+' kg/m³',550,350);
  c.font='54px sans-serif';c.fillText('g = '+printed.plate.gravity+' m/s²',550,dual?423:485);
 });const plateFace=panel(root,[170,85],[185,-100.5,150],label,'y');
 const temp=texture(512,176,c=>{c.fillStyle='#c2d0bd';c.fillRect(0,0,512,176);c.fillStyle='#173025';c.font='88px monospace';c.textAlign='right';c.fillText(printed.temperature,375,122);c.font='49px sans-serif';c.fillText('°C',492,122);});const temperatureFace=panel(root,[59,23],[63,-31.5,505],temp,'y');
 const probe=probeX(tube);
 const lead=dual?[[probe,0,tube.probeTop],[probe+2,-2,579],[tube.outer+8,-8,578],[56,-19,542],[63,-22,521]]:
  [[probe,0,tube.water],[probe+4,-10,540],[48,-22,530],[63,-22,521]];
 h.cable(root,lead,m.rubber,.7).userData.ignoreRay=true;
 for(const x of [-255,-115])for(const z of [88,184])stage.bolt(root,[x,-29.8,z],1.6,'y');
 const timerUpdate=makeTimer(stage,s),micrometer=pilot?makeMicrometerStation(stage,s.micrometer):null;
 let timerFace=null;stage.root.traverse(o=>{const image=o.material?.map?.image;if(image?.width===768&&image?.height===360)timerFace=o;});
 const observation=pilot?makePilotObservation(stage,{canvas,printed:{...printed,head:micrometer.calibration},surfaces:{certificate:certificateFace,plate:plateFace,temperature:temperatureFace,timer:timerFace,ruler:rulerFace,head:micrometer.nameplate}}):null;
 return {...stage,pilotObservation:observation?.api,render(view){for(const b of Object.values(s.balls)){balls[b.id].position.set(...b.position);balls[b.id].quaternion.set(...b.orientation);}for(const id of ['upper','lower']){markers[id].position.z=s.markers[id];knobs[id].quaternion.copy(knobs[id].userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.knobAngles[id]));}timerUpdate();micrometer?.update();stage.render(view);
  if(observation){const cs=Math.floor((s.clock+1e-7)*100);const display=s.instrument.timer==='digital'?String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0'):String(Math.round(s.clock*5)/5);observation.update(view,display);}}};
}
