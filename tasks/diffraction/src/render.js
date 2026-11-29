import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {RAIL} from './world.js';
import {propagation,intensityGrid,readMeter} from './physics.js';
export const FRONT={horizontal:18,vertical:24,zoom:1,target:[600,0,100]};
export function makeDiffractionRenderer(canvas,s){
 const stage=createStage(canvas),{root,materials:m,box,cylinder,ring,bolt,knob,texture,panel,register}=stage,h=hardware(stage),objects={},controls={};
 box(root,[1460,540,24],[600,0,-30],m.bench);box(root,[1200,100,20],[600,0,10],m.blue);
 for(const y of [-30,30])box(root,[1200,9,6],[600,y,23],m.steel);
 for(const x of [60,1140]){box(root,[100,135,10],[x,0,-5],m.black);for(const y of [-48,48])cylinder(root,10,12,[x,y,-16],m.rubber);}
 const ruler=texture(8192,128,c=>{c.fillStyle='#dce1df';c.fillRect(0,0,8192,128);c.fillStyle='#15202a';c.font='34px sans-serif';c.textAlign='center';for(let mm=0;mm<=1200;mm++){const x=mm/1200*8192;c.fillRect(x,0,mm%10===0?2:1,mm%10===0?65:mm%5===0?45:25);if(mm%50===0)c.fillText(String(mm),x,108);}});panel(root,[1200,20],[600,-43,20.2],ruler);
 function control(id,parent,pos,r=7,axis='y'){const k=knob(parent,pos,r,axis);register(id,k,['turn']);controls[id]=k;return k;}
 const screenTex=texture(660,420,()=>{}),meterTex=texture(768,320,()=>{});
 for(const d of Object.values(s.devices)){
  const carrier=new THREE.Group(),head=new THREE.Group(),shaft=cylinder(carrier,5,1,[0,0,0],m.steel);root.add(carrier);carrier.add(head);objects[d.id]={carrier,head,shaft};
  box(carrier,RAIL.carrier,[0,0,34],m.black);for(const x of [-35,35])for(const y of [-29,29])bolt(carrier,[x,y,42.6],2);
  ring(carrier,5.1,9,8,[0,0,46],m.metal,'z');register(d.id,carrier,['pick']);
  box(carrier,[.6,15,.25],[0,-47,26.2],m.white);box(carrier,[.25,14,.1],[0,-47,26.4],m.ink);
  control(d.id+':lock',carrier,[-25,-47,34],7);box(carrier,[14,8,17],[0,-37,43.5],m.black);cylinder(carrier,2,8,[0,-44,48],m.steel,'y');control(d.id+':height',carrier,[0,-48,48],6);control(d.id+':fine',carrier,[25,-47,34],6);
  // Two lateral-slide plates touch at their sliding faces; the upper one moves.
  const fixedPlate=box(carrier,[30,64,4],[0,0,0],m.metal);objects[d.id].fixedPlate=fixedPlate;
  const mount=d.id==='slit'?19:0;
  box(head,[22,24,5],[0,0,-34.5-mount],m.black);
  if(d.id==='slit')box(head,[12,12,13],[0,0,-44.5],m.metal);
  else if(d.id==='detector')box(head,[12,12,4],[0,0,-30],m.metal);
  else box(head,[12,12,24],[0,0,-20],m.metal);
  control(d.id+':lateral',head,[0,-42,-35-mount],6);
  if(d.id==='source'){
   cylinder(head,16,58,[-1,0,0],m.black,'x');ring(head,8,16,2,[29,0,0],m.metal);cylinder(head,8,.4,[28.3,0,0],m.ink,'x');
   for(let x=-25;x<=15;x+=5)ring(head,15.8,16.8,.7,[x,0,0],m.black);
   const b=cylinder(head,4,3,[-12,-17,0],m.rubber,'y');register('source:power',b,['press']);
   h.print(head,s.wavelengthNm+' nm',[24,5],[-2,-16.9,7],'#d9e1e3','y');
  }else if(d.id==='slit'){
   ring(head,34.3,38,8,[2,0,0],m.black);const rotor=new THREE.Group();head.add(rotor);objects.slit.rotor=rotor;ring(rotor,24,34,6,[2,0,0],m.metal);
   for(const sign of [-1,1]){box(rotor,[1,48,20],[-1.5,0,sign*14],m.black);box(rotor,[1,12,8],[-1.5,sign*18,0],m.black);}
   const blades=[-1,1].map(sign=>({sign,mesh:box(rotor,[.4,16,12],[0,0,0],m.steel),support:box(rotor,[3,4,17],[1.7,0,0],m.metal)}));objects.slit.blades=blades;
   for(const z of [-10,10])box(rotor,[3,44,3],[3.1,0,z],m.black);
   const dial=texture(768,768,c=>{c.clearRect(0,0,768,768);c.strokeStyle='#26343b';c.fillStyle='#26343b';c.textAlign='center';c.textBaseline='middle';c.font='27px sans-serif';for(let i=0;i<360;i++){const a=i*Math.PI/180,r=i%10===0?323:338;c.beginPath();c.moveTo(355*Math.cos(a)+384,384-355*Math.sin(a));c.lineTo(r*Math.cos(a)+384,384-r*Math.sin(a));c.stroke();if(i%30===0)c.fillText(i,302*Math.cos(a)+384,384-302*Math.sin(a));}});
   const dp=panel(rotor,[68,68],[-1.07,0,0],dial,'x');if(dp){dp.material.transparent=true;dp.material.depthWrite=false;dp.castShadow=false;dp.userData.ignoreRay=true;}
   box(head,[.4,4,1],[-2,36,0],m.white);box(head,[4,15,6],[-6,-43,0],m.black);box(head,[3,3,5],[-2.5,-36.5,0],m.black);cylinder(head,2,5,[-4.5,-50,0],m.steel,'x');control('slit:angle',head,[0,-50,0],8,'x');box(rotor,[4,12,7],[5.9,0,17],m.black);box(rotor,[3,3,8],[5.9,0,10],m.black);cylinder(rotor,2,4,[8.2,0,20],m.steel,'x');control('slit:width',rotor,[11,0,20],6,'x');
  }else{
   box(head,[40,108,8],[6,0,-24],m.black);for(const sign of [-1,1]){box(head,[16,4,20],[6,sign*46,-4],m.metal);bolt(head,[6,sign*46,6.5],2);}
   cylinder(head,2,116,[6,0,-17],m.steel,'y');for(const sign of [-1,1]){const bearing=ring(head,2.15,5,5,[6,sign*52,-17],m.metal,'z');bearing.rotation.x=Math.PI/2;}
   const probe=new THREE.Group();head.add(probe);objects.detector.probe=probe;register('probe',probe,['pick']);
   const stem=new THREE.Shape();stem.moveTo(-3,-7);stem.lineTo(3,-7);stem.lineTo(3,7);stem.lineTo(-3,7);stem.closePath();const hole=new THREE.Path();hole.absarc(0,-4,2.15,0,Math.PI*2,true);stem.holes.push(hole);const sg=new THREE.ExtrudeGeometry(stem,{depth:4,bevelEnabled:false,curveSegments:48});sg.translate(0,0,-2);sg.rotateX(Math.PI/2);stage.mesh(probe,sg,m.black,[6,0,-13]);box(probe,[11.7,8,12],[6.15,0,0],m.black);
   // A real rectangular entrance hole: the sensitive face sits behind it.
   for(const sign of [-1,1]){box(probe,[.1,8,5],[.05,0,sign*3.5],m.metal);box(probe,[.1,3.9,2],[.05,sign*2.05,0],m.metal);}
   box(probe,[.1,.2,2],[.05,0,0],m.ink);box(probe,[2,1,9],[-9.2,0,-11],m.ink);box(probe,[14,1,1],[-2,0,-7.5],m.ink);
   const scale=texture(2048,256,c=>{c.fillStyle='#d7dddc';c.fillRect(0,0,2048,256);c.fillStyle='#17252e';c.textAlign='center';c.font='66px sans-serif';for(let k=0;k<=160;k++){const x=(1-k/160)*2048;c.fillRect(x,0,k%2===0?2:1,k%20===0?120:k%2===0?85:55);if(k%20===0)c.fillText(k/2,Math.max(55,Math.min(1993,x)),215);}});
   box(head,[2,84,9],[-7,0,-15],m.metal);const rp=panel(head,[80,8],[-8.35,0,-15],scale,'x');if(rp)rp.scale.x=-1;
   box(head,[2,110,70],[24,0,0],m.white);panel(head,[110,70],[22.7,0,0],screenTex,'x');
   for(const y of [-50,50])box(head,[6,5,44],[24,y,-57],m.black);
   const scan=control('detector:scan',head,[6,-61,-17],10),scaleDisk=texture(768,768,c=>{c.fillStyle='#d3dbde';c.beginPath();c.arc(384,384,382,0,Math.PI*2);c.fill();c.strokeStyle='#17232a';c.fillStyle='#17232a';c.font='39px sans-serif';c.textAlign='center';c.textBaseline='middle';for(let n=0;n<50;n++){const a=-Math.PI/2-n*Math.PI/25,r=n%5===0?270:305;c.beginPath();c.moveTo(355*Math.cos(a)+384,355*Math.sin(a)+384);c.lineTo(r*Math.cos(a)+384,r*Math.sin(a)+384);c.stroke();if(n%5===0)c.fillText(n,220*Math.cos(a)+384,220*Math.sin(a)+384);}});const disk=panel(scan,[18,18],[0,0,4.82],scaleDisk);if(disk){disk.material.transparent=true;disk.material.depthWrite=false;disk.castShadow=false;disk.userData.ignoreRay=true;}box(head,[1,1,3],[6,-66,-4.5],m.white);
  }
 }
 const meter=new THREE.Group();root.add(meter);meter.position.set(970,-183,32);box(meter,[180,90,76],[0,0,0],m.black);panel(meter,[151,52],[-5,-45.4,8],meterTex,'y');control('meter:range',meter,[61,-49,-21],7);h.print(meter,'0.02 / 0.2 / 2 / 20 µW',[80,5],[-17,-45.5,-25],'#dce2df','y');
 for(const x of [-72,72])for(const y of [-30,30])cylinder(meter,7,6,[x,y,-41],m.rubber);
 let cable=null,lastCable='',lastField='',lastMeter='',screenPixels=null;
 function drawScreen(){
  if(!screenTex)return;const d=s.devices.detector,key=JSON.stringify([s.devices,s.width,s.sourcePower,s.waist,s.power]);const c=screenTex.canvas.getContext('2d');if(key!==lastField){lastField=key;const img=c.createImageData(660,420),f=propagation(s,d.x+23),limit=95,step=.05,count=3801;
  const U=f?intensityGrid(f.u,-limit,step,count):null,V=f?intensityGrid(f.v,-limit,step,count):null;
  const interp=(v,x)=>{const k=(x+limit)/step,i=Math.floor(k);return i<0||i>=v.length-1?0:v[i]+(v[i+1]-v[i])*(k-i);};
  for(let py=0;py<420;py++)for(let px=0;px<660;px++){const y=d.y+(px/659-.5)*110,z=d.z+(.5-py/419)*70,dy=y-s.devices.slit.y,dz=z-s.devices.slit.z;const I=f?f.factor*interp(U,dy*f.c+dz*f.sn)*interp(V,-dy*f.sn+dz*f.c):0,k=4*(py*660+px),light=1-Math.exp(-I*1.8);img.data[k]=118+(s.instrument.laser==='red'?137:-55)*light;img.data[k+1]=120+(s.instrument.laser==='green'?135:-70)*light;img.data[k+2]=112-75*light;img.data[k+3]=255;}screenPixels=img;}const displayed=new ImageData(new Uint8ClampedArray(screenPixels.data),660,420),slit=s.devices.slit,t=(d.x-slit.x)/(d.x+23-slit.x);for(let py=0;py<420;py++)for(let px=0;px<660;px++){const y=slit.y+(d.y+(px/659-.5)*110-slit.y)*t,z=slit.z+(d.z+(.5-py/419)*70-slit.z)*t,dy=Math.abs(y-d.y-s.scan),dz=z-d.z;if(dy<4&&Math.abs(dz)<6||dy<2&&dz> -20&&dz< -6){const k=4*(py*660+px);displayed.data[k]=118;displayed.data[k+1]=120;displayed.data[k+2]=112;}}c.putImageData(displayed,0,0);screenTex.texture.needsUpdate=true;
 }
 function drawMeter(){
  if(!meterTex)return;const r=readMeter(s),key=JSON.stringify([r.display,r.range,r.overload]);if(key===lastMeter)return;lastMeter=key;const c=meterTex.canvas.getContext('2d');c.fillStyle=s.instrument.detector==='digital'?'#adbea7':'#e4e0d1';c.fillRect(0,0,768,320);c.fillStyle='#1c2d27';
  if(s.instrument.detector==='digital'){c.font='bold 115px monospace';c.textAlign='right';c.fillText(r.overload?'OL':r.display.toFixed(4),650,195);c.font='32px sans-serif';c.fillText('µW  FS '+r.range,725,274);}
  else{c.textAlign='center';c.font='25px sans-serif';c.strokeStyle='#202825';for(let i=0;i<=100;i++){const a=(-150+i*1.2)*Math.PI/180,r0=i%10===0?230:248;c.lineWidth=i%10===0?2:1;c.beginPath();c.moveTo(384+270*Math.cos(a),330+270*Math.sin(a));c.lineTo(384+r0*Math.cos(a),330+r0*Math.sin(a));c.stroke();if(i%20===0)c.fillText((i/50).toFixed(1),384+202*Math.cos(a),330+202*Math.sin(a));}const a=(-150+Math.max(0,Math.min(1,s.meter/r.range))*120)*Math.PI/180;c.strokeStyle='#ad3027';c.lineWidth=3;c.beginPath();c.moveTo(384,330);c.lineTo(384+267*Math.cos(a),330+267*Math.sin(a));c.stroke();c.fillText('× '+(r.range/2)+' µW',384,300);}meterTex.texture.needsUpdate=true;
 }
 function render(view){
  for(const d of Object.values(s.devices)){const o=objects[d.id];o.carrier.position.x=d.x;o.head.position.set(0,d.y,d.z);const mount=d.id==='slit'?19:0,len=d.z-84-mount;o.shaft.scale.z=len;o.shaft.position.z=44+len/2;o.fixedPlate.position.z=d.z-39-mount;
   if(o.rotor){o.rotor.rotation.x=d.angle*Math.PI/180;for(const b of o.blades){b.mesh.position.y=b.sign*(8+s.width/2);b.support.position.y=b.mesh.position.y;}}
   if(o.probe)o.probe.position.y=s.scan;
   for(const name of ['lock','height','fine','lateral','angle','width','scan']){const k=controls[d.id+':'+name];if(k){const t=name==='lock'?d.lock:name==='height'?(d.z-130)/2:name==='fine'?d.x/2:name==='lateral'?d.y:name==='angle'?d.angle/360:name==='width'?-s.width/.01:(s.scan+40)/.5;h.spin(k,-t*Math.PI*2);}}
  }h.spin(controls['meter:range'],-s.range*Math.PI/3);
  const d=s.devices.detector,ck=JSON.stringify([d.x,d.y,d.z,s.scan]);if(ck!==lastCable){lastCable=ck;if(cable){root.remove(cable);cable.geometry.dispose();}cable=h.cable(root,[[d.x+12,d.y+s.scan,d.z],[d.x+45,d.y+s.scan,d.z+12],[d.x+70,-82,12],[1030,-125,4],[1000,-138,24]],m.rubber,1.4);}
  drawScreen();drawMeter();stage.render(view);
 }
 return {...stage,render,objects};
}
