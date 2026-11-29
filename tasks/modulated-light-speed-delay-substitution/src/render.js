import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor} from './geometry.js';

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=layoutFor(state),compact=state.variant==='module';
 const navy=stage.mat('#184351',.45,.36),cream=stage.mat('#ece6d4',.12,.62);
 const orange=stage.mat('#bc6430',.4,.38),green=stage.mat('#448a72',.22,.42);
 const label=(text,size,pos,color='#203d49')=>h.print(root,text,size,pos,color);
 const dynamic=[];
 box(root,L.table.size,L.table.center,m.bench);
 for(const x of [L.table.center[0]-L.table.size[0]/2+25,L.table.center[0]+L.table.size[0]/2-25])
  box(root,[24,L.table.size[1]-40,9],[x,0,-30],m.black);
 function enclosure(spec,color) {
  h.housing(root,spec.size,spec.center,color,9);
  const top=spec.center[2]+spec.size[2]/2;
  box(root,[spec.size[0]-8,spec.size[1]-8,2],[spec.center[0],spec.center[1],top+.5],cream);
  for(let i=0;i<8;i++)box(root,[1.1,12,2],[spec.center[0]+spec.size[0]/2+.1,spec.center[1]+i*17-60,top-21],m.ink);
 }
 if(compact) {
  enclosure(L.chassis,orange);
  label('MPS / M  •  MODULATED-LIGHT VELOCITY',[570,13],[567,195,78]);
  box(root,[2,330,.8],[555,10,78],orange);
  for(const x of [230,910]) {
   cylinder(root,7,30,[x,-161,88],m.black);
   cylinder(root,7,30,[x,-121,88],m.black);
   h.cable(root,[[x,-161,99],[x,-161,110],[x,-121,110],[x,-121,99]],m.black,5);
  }
 } else {
  enclosure(L.meter,navy);
  label('MPS / B  •  RF PHASE COMPARATOR',[298,9],[845,53,88.6]);
 }
 const [sx,sy,sz]=L.screen.center,[sw,sh]=L.screen.size;
 box(root,[sw+10,sh+10,4],[sx,sy,sz-1],m.black);
 box(root,[sw+3,sh+3,1],[sx,sy,sz+1.5],m.metal);
 const screen=texture(1200,Math.round(1200*sh/sw),()=>{});
 const face=panel(root,[sw,sh],[sx,sy,sz+3.2],screen);
 if(face)face.castShadow=false;
 function drawScreen(c,r) {
  const w=c.canvas.width,hgt=c.canvas.height;
  c.fillStyle='#0b2028';c.fillRect(0,0,w,hgt);
  c.textBaseline='middle';c.textAlign='left';
  const text=(s,x,y,size,color='#d8f6df')=>{c.fillStyle=color;c.font=`${size}px monospace`;c.fillText(s,x,y);};
  text('RF MODULATION',35,35,25,'#8cabb9');
  text('POSITION x',w*.58,35,25,'#8cabb9');
  text(r.frequencyMHz.toFixed(2)+' MHz',35,94,54);
  text(r.xMm.toFixed(1)+' mm',w*.58,94,54);
  c.strokeStyle='#43606b';c.lineWidth=2;c.beginPath();c.moveTo(28,139);c.lineTo(w-28,139);c.stroke();
  text('PHASE LAG  '+r.mode,35,173,28,'#90b7c8');
  text(r.phaseDeg===null?'---.-°':(r.mode==='REL'&&r.phaseDeg>=0?'+':'')+r.phaseDeg.toFixed(1)+'°',35,259,106,r.power?'#a8f1ce':'#72958d');
  text(r.status,w*.64,201,29,r.locked?'#98e8a6':'#e3be7c');
  text('RX '+r.signalMv+' mV',w*.64,255,32);
  text('0.1° / 0.1 mm / 0.01 MHz',35,333,26,'#8cabb9');
  const px=35,py=385,pw=w-70,ph=Math.max(100,hgt-py-47);
  c.fillStyle='#102c35';c.fillRect(px,py,pw,ph);
  c.strokeStyle='#294650';c.lineWidth=1;
  for(let i=0;i<=8;i++){c.beginPath();c.moveTo(px+i*pw/8,py);c.lineTo(px+i*pw/8,py+ph);c.stroke();}
  for(let i=0;i<=4;i++){c.beginPath();c.moveTo(px,py+i*ph/4);c.lineTo(px+pw,py+i*ph/4);c.stroke();}
  if(r.phaseDeg!==null) for(const [angle,color,amp] of [[0,'#d9c66c',.34],[r.phaseDeg*Math.PI/180,'#7adccc',.34*Math.min(1,r.signalMv/850)]]) {
   c.strokeStyle=color;c.lineWidth=4;c.beginPath();
   for(let i=0;i<=500;i++) {
    const x=px+pw*i/500,y=py+ph/2-ph*amp*Math.sin(4*Math.PI*i/500-angle);
    if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
   }c.stroke();
  }
  text('REF / RX     1 kHz IF     0 — 2 ms',35,hgt-22,24,'#9ab4c0');
 }
 const [fx,fy,fz]=L.controls.frequency;
 const faceTop=compact?L.chassis.center[2]+L.chassis.size[2]/2+1.5:L.meter.center[2]+L.meter.size[2]/2+1.5;
 cylinder(root,25,2.5,[fx,fy,faceTop+1.25],m.black);
 cylinder(root,21.5,1,[fx,fy,faceTop+3],m.black);
 ring(root,22,25,1,[fx,fy,faceTop+3],m.metal,'z');
 const frequency=h.dialKnob(root,[fx,fy,fz],21);
 stage.register('frequency',frequency,['turn']);
 label('FREQUENCY',[91,9],[fx,fy-34,faceTop+1.1]);
 label('10 MHz / rev  CW +',[111,8],[fx,fy-43,faceTop+1.1]);
 for(const [id,title,material] of [['power','EMITTER',green],['zero','REL / ABS',orange]]) {
  const p=L.controls[id];
  cylinder(root,12,2,[p[0],p[1],p[2]-1.5],m.metal);
  const button=cylinder(root,9,5,[p[0],p[1],p[2]+1],material);
  stage.register(id,button,['press']);label(title,[81,9],[p[0],p[1]-24,p[2]-1]);
 }
 const lampMat=stage.mat('#2b4b3e');
 cylinder(root,3,2,[L.controls.power[0],L.controls.power[1]+24,L.controls.power[2]],lampMat);
 const plateW=compact?286:396,plateH=compact?114:174,[lx,ly,lz]=L.legend;
 box(root,[plateW+4,plateH+4,2],[lx,ly,lz-1],m.metal);
 const legend=texture(1400,Math.round(1400*plateH/plateW),c=>{
  const w=c.canvas.width,hgt=c.canvas.height;
  c.fillStyle='#e9e1c7';c.fillRect(0,0,w,hgt);c.fillStyle='#193846';c.textBaseline='middle';
  const lines=['INTENSITY MODULATION  /  650 nm','UNIFORM MEDIUM  •  DOUBLE PASS','ΔL = 2 Δx     x in mm','v = 360 f ΔL / Δφ   [m/s]','f: MHz × 10⁶    Δφ: degrees','RES: 0.1 mm / 0.1°    WAIT ≥ 2 s'];
  lines.forEach((line,i)=>{c.font=`${i===0?'bold ':''}${i===0?40:37}px sans-serif`;c.fillText(line,35,(i+.6)*hgt/6,w-65);});
 });
 panel(root,[plateW,plateH],[lx,ly,lz+1.2],legend);
 for(const dx of [-plateW/2+7,plateW/2-7])for(const dy of [-plateH/2+7,plateH/2-7])stage.bolt(root,[lx+dx,ly+dy,lz+1.8],2);

 // Twin-window tank and magnetically coupled, captive roof-mirror carriage.
 const C=L.cell,ex=C.entryX,cy=C.y,bz=C.bottomZ,az=C.axisZ;
 const endX=ex+C.maxMm+38,cellLength=endX-ex+4,midX=(ex-4+endX)/2;
 const glass=stage.mat('#b6dcd9',.05,.13);glass.transparent=true;glass.opacity=.21;glass.depthWrite=false;
 const liquid=stage.mat('#5cb7bb',.02,.22);liquid.transparent=true;liquid.opacity=.10;liquid.depthWrite=false;
 box(root,[cellLength+45,190,8],[midX,cy,bz],compact?orange:navy);
 box(root,[cellLength,100,6],[midX,cy,bz+9],m.metal);
 const wallHeight=C.topZ-bz-15;
 for(const y of [cy-50,cy+50]) {
  box(root,[cellLength,4,wallHeight],[midX,y,bz+12+wallHeight/2],glass);
  box(root,[cellLength+6,5,4],[midX,y,C.topZ],m.metal);
 }
 for(const x of [ex-2,endX]) {
  box(root,[4,100,wallHeight],[x,cy,bz+12+wallHeight/2],glass);
  for(const y of [cy-51,cy+51])box(root,[9,8,C.topZ-bz],[x,y,(C.topZ+bz)/2],m.metal);
 }
 box(root,[cellLength-8,92,C.topZ-bz-22],[midX,cy,(C.topZ+bz)/2-1],liquid);
 box(root,[cellLength,98,3],[midX,cy,C.topZ+1],glass);
 // Fill plug and a real liquid meniscus leave the beam below the liquid surface.
 cylinder(root,8,5,[endX-14,cy+30,C.topZ+5],m.black);
 box(root,[cellLength-8,90,.25],[midX,cy,C.topZ-12],glass);
 label('SEALED MEDIUM  /  2-PASS',[Math.min(285,cellLength-15),12],[midX,cy+77,bz+5]);
 for(const y of [cy-62,cy+62]) {
  if(y>cy)cylinder(root,3,C.maxMm+46,[ex+(C.maxMm+6)/2,y,bz+25],m.steel,'x');
  for(const x of [ex+17,ex+C.maxMm+25])box(root,[14,17,28],[x,y,bz+14],m.black);
  for(const x of [ex+G.travel.minMm-14,ex+C.maxMm+14])box(root,[6,15,16],[x,y,bz+25],orange);
  // Two-millimetre elastomer pads meet the carriage exactly at the travel limits.
  for(const x of [ex+G.travel.minMm-10,ex+C.maxMm+10])box(root,[2,15,16],[x,y,bz+25],m.rubber);
 }
 // A lead screw with 20 mm lead; gear housing connects the vertical handwheel.
 const screwLength=L.drive[0]-ex-22;
 cylinder(root,2.6,screwLength,[ex+22+screwLength/2,cy-62,bz+25],m.metal,'x');
 const helix=[];
 for(let i=0;i<=Math.ceil(screwLength*4);i++) {
  const x=screwLength*i/Math.ceil(screwLength*4),a=x/20*Math.PI*2;
  helix.push(new THREE.Vector3(x,3.2*Math.cos(a),3.2*Math.sin(a)));
 }
 const screw=stage.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),Math.ceil(screwLength*2),.55,6,false),m.steel,[ex+22,cy-62,bz+25]);
 box(root,[36,88,34],[L.drive[0],cy-32,bz+22],compact?orange:navy);
 ring(root,19,22,1,[L.drive[0],L.drive[1],L.drive[2]-4.5],m.metal,'z');
 const pathKnob=h.dialKnob(root,L.drive,18);stage.register('path',pathKnob,['turn']);
 label('PATH  CW +',[91,10],[L.drive[0]-30,cy-111,compact?78.8:1.2]);
 label('20 mm / rev',[99,9],[L.drive[0]-30,cy-124,compact?78.8:1.2]);
 const carriage=new THREE.Group();root.add(carriage);
 for(const y of [cy-62,cy+62]) {
  box(carriage,[18,15,14],[0,y,bz+25],m.black);
  box(carriage,[8,8,C.topZ-bz-6],[0,y,(C.topZ+bz)/2+17],compact?orange:navy);
 }
 box(carriage,[18,145,7],[0,cy,C.topZ+17],m.black);
 cylinder(carriage,11,12,[0,cy,C.topZ+26],compact?orange:navy);
 box(carriage,[17,19,4],[0,cy,C.topZ+9],m.metal);
 box(carriage,[14,17,4],[0,cy,C.topZ-5],m.black);
 box(carriage,[22,6,4],[8,cy,C.topZ-9],m.metal);
 box(carriage,[6,6,C.topZ-az-10],[15,cy,(C.topZ+az)/2-5],m.metal);
 box(carriage,[5,37,33],[16,cy,az],m.black);
 for(const [dy,angle] of [[-12,-Math.PI/4],[12,Math.PI/4]]) {
  const mirror=box(carriage,[2,34,27],[0,cy+dy,az],m.steel);mirror.rotation.z=angle;
 }
 const cursor=stage.mat('#b43831',.1,.5);
 box(carriage,[1,20,1],[0,cy-71,bz+20],cursor);
 box(carriage,[5,17,3],[0,cy-64,bz+22],m.black);
 stage.register('carriage',carriage,['pick']);
 const rulerW=C.maxMm+18;
 box(root,[rulerW,28,2],[ex+C.maxMm/2,cy-77,bz+15],m.white);
 const ruler=texture(2600,180,c=>{
  c.fillStyle='#eee8d7';c.fillRect(0,0,2600,180);c.strokeStyle='#1b3541';c.fillStyle='#1b3541';
  c.font='42px sans-serif';c.textAlign='center';
  for(let mm=0;mm<=C.maxMm;mm++) {
   const x=(mm+9)/rulerW*2600,major=mm%20===0;
   c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(x,7);c.lineTo(x,major?78:mm%5===0?55:34);c.stroke();
   if(major)c.fillText(String(mm),x,142);
  }
 });
 panel(root,[rulerW,28],[ex+C.maxMm/2,cy-77,bz+17.2],ruler);
 label('x / mm',[59,10],[ex-32,cy-77,bz+5]);
 for(const [dy,name] of [[-12,'TX'],[12,'RX']]) {
  cylinder(root,4,az-bz-19,[ex-29,cy+dy,(az+bz+1)/2],m.steel);
  cylinder(root,9,39,[ex-25,cy+dy,az],m.black,'x');
  ring(root,5,9,4,[ex-5,cy+dy,az],m.metal,'x');
  cylinder(root,4.8,1,[ex-2.5,cy+dy,az],glass,'x');
  label(name,[19,8],[ex-25,cy+dy,az+10]);
 }
 box(root,[54,65,8],[ex-29,cy,bz+6],m.black);
 label('650 nm',[48,8],[ex-28,cy-43,bz+11]);
 const beamMat=stage.mat('#fd6951');beamMat.emissive.set('#c6250b');beamMat.transparent=true;beamMat.opacity=.65;
 const beams=[-12,12].map(dy=>cylinder(root,.55,1,[ex,cy+dy,az],beamMat,'x'));
 const fold=cylinder(root,.55,24,[ex+state.xMm,cy,az],beamMat,'y');
 for(const beam of [...beams,fold]){beam.castShadow=false;beam.userData.ignoreRay=true;}
 const yellow=stage.mat('#b6974f',.15,.65);
 if(!compact) for(const [x,dy,material] of [[738,-12,yellow],[966,12,m.rubber]]) {
  const socket=h.terminal(root,[x,57,87],material);
  h.cable(root,[socket,[x,222,44],[630,253,25],[ex-73,245,24],[ex-66,cy+dy,az],[ex-46,cy+dy,az]],material,2.4);
 } else {
  for(const dy of [-12,12])h.cable(root,[[ex-45,cy+dy,az],[ex-62,cy+dy,az-13],[ex-63,cy+dy,bz]],m.rubber,1.7);
 }
 dynamic.push(()=>{
  carriage.position.x=ex+state.xMm;
  h.spin(pathKnob,-2*Math.PI*state.winding.path);
  screw.rotation.x=-2*Math.PI*state.winding.path;
  for(const beam of beams){beam.position.x=ex+state.xMm/2;beam.scale.x=state.xMm;beam.visible=state.power;}
  fold.position.x=ex+state.xMm;fold.visible=state.power;
  const startStop=ex+G.travel.minMm-11,endStop=ex+C.maxMm+11;
  clearances={
   frequency_mount_mm:frequency.position.z-3.5-(faceTop+3.5),
   path_gear_cover_mm:pathKnob.position.z-3.5-(bz+39),
   carriage_start_stop_mm:carriage.position.x-9-(startStop+2),
   carriage_end_stop_mm:endStop-2-(carriage.position.x+9),
   reflector_end_wall_mm:endX-2-(carriage.position.x+19)
  };
  maxPenetration=Math.max(maxPenetration,...Object.values(clearances).map(v=>-v),0);
 });

 let maxPenetration=0,lastScreen='',clearances={};
 const baseRender=stage.render;
 function sync() {
  h.spin(frequency,-2*Math.PI*state.winding.frequency);
  lampMat.color.set(state.power?'#78dd92':'#29473b');
  lampMat.emissive.set(state.power?'#18492a':'#000000');
  const r=readDisplay(),key=JSON.stringify(r);
  if(screen&&key!==lastScreen){drawScreen(screen.canvas.getContext('2d'),r);screen.texture.needsUpdate=true;lastScreen=key;}
  dynamic.forEach(f=>f());
 }
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,clearances:{...clearances},
  scope:'mm; rotating knobs versus fixed mounts/covers; carriage bushings versus rail stops; immersed reflector versus end wall. Intentional bearings, fasteners and fixed assembly contacts excluded.'
 };}};
}
