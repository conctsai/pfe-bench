import {createStage,THREE} from '../shared/stage.js';
import {RAIL,carrierGeometry} from './world.js';
import {MOUNT,mountGeometry,opticalPlaneOffset,isImagingTask,glassFor,withdrawalGeometry,PINHOLE_RADIUS,DIAPHRAGM_X} from './geometry.js';
import {makeLens,tessellate} from './surfaces.js';
import {addWithdrawal} from './withdrawal.js';
import {createScreenObserver} from './concave-image.js';
import {hardware} from '../shared/hardware.js';
import {addReturnHead,addMirror} from '../autocollimation/render.js';
import {createReturnObserver} from '../autocollimation/image.js';
import {RETURN_HEAD,mirrorLead} from '../autocollimation/geometry.js';
import {traceObjectPoint,rad} from './physics.js';
import {METER,detectorReading} from './polarization-meter.js';
export function makeOpticsRenderer(canvas,s,options={}){
 const stage=createStage(canvas,options),{root,materials:m,box,cylinder,ring,bolt,knob,texture,panel,mesh,register}=stage;
 const returnPath=s.task==='autocollimation',readMeter=s.task==='polarization'?()=>detectorReading(s):null;
 const observer=returnPath?createReturnObserver(s):s.task==='concave-lens'?createScreenObserver(s):null,screenTextures=new Map(),h=hardware(stage);
 box(root,[1460,540,24],[600,0,-30],m.bench);
 box(root,[RAIL.length,RAIL.width,RAIL.height],[600,0,10],m.blue);
 for(const y of [-30,30])box(root,[1200,9,6],[600,y,23],m.steel);
 for(const x of [60,1140]){box(root,[100,135,10],[x,0,-5],m.black);for(const y of [-48,48]){cylinder(root,10,12,[x,y,-16],m.rubber);bolt(root,[x,y,1],3);}}
 for(let x=0;x<=1200;x+=100){box(root,[.6,100, .08],[x,0,20.1],m.ink);for(const y of [-38,38])bolt(root,[Math.max(3,Math.min(1197,x)),y,20.5],2);}
 const ruler=texture(4096,128,c=>{c.fillStyle='#dce1df';c.fillRect(0,0,4096,128);c.fillStyle='#15202a';c.font='30px sans-serif';c.textAlign='center';for(let mm=0;mm<=1200;mm++){const x=mm/1200*4096;c.fillRect(x,0,mm%10===0?2:1,mm%10===0?65:mm%5===0?45:25);if(mm%50===0)c.fillText(String(mm),x,103);}});
 panel(root,[1200,20],[600,-43,20.2],ruler);
 const objects={},controls={},screenTex=texture(384,384,c=>{c.fillStyle='#dddccc';c.fillRect(0,0,384,384);}),meterTex=texture(768,320,c=>c.clearRect(0,0,768,320));
 const objectTex=texture(128,160,c=>{c.fillStyle='#181a14';c.fillRect(0,0,128,160);c.fillStyle='#fcffd0';if(s.task==='lens'){c.fillRect(23,20,15,120);c.fillRect(23,20,82,20);c.fillRect(23,65,61,15);}else if(!returnPath&&s.task!=='concave-lens'){c.beginPath();c.ellipse(64,80,8/25*128,8/32*160,0,0,Math.PI*2);c.fill();}});
 for(const d of Object.values(s.devices)){
  const carrier=new THREE.Group(),top=new THREE.Group(),support=new THREE.Group();root.add(carrier);carrier.add(support,top);objects[d.id]={carrier,top,support};
  const g=mountGeometry(s,d.id);
  const base=carrierGeometry(s,d.id);
  box(carrier,base.size,[base.offset,0,14],m.black);for(const x of [-23,23])for(const y of [-27,27])bolt(carrier,[x,y,22.6],2);
  box(carrier,MOUNT.foot,[0,MOUNT.footY,14],m.black);
  for(const x of [-9,9])bolt(carrier,[x,87,22.6],2);
  const shaft=cylinder(carrier,MOUNT.postRadius,g.postTop-MOUNT.postBottom,[0,MOUNT.postY,(g.postTop+MOUNT.postBottom)/2-RAIL.height],m.steel);
  const collar=ring(support,MOUNT.collarInner,MOUNT.collarOuter,MOUNT.collarHeight,[0,MOUNT.postY,0],m.metal,'z');
  const arm=box(support,MOUNT.arm,[0,MOUNT.armY,0],m.metal);
  box(support,[56,12,4],[0,-2,0],m.metal);
  Object.assign(objects[d.id],{shaft,collar,arm});
  const lock=knob(carrier,[-20,-48,14],8),height=knob(support,[22,-14,0],6,'y'),lateral=knob(top,[0,-42,g.plateZ],6,'y'),fine=knob(carrier,[23,-48,14],6);
  for(const x of [-20,23])cylinder(carrier,2,3.5,[x,-42.75,14],m.steel,'y');
  cylinder(top,2,7,[0,-35,g.plateZ],m.steel,'y');
  cylinder(support,2,2.5,[22,-9.25,0],m.steel,'y');
  for(const [name,o] of [['lock',lock],['height',height],['lateral',lateral],['fine',fine]]){register(d.id+':'+name,o,['turn']);controls[d.id+':'+name]=o;}
  register(d.id,carrier,['pick']);
  const datum=opticalPlaneOffset(s,d.id);box(carrier,[1.2,16,.4],[datum,-47,6.4],m.white);objects[d.id].cursor=box(carrier,[.4,15,.08],[datum,-47,6.65],m.ink);
  objects[d.id].plate=box(top,MOUNT.plate,[0,0,g.plateZ],m.metal);
  objects[d.id].stem=box(top,MOUNT.stem,[0,0,g.stemZ],m.black);
  let optic=top;
  if(d.withdrawal!==undefined){
   const geometry=withdrawalGeometry(s,d.id);
   const mechanism=addWithdrawal(stage,top,{id:d.id,radius:geometry.radius,stroke:geometry.stroke});
   objects[d.id].withdrawal=mechanism;
   const [,y]=geometry.tab;
   box(mechanism.head,[8,8,6],[8,y,0],m.metal);
   box(mechanism.head,geometry.tabSize,geometry.tab,m.metal);
   box(top,[2,8,geometry.stroke+2*geometry.radius+12],[19,y,geometry.stroke/2],m.metal);
   box(top,[14,8,4],[14,y,-geometry.radius-4],m.metal);
   for(const position of geometry.stops){
    box(top,geometry.stopSize,position,m.black);
    box(top,[3,8,6],[17.8,y,position[2]],m.black);
   }
   controls[d.id+':withdraw']=mechanism.knob;
   optic=mechanism.head;
  }
  if(d.id==='concave'){
   box(carrier,[45,1.5,8],[0,-42,29],m.metal);
   box(carrier,[12,3,3],[0,-41.5,23.5],m.metal);
   h.print(carrier,'n 1.50 | t 6.00 mm',[42,4],[0,-42.8,29],'#182b30','y');
  }
  if(d.id==='source'){
   box(optic,[46,65,64],[0,0,0],m.black);for(let j=-2;j<=2;j++)box(optic,[40,1,2],[0,32.6,j*8],m.ink);
   cylinder(optic,23,8,[27,0,0],m.metal,'x');objects[d.id].opticalFace=panel(optic,[25,32],[datum,0,0],objectTex,'x');
   if(s.task==='concave-lens'||returnPath){
    const aperture=mesh(optic,new THREE.CircleGeometry(returnPath?RETURN_HEAD.pinhole:PINHOLE_RADIUS,32),new THREE.MeshBasicMaterial({color:'#fcffd0',side:THREE.DoubleSide}),[datum+.01,0,0]);
    aperture.rotation.y=Math.PI/2;aperture.castShadow=false;objects[d.id].pinhole=aperture;
   }
   const button=cylinder(optic,5,3,[-12,-34,12],m.rubber);button.rotation.x=Math.PI/2;register('source:power',button,['press']);
   for(const z of [-23,23])for(const y of [-24,24])bolt(optic,[24,y,z],2,'x');
   if(returnPath)screenTextures.set('return',{texture:addReturnHead(stage,optic),last:null});
  }else if(d.id==='mirror'){
   objects[d.id].mirror=addMirror(stage,optic,s);
  }else if(['lens','concave'].includes(d.id)){
   const glass=glassFor(s,d.id),A=glass.aperture;
   ring(optic,A+1,A+7,12,[0,0,0],m.black);
   ring(optic,A,A+2,1,[6.1,0,0],m.metal);
   const surface=tessellate(makeLens(glass)),geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(surface.positions,3));
   geometry.setAttribute('normal',new THREE.Float32BufferAttribute(surface.normals,3));
   geometry.setIndex(surface.indices);
   const material=new THREE.MeshPhysicalMaterial({color:'#b6dedb',roughness:.08,transparent:true,opacity:.27,side:THREE.DoubleSide,depthWrite:false});
   mesh(optic,geometry,material);
   for(const a of [0,120,240])bolt(optic,[6.8,(A+4)*Math.cos(rad(a)),(A+4)*Math.sin(rad(a))],1.5,'x');
   if(d.id==='lens'&&s.diaphragmRadius)ring(optic,s.diaphragmRadius,A+1,1,[DIAPHRAGM_X,0,0],m.black);
  }else if(['screen','intermediate'].includes(d.id)){
   if(isImagingTask(s)){
    for(const y of [-43.5,43.5])box(optic,[6,3,90],[0,y,0],m.black);
    for(const z of [-43.5,43.5])box(optic,[6,84,3],[0,0,z],m.black);
    const targetTexture=observer?texture(1024,1024,()=>{}):screenTex;
    screenTextures.set(d.id,{texture:targetTexture,last:null});
    objects[d.id].opticalFace=panel(optic,[84,84],[datum,0,0],targetTexture,'x');
    for(const y of [-43.5,43.5])for(const z of [-43.5,43.5])bolt(optic,[-3.8,y,z],1.2,'x');
   }else{
    box(optic,[46,48,48],[0,0,0],m.black);ring(optic,13,19,7,[-26,0,0],m.metal);objects[d.id].opticalFace=cylinder(optic,13,1,[datum+.5,0,0],m.ink,'x');
   }
  }else{
   ring(optic,34.1,38,9,[0,0,0],m.black);const dial=new THREE.Group();optic.add(dial);objects[d.id].dial=dial;
   ring(dial,24,34,8,[0,0,0],m.metal);ring(dial,24,34,.1,[-4.55,0,0],m.white);const glass=new THREE.MeshStandardMaterial({color:'#324c50',transparent:true,opacity:.75,roughness:.2,side:THREE.DoubleSide});cylinder(dial,24,1,[0,0,0],glass,'x');
   const scale=texture(512,512,c=>{c.clearRect(0,0,512,512);c.strokeStyle='#172129';c.fillStyle='#172129';c.textAlign='center';c.textBaseline='middle';c.font='20px sans-serif';for(let deg=0;deg<360;deg++){const a=rad(deg),r=deg%10===0?226:234;c.lineWidth=deg%10===0?2:1;c.beginPath();c.moveTo(242*Math.cos(a)+256,256-242*Math.sin(a));c.lineTo(r*Math.cos(a)+256,256-r*Math.sin(a));c.stroke();if(deg%30===0)c.fillText(String(deg),209*Math.cos(a)+256,256-209*Math.sin(a));}});
   const plate=panel(dial,[68,68],[-4.72,0,0],scale,'x');if(plate){plate.material.transparent=true;plate.material.depthWrite=false;plate.userData.ignoreRay=true;}
   box(optic,[.6,4,1.3],[-5,36,0],m.white);
   const turner=knob(optic,[0,-44,0],8,'x');register(d.id+':angle',turner,['turn']);controls[d.id+':angle']=turner;
  }
 }
 if(s.task==='polarization'){
  const meter=new THREE.Group();meter.position.set(...METER.position);root.add(meter);box(meter,[160,82,75],[0,0,0],m.black);
  panel(meter,[145,61],[0,-41.1,3],meterTex,'y');
  const rangeButton=cylinder(meter,6,3,[56,-20,39],m.rubber);
  register('meter:range',rangeButton,['press']);
  h.print(meter,'RANGE',[36,9],[22,-20,37.6],'#e7e6dd');
  for(const x of [-65,65])for(const z of [-24,28])bolt(meter,[x,-42,z],2,'y');
  for(const x of [-55,55])cylinder(meter,8,9,[x,20,-40],m.rubber);
  const cable=new THREE.CatmullRomCurve3([new THREE.Vector3(1080,-24,105),new THREE.Vector3(1110,-85,36),new THREE.Vector3(1065,-135,30),new THREE.Vector3(1040,-130,35)]);mesh(root,new THREE.TubeGeometry(cable,32,2.5,10,false),m.rubber);
 }
 let lastOptics='',lastMeter='';
 function drawScreen(){
  if(!screenTex)return;const key=JSON.stringify([s.devices,s.power]);if(key===lastOptics)return;lastOptics=key;
  const c=screenTex.canvas.getContext('2d');c.fillStyle='#817e70';c.fillRect(0,0,384,384);if(!s.power){screenTex.texture.needsUpdate=true;return;}
  // Trace a luminous F target through the same spherical surfaces as the mesh.
  // Every splat lands at the ray/physical-screen intersection, including clipping.
  c.globalCompositeOperation='lighter';c.fillStyle='rgba(9,11,6,0.13)';
  for(let y=-8;y<=8;y+=.25)for(let z=-12;z<=12;z+=.25){
   if(!(y< -5||(z>8)||(z>0&&z<3&&y<4)))continue;
   for(const h of traceObjectPoint(s,y,z,32)){
    const x=192+h[0]/84*384,py=192-h[1]/84*384;if(x<0||x>384||py<0||py>384)continue;
    c.fillRect(x-1.8,py-1.8,3.6,3.6);
   }
  }
  c.globalCompositeOperation='source-over';screenTex.texture.needsUpdate=true;
 }
 function drawMeter(){
  if(!meterTex||!readMeter)return;const reading=readMeter(),key=JSON.stringify(reading);if(key===lastMeter)return;lastMeter=key;
  const {fraction,indication,overrange,multiplier,fullScale,quantum}=reading,digital=s.instrument.detector==='digital';
  const c=meterTex.canvas.getContext('2d');c.fillStyle=digital?'#aab9a1':'#e4e0d1';c.fillRect(0,0,768,320);c.fillStyle='#182c22';
  c.textAlign='center';c.font='26px sans-serif';c.fillText('RANGE '+Number(fullScale.toPrecision(3))+' mW',384,35);
  if(digital){
   c.font='bold 118px monospace';c.textAlign='right';if(overrange)c.fillStyle='#a52923';c.fillText(indication,650,200);
   c.fillStyle='#182c22';c.font='35px sans-serif';c.fillText('mW',725,266);
   c.font='24px sans-serif';c.textAlign='left';c.fillText('STEP '+Number(quantum.toPrecision(3))+' mW',45,292);
  }else{
   c.textAlign='center';c.font='24px sans-serif';c.strokeStyle='#202825';c.lineWidth=1;
   for(let i=0;i<=METER.divisions;i++){
    const a=rad(-150+i/METER.divisions*120),r=i%10===0?244:257;c.beginPath();c.moveTo(384+270*Math.cos(a),330+270*Math.sin(a));c.lineTo(384+r*Math.cos(a),330+r*Math.sin(a));c.stroke();
    if(i%10===0)c.fillText((i/METER.divisions*METER.fullScale).toFixed(1),384+220*Math.cos(a),330+220*Math.sin(a));
   }
   const a=rad(-150+fraction*120);c.strokeStyle='#a52923';c.lineWidth=3;c.beginPath();c.moveTo(384,330);c.lineTo(384+266*Math.cos(a),330+266*Math.sin(a));c.stroke();
   c.fillText('×'+multiplier+' mW',384,292);
   if(overrange){c.fillStyle='#a52923';c.font='bold 30px sans-serif';c.fillText('OL',680,72);}
  }meterTex.texture.needsUpdate=true;
 }
 function render(view){
  for(const d of Object.values(s.devices)){
   const o=objects[d.id];o.carrier.position.set(d.x,0,RAIL.height);o.top.position.set(0,d.y,d.z-RAIL.height);o.top.rotation.set(...(o.mirror?[0,0,0]:d.angles.map(rad)),'ZYX');
   o.support.position.z=d.z+mountGeometry(s,d.id).armZ-RAIL.height;
   if(o.pinhole)o.pinhole.visible=s.power;
   if(o.withdrawal)o.withdrawal.update(d.withdrawal);
   if(o.dial)o.dial.rotation.x=-rad(d.angle);
   if(o.mirror){
    o.mirror.yaw.rotation.z=rad(d.angles[2]);o.mirror.disc.rotation.y=rad(d.angles[1]);
    for(const [name,index] of [['pitch',1],['yaw',2]])h.spin(o.mirror.controls[name],-d.angles[index]/mirrorLead(s)*2*Math.PI);
   }
   for(const name of ['height','lateral','lock','fine','angle']){const k=controls[d.id+':'+name];if(k){const turns=name==='angle'?d.angle/360:name==='lock'?d.lock:name==='height'?(d.z-110)/(s.instrument.mount==='fine'?2:5):name==='lateral'?d.y:d.x/2;k.quaternion.copy(k.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-turns*Math.PI*2));}}
  }
  if(observer){
   for(const [id,target]of screenTextures){
    const image=observer.image(id);
    if(target.texture&&target.last!==image){
     const context=target.texture.canvas.getContext('2d'),rgba=context.createImageData(image.width,image.height);
     for(let i=0;i<image.pixels.length;i++){
      const value=image.pixels[i];rgba.data[i*4]=rgba.data[i*4+1]=rgba.data[i*4+2]=value;rgba.data[i*4+3]=255;
     }
     context.putImageData(rgba,0,0);target.texture.texture.needsUpdate=true;target.last=image;
    }
   }
  }else if(s.task==='lens')drawScreen();else drawMeter();
  stage.render(view);
 }
 return {...stage,render,objects,screenImage:observer?.image,screenReading:observer?.reading,detectorReading:readMeter};
}
