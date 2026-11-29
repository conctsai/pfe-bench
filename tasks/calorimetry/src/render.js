import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {fixtures,SPECIMEN as M,HOT,CUP,STIRRER,PLAQUE,WATER_PROBE} from './geometry.js';
import {immersion,nativeReading,clockReading} from './physics.js';
import {rtdReading} from './rtd-circuit.js';
import {installRtdUI} from './rtd-render.js';
import {installMassBalance} from './mass-balance-render.js';
export const FRONT={horizontal:12,vertical:31,zoom:1.35,target:[-12,0,100]};
export function makeCalorimetryRenderer(canvas,s,renderSize=[1280,720]){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage);
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(-10,0,80);Object.assign(o.shadow.camera,{left:-550,right:550,top:400,bottom:-400});o.shadow.normalBias=.1;}});
 const glass=new THREE.MeshPhysicalMaterial({color:'#cbdde4',transparent:true,opacity:.15,roughness:.1,metalness:0,side:THREE.DoubleSide,depthWrite:false}),water=new THREE.MeshStandardMaterial({color:'#95c3d1',transparent:true,opacity:.32,roughness:.18,side:THREE.DoubleSide,depthWrite:false}),foam=new THREE.MeshStandardMaterial({color:'#e8e4d9',roughness:.98}),red=new THREE.MeshStandardMaterial({color:'#a34438',roughness:.52}),metal=new THREE.MeshStandardMaterial({color:'#919aa1',metalness:.83,roughness:.25});
 for(const f of fixtures({...s.instrument,rtd:!!s.rtd})){
  if(f.type==='hull'||f.tag==='control:knob'||f.tag.endsWith(':capillary'))continue;
  if(f.type==='box')box(root,f.size,f.pos,m[f.material]);
  else if(f.tag.endsWith(':probe')&&s.waterLayers){cylinder(root,f.r,f.length-WATER_PROBE.bulbLength,[f.pos[0],f.pos[1],f.pos[2]+WATER_PROBE.bulbLength/2],m.steel);cylinder(root,f.r,WATER_PROBE.bulbLength,[f.pos[0],f.pos[1],WATER_PROBE.tip+WATER_PROBE.bulbLength/2],m.blue);}
  else cylinder(root,f.r,f.length,f.pos,f.tag.endsWith('platform')?m.rubber:m[f.material],f.axis??'z');
 }
 const liquids={},columns={};
 for(const [id,b]of [['hot',HOT],['cup',CUP]]){
  const wallMaterial=id==='cup'&&s.instrument.vessel==='foam'?foam:glass;
  ring(root,b.inner,b.outer,b.top-b.bottom,[b.x,b.y,(b.top+b.bottom)/2],wallMaterial,'z');
  if(id==='cup'&&s.instrument.vessel==='jacketed')ring(root,30.2,31,82,[b.x,b.y,63],glass,'z');
  ring(root,b.inner-.3,b.outer+1,2,[b.x,b.y,b.top],m.steel,'z');
  const g=new THREE.Group();g.position.set(b.x,b.y,b.bottom);root.add(g);
  const liquid=cylinder(g,b.inner-.25,1,[0,0,.5],water),top=mesh(g,new THREE.CircleGeometry(b.inner-.25,96),water,[0,0,1]);liquid.castShadow=top.castShadow=false;liquid.userData.ignoreRay=top.userData.ignoreRay=true;liquids[id]={liquid,top};
  h.print(root,id==='hot'?'H':'C',[14,16],[b.x,b.y-b.outer-.3,54],'#253847','y');
  for(const dx of [-36,36])for(const dy of [-32,32])stage.bolt(root,[b.x+dx,b.y+dy,12.6],1.7);
  const x=b.x+46,y=b.y+1.8,z=126;
  if(s.instrument.thermometer==='analog'){
   const scale=texture(384,2048,c=>{c.fillStyle='#eee9d6';c.fillRect(0,0,384,2048);c.fillStyle=c.strokeStyle='#25333a';c.textBaseline='middle';c.textAlign='right';for(let n=0;n<=1000;n++){const yy=1960-n*1.84;c.lineWidth=n%50===0?2.4:1.2;c.beginPath();c.moveTo(n%50===0?132:n%10===0?155:177,yy);c.lineTo(232,yy);c.stroke();if(n%50===0){c.font='42px sans-serif';c.fillText(n/10,118,yy);}}c.textAlign='center';c.font='48px sans-serif';c.fillText('°C',185,44);});
   panel(root,[23,178],[x,y-.1,z],scale,'y');cylinder(root,.85,162,[x+4.1,y-1.1,126],glass,'z');const column=box(root,[.9,.3,1],[x+4.1,y-1.6,40.65],red);columns[id]=column;
  }else{
   const cover=texture(256,1024,c=>{c.fillStyle='#d5dce0';c.fillRect(0,0,256,1024);c.fillStyle='#334750';c.textAlign='center';c.font='38px sans-serif';c.fillText('Pt',128,94);c.font='68px sans-serif';c.fillText(id.toUpperCase(),128,500);});panel(root,[23,178],[x,y-.1,z],cover,'y');
  }
  for(const dz of [-82,82])stage.bolt(root,[x,y-.8,z+dz],1.5,'y');
 }
 const stir=box(root,STIRRER.size,STIRRER.pos,m.rubber);stir.castShadow=false;
 const balance=installMassBalance(stage,s),rtdUI=installRtdUI(stage,s);
 const specimen=new THREE.Group();root.add(specimen);cylinder(specimen,M.r,M.height,[0,0,0],metal);ring(specimen,M.r-.3,M.r,1,[0,0,-M.height/2+.7],m.steel,'z');ring(specimen,M.r-.3,M.r,1,[0,0,M.height/2-.7],m.steel,'z');
 cylinder(specimen,M.shaftR,M.shaftLength,[0,0,M.shaftZ],m.steel);cylinder(specimen,M.gripR,M.gripLength,[0,0,M.gripZ],m.black);for(let z=104;z<118;z+=2)ring(specimen,5.8,6,.6,[0,0,z],m.rubber,'z');
 h.print(specimen,'X',[8,8],[0,-M.r-.05,0],'#e9ecef','y');register('specimen',specimen,['pick']);
 const certificate=texture(1000,512,c=>{c.fillStyle='#e8e2cf';c.fillRect(0,0,1000,512);c.strokeStyle='#596264';c.lineWidth=3;c.strokeRect(14,14,972,484);c.fillStyle='#233745';c.textAlign='left';c.font='56px sans-serif';c.fillText('H₂O / C',45,80);c.font='53px monospace';c.fillText(s.balance?'HOLDER  5.20 ±0.05 g':'X  '+(s.specimen.mass*1000).toFixed(1)+' g',45,168);c.fillText('H₂O  '+(s.waterMass*1000).toFixed(1)+' g',45,254);c.fillText('C  '+s.cupCapacity.toFixed(1)+' J/K',45,340);c.fillText('c(H₂O)  4184 J/(kg K)',45,429);});
 panel(root,[117,64],PLAQUE.face,certificate,'z');
 const display=texture(1400,420,()=>{});panel(root,[276,60],[0,-158.1,38],display,'y');
 const speed=stage.knob(root,[82,-165,20],9,'y'),motor=stage.knob(root,[124,-165,20],7,'y'),clock=stage.knob(root,[-20,-165,20],6,'y'),resetClock=stage.knob(root,[22,-165,20],6,'y');
 for(const [id,g,actions]of [['speed',speed,['turn']],['motor',motor,['press']],['clock',clock,['press']],['resetClock',resetClock,['press']]])register(id,g,actions);
 for(const x of [-136,136])for(const z of [7,65])stage.bolt(root,[x,-159,z],1.8,'y');
 for(const [x,label]of [[124,'⏻'],[-20,'▶ / Ⅱ'],[22,'0']])h.print(root,label,[24,8],[x,-158.25,36],'#d7e2e5','y');h.print(root,'rpm',[20,4],[82,-158.25,30.5],'#d7e2e5','y');
 // Sensor cables are fixed to fixtures; they are visual routing, not flexible bodies.
 for(const [b,x]of [[HOT,-90],[CUP,0]]){
  const points=s.balance&&b===CUP?
   [[b.x+21,b.y,132],[225,100,145],[225,105,25],[225,-55,25],[x,-60,20],[x,-79,30]]:
   [[b.x+21,b.y,132],[b.x+21,b.y+60,145],[x,s.balance?40:100,20],[x,-40,20],[x,-79,30]];
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),cable=mesh(root,new THREE.TubeGeometry(path,80,1.4,8),m.rubber);
  cable.castShadow=false;cable.userData.ignoreRay=true;
 }
 root.traverse(o=>{if(o.material===glass||o.material===water){o.castShadow=false;o.receiveShadow=false;}});
 let last='';
 function update(){
  balance.update();rtdUI.update();
  const p=s.specimen.pose;specimen.position.set(p.x,p.y,p.z);specimen.rotation.set(p.pitch*Math.PI/180,p.yaw*Math.PI/180,p.roll*Math.PI/180);const wet=immersion(s);
  for(const [id,b,level]of [['hot',HOT,HOT.water],['cup',CUP,wet.waterLevel]]){const h=level-b.bottom;liquids[id].liquid.scale.z=h;liquids[id].liquid.position.z=h/2;liquids[id].top.position.z=h;if(columns[id]){const height=Math.max(.5,Math.min(100,id==='hot'?s.hotTemperature:s.probeTemperature))*178*(1840/2048)/100;columns[id].scale.z=height;columns[id].position.z=126-178/2+178*(88/2048)+height/2;}}
  stir.rotation.z=s.stirAngle;speed.quaternion.copy(speed.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.rpm/100*Math.PI*2));motor.quaternion.copy(motor.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.motorOn?Math.PI/2:0));
  const readings=s.rtd?[rtdReading(s,'hot'),rtdReading(s,'cup')]:null;
  const values=[readings?readings[0].V:nativeReading(s,'hot'),readings?readings[1].V:nativeReading(s,'cup'),nativeReading(s,'ambient'),clockReading(s)],key=JSON.stringify([values,readings?.map(x=>x.mode),s.rpm,s.motorOn,s.stalled,s.clockRunning]);
  if(display&&key!==last){last=key;const c=display.canvas.getContext('2d');c.fillStyle='#25313a';c.fillRect(0,0,1400,420);c.textAlign='center';c.textBaseline='middle';
   for(const [i,label]of ['H','C','ROOM'].entries()){const x=230+i*455;c.fillStyle='#b6c2a8';c.fillRect(x-175,25,350,150);c.fillStyle='#26362a';c.font='46px sans-serif';c.fillText(readings&&i<2?label+'  '+readings[i].mode:label,x,59);c.font=readings&&i<2?'56px monospace':'72px monospace';c.fillText(s.instrument.thermometer==='analog'&&i<2?'—':readings&&i<2?values[i].toFixed(3)+'mV':values[i].toFixed(2)+'°C',x,123);}
   c.fillStyle='#b6c2a8';c.fillRect(30,240,455,135);c.fillStyle='#26362a';c.font='75px monospace';c.fillText(values[3].toFixed(2)+' s',257,310);c.fillStyle=s.motorOn?'#cce3b4':'#84917b';c.font='32px monospace';c.fillText(Math.round(s.rpm),1109,224);c.font='26px monospace';c.fillText(s.stalled?'STALL':s.motorOn?'ON':'OFF',1264,224);display.texture.needsUpdate=true;
  }
 }
 return {...stage,checkMassView:(kind,view)=>balance.checkView(kind,view),render(view){update();stage.render(view);},controlPoint(id,view){if(id!=='specimen')return stage.controlPoint(id,view);specimen.updateWorldMatrix(true,true);const p=project(view,new THREE.Vector3(0,-6.2,110).applyMatrix4(specimen.matrixWorld).toArray());for(const [dx,dy]of [[0,0],[-.003,0],[.003,0],[0,-.003],[0,.003]])if(stage.hit(p.x+dx,p.y+dy)?.id===id)return {x:p.x+dx,y:p.y+dy};return stage.controlPoint(id,view);}};
}
