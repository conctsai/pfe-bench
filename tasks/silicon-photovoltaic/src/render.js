import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
import {meterReading} from './physics.js';

export function makeRenderer(canvas,state,renderSize,read=()=>meterReading(state)) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=layout(state),module=state.variant==='module';
 const teal=stage.mat('#265561',.45,.4),ivory=stage.mat('#e6e4d9',.05,.67);
 const orange=stage.mat('#b66a2c',.25,.44),red=stage.mat('#b23b32',.1,.5);
 const blue=stage.mat('#2c60ad',.18,.45),gold=stage.mat('#beaa6d',.7,.3);
 const displays=[],knobs=[];
 const label=(text,size,pos,color='#243e49')=>h.print(root,text,size,pos,color);
 box(root,G.base.size,G.base.center,m.bench);
 box(root,[1010,550,7],[600,0,-29.5],m.black);
 function enclosure(spec,title,color=teal) {
  const [x,y]=spec.center,[w,d]=spec.size,z=spec.top;
  h.housing(root,[w,d,z-6],[x,y,(z+6)/2],color,9);
  box(root,[w-7,d-7,2],[x,y,z+1],ivory);
  label(title,[w-34,11],[x,y+d/2-19,z+2.2]);
  for(let j=0;j<9;j++)box(root,[8,.6,4],[x-53+j*13,y-d/2-.2,z-25],m.ink);
 }
 if(module) {
  enclosure(L.housing,'PV-40  /  INTEGRATED PHOTOVOLTAIC MODULE',orange);
  box(root,[2,292,.5],[586,18,L.housing.top+2.3],m.metal);
 } else {
  enclosure(L.driver,'LED / LUX CONTROLLER');
  enclosure(L.meter,'KELVIN V / I  +  PASSIVE LOAD');
  h.housing(root,[...L.fixture.size,24],[...L.fixture.center,18],m.black,8);
 }
 function display(pos,w,ht,draw) {
  box(root,[w+9,ht+9,7],[pos[0],pos[1],pos[2]-3.5],m.black);
  box(root,[w+2,ht+2,1],[pos[0],pos[1],pos[2]-.5],m.metal);
  const tex=texture(1200,Math.round(1200*ht/w),()=>{});
  const face=panel(root,[w,ht],[pos[0],pos[1],pos[2]+.1],tex);
  if(face) {face.castShadow=false;displays.push({tex,draw,key:null});}
 }
 function screen(c,title,status) {
  const w=c.canvas.width,ht=c.canvas.height;
  c.fillStyle='#c8dfc1';c.fillRect(0,0,w,ht);
  c.fillStyle='#254639';c.textAlign='left';c.textBaseline='middle';
  c.font=`600 ${ht*.074}px sans-serif`;c.fillText(title,w*.035,ht*.075);
  c.textAlign='right';c.fillText(status,w*.96,ht*.075);
  return {w,ht};
 }
 display(L.screen,module?282:284,105,(c,d)=>{
  const {w,ht}=screen(c,'DC  /  LOAD TERMINALS',d.settled?'STABLE':'SETTLING');
  for(const [i,name,value,unit] of [
   [0,'U_L',d.voltageV===null?'OL':d.voltageV.toFixed(4),'V'],
   [1,'I',d.currentMA===null?'OL':d.currentMA.toFixed(3),'mA'],
   [2,'R_L',d.loadOhm.toFixed(1),'Ω']
  ]) {
   const y=ht*(.265+i*.245);
   c.textAlign='left';c.font=`600 ${ht*.11}px sans-serif`;c.fillText(name,w*.04,y);
   c.font=`600 ${ht*.192}px monospace`;c.textAlign='right';c.fillText(value,w*.76,y,w*.55);
   c.textAlign='left';c.font=`${ht*.11}px sans-serif`;c.fillText(unit,w*.82,y);
  }
  c.font=`${ht*.058}px sans-serif`;c.fillText('RES: 0.0001 V   /   0.001 mA   /   0.1 Ω',w*.04,ht*.94);
 });
 display(L.lightScreen,module?276:166,module?43:70,(c,d)=>{
  const {w,ht}=screen(c,'E  /  COPLANAR REFERENCE',d.lampOn?'LED ON':'LED OFF');
  if(module) {
   c.textAlign='left';c.font=`600 ${ht*.18}px sans-serif`;
   c.fillText(`SET   ${d.luxSet.toFixed(0)} lx`,w*.035,ht*.40);
   c.fillText(`TASK  ${d.requiredLux} lx`,w*.035,ht*.73);
   c.textAlign='right';c.font=`600 ${ht*.42}px monospace`;
   c.fillText(d.lux.toFixed(0).padStart(5,'0'),w*.86,ht*.51,w*.45);
   c.textAlign='left';c.font=`${ht*.18}px sans-serif`;c.fillText('lx',w*.9,ht*.51);
   c.font=`${ht*.095}px sans-serif`;c.fillText('MEASURED E  /  1 lx RES',w*.49,ht*.85);
  } else {
   c.textAlign='right';c.font=`600 ${ht*.35}px monospace`;
   c.fillText(d.lux.toFixed(0).padStart(5,'0'),w*.78,ht*.39,w*.72);
   c.textAlign='left';c.font=`${ht*.16}px sans-serif`;c.fillText('lx',w*.84,ht*.39);
   c.font=`600 ${ht*.135}px sans-serif`;
   c.fillText(`SET   ${d.luxSet.toFixed(0)} lx`,w*.045,ht*.69);
   c.fillText(`TASK  ${d.requiredLux} lx`,w*.045,ht*.89);
  }
 });
 function dial(id,pos,title,pitch) {
  const top=pos[2]-10;
  const t=texture(600,600,c=>{
   c.clearRect(0,0,600,600);c.strokeStyle='#284853';c.fillStyle='#284853';
   // Labels are real units within one revolution, not unexplained 0–9 digits.
   // 200 minor divisions: 0.1 ohm or 10 lx; absolute values are on the LCD.
   for(let i=0;i<200;i++) {
    const a=i*Math.PI/100-Math.PI/2,major=i%20===0;
    const r=major?224:i%10===0?239:250;
    c.lineWidth=major?3:1.2;c.beginPath();
    c.moveTo(300+r*Math.cos(a),300+r*Math.sin(a));
    c.lineTo(300+261*Math.cos(a),300+261*Math.sin(a));c.stroke();
    if(major) {c.font=`${id==='load'?22:17}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
     c.fillText(String(i*pitch/200),300+282*Math.cos(a),300+282*Math.sin(a));}
   }
  });
  const face=panel(root,[80,80],[pos[0],pos[1],top+2.3],t);
  if(face) {face.material.transparent=true;face.castShadow=false;}
  ring(root,24,27,2,[pos[0],pos[1],top+4],m.metal,'z');
  const k=h.dialKnob(root,pos,G.knob.radius);
  stage.register(id,k,['turn']);knobs.push({id,k,top,pitch});
  label(title,[115,8],[pos[0],pos[1]-(module?49:52),top+2.4]);
 }
 dial('load',L.load,'LOAD  /  20 Ω per rev',G.loadPitch);
 dial('lamp',L.lamp,'LIGHT  /  2000 lx per rev',G.luxPitch);
 if(!module) {
  label('0 … 240 Ω  /  0.1 Ω STEP',[125,7],[L.load[0],L.load[1]-64,L.meter.top+2.4]);
  label('0 … 20000 lx',[115,7],[L.lamp[0],L.lamp[1]-65,L.driver.top+2.4]);
 }
 const [px,py,pz]=L.power;
 cylinder(root,12,3,[px,py,pz-3],m.metal);
 const power=cylinder(root,9,5,[px,py,pz+1],m.black);
 stage.register('power',power,['press']);
 label('LED ON / OFF',[58,8],[px,py-24,pz-4.6]);
 const indicator=stage.mat('#284e34',.05,.38);
 cylinder(root,3,1,[px+17,py,pz-3.8],indicator);

 const plateSize=module?[270,55]:[380,78];
 box(root,[...plateSize,.8],[L.plate[0],L.plate[1],L.plate[2]-.5],m.metal);
 const plate=texture(1600,Math.round(1600*plateSize[1]/plateSize[0]),c=>{
  c.fillStyle='#e1e2dc';c.fillRect(0,0,c.canvas.width,c.canvas.height);
  c.strokeStyle='#55676b';c.lineWidth=4;c.strokeRect(7,7,c.canvas.width-14,c.canvas.height-14);
  c.fillStyle='#233d48';c.textAlign='left';c.textBaseline='middle';
  const lines=[`SILICON PHOTOVOLTAIC   /   ${state.variant.toUpperCase()}`,
   `WORK ORDER:  E = ${state.requiredLux} lx`,
   'Si: 40 × 40 mm   /   25.0 °C   /   COPLANAR E REFERENCE',
   'LED CAL: 120 lm/W   /   FIXED SPECTRUM',
   'R_L: 0–240 Ω, 0.1 Ω step   /   LIGHT: 0–20000 lx'];
  lines.forEach((s,i)=>{c.font=`${i<2?'600 ':''}${i<2?42:35}px sans-serif`;
   c.fillText(s,28,(.11+i*.19)*c.canvas.height,c.canvas.width-56);});
 });
 const plateFace=panel(root,plateSize,L.plate,plate);
 if(plateFace)plateFace.castShadow=false;

 // Fixed optical/mechanical assembly: actual active area is 40 × 40 mm.
 const [fx,fy,fz]=L.cell,baseZ=module?L.housing.top+2:L.fixture.top;
 const silicon=stage.mat('#102f61',.55,.23);
 const ceramic=stage.mat('#d6d3be',.05,.55);
 box(root,[114,88,8],[fx,fy,baseZ+4],m.black);
 const finHeight=fz-baseZ-16;
 for(let j=-5;j<=5;j++)box(root,[3,82,finHeight],[fx+j*10,fy,baseZ+8+finHeight/2],m.metal);
 box(root,[114,88,3],[fx,fy,fz-6.5],m.metal);
 box(root,[58,58,4],[fx,fy,fz-3],ceramic);
 const silver=stage.mat('#c8d6df',.65,.31),size=G.cellSizeMM;
 // Real rear metallization and an exposed positive tab, insulated by ceramic.
 box(root,[size,size,.08],[fx,fy,fz-.96],ceramic);
 box(root,[size,size,.12],[fx,fy,fz-.86],gold);
 box(root,[9,7,.16],[fx-23.5,fy,fz-.88],gold);
 box(root,[size,size,.8],[fx,fy,fz-.4],silicon);
 for(let j=-9;j<=9;j++)box(root,[size,.14,.06],[fx,fy+j*G.fingerPitchMM,fz+.03],silver);
 for(const x of [-G.busbarOffsetMM,G.busbarOffsetMM])
  box(root,[.9,size,.08],[fx+x,fy,fz+.07],silver);
 // Both busbars are the same front electrode, joined at the ribbon takeoff.
 box(root,[21,.9,.10],[fx,fy+19,fz+.09],silver);
 const glass=stage.mat('#90b7d7',.08,.23);glass.transparent=true;glass.opacity=.10;glass.depthWrite=false;
 box(root,[42,42,.45],[fx,fy,fz+.4],glass);
 for(const dx of [-45,45])for(const dy of [-32,32])stage.bolt(root,[fx+dx,fy+dy,fz-4.6],2.4);
 label('Si  /  40 × 40 mm',[90,8],[fx,fy-34,fz-4.8]);
 label('THERMOSTATED  25.0 °C',[120,7],[fx,fy-61,baseZ+.2],module?'#243e49':'#c5d7dd');
 // Calibrated illuminance/radiant reference: photodiode under a cosine diffuser.
 // Its exposed reference plane is the active Si plane, not the housing top.
 const probeX=fx+G.probe.offsetX,probeR=G.probe.diffuserRadius;
 cylinder(root,9,fz-baseZ-9,[probeX,fy,baseZ+(fz-baseZ-9)/2],m.black);
 ring(root,10,14,9,[probeX,fy,fz-4.8],m.black,'z');
 cylinder(root,10,1,[probeX,fy,fz-5],ceramic);
 box(root,[7,7,.7],[probeX,fy,fz-4.1],silicon);
 cylinder(root,probeR,1,[probeX,fy,fz-.5],m.white);
 ring(root,probeR+.1,12.8,1,[probeX,fy,fz-.5],m.metal,'z');
 ring(root,13.5,14.3,1.3,[probeX,fy,fz-3],blue,'z');
 cylinder(root,3.5,9,[probeX+15,fy,fz-6],m.rubber,'x');
 label('E REF / lx',[49,7],[probeX,fy-24,baseZ+.2],module?'#243e49':'#c5d7dd');

 const [lx,ly,lz]=L.lampHead;
 const head=new THREE.Group();head.position.set(lx,ly,lz);
 const direction=new THREE.Vector3(fx-lx,fy-ly,fz-lz).normalize();
 head.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction);root.add(head);
 const glow=stage.mat('#e5c872',.0,.56);
 const window=stage.mat('#d6e2e1',.02,.5);
 window.transparent=true;window.opacity=.18;window.depthWrite=false;
 function led(x,y,z,width=5.5) {
  // Ceramic package, bond pads and phosphor-covered die are separate solids.
  box(head,[width,width,.8],[x,y,z],m.white);
  for(const sign of [-1,1])box(head,[.65,3,.18],[x+sign*(width/2+.2),y,z-.2],gold);
  box(head,[width*.56,width*.56,.22],[x,y,z+.51],glow);
 }
 if(module) {
  // Flat LED integrating head on a rigid twin-post bridge.
  box(head,[112,80,23],[0,0,0],m.black);
  box(head,[92,60,1.2],[0,0,12.1],ivory);
  for(const y of [-21,-7,7,21])for(const x of [-35,-21,-7,7,21,35])led(x,y,13.2);
  box(head,[92,60,.6],[0,0,G.emitterZ.module-.3],window);
  for(const sign of [-1,1]) {
   box(head,[6,72,3],[sign*49,0,13.9],m.metal);
   box(head,[92,6,3],[0,sign*33,13.9],m.metal);
  }
  for(const x of [-49,49])for(const y of [-33,33])stage.bolt(head,[x,y,15.6],2);
  for(let j=-5;j<=5;j++)box(head,[4,76,9],[j*9,0,-16],m.metal);
  for(const sign of [-1,1]) {
   const x=fx+sign*74,y=fy+106,top=lz+9;
   cylinder(root,15,4,[x,y,baseZ+2],m.metal);
   cylinder(root,5,top-baseZ-4,[x,y,(top+baseZ+4)/2],m.steel);
   cylinder(root,9,16,[x,y,top-8],m.black);
  }
  box(root,[164,16,14],[fx,fy+106,lz+4],m.metal);
  box(root,[16,43,14],[fx,ly+20,lz+4],m.black);
  label('FIXED LED ARRAY',[140,9],[fx,fy+154,baseZ+.3]);
 } else {
  // Finned cylindrical illuminator; the tripod collar is mechanically locked.
  cylinder(head,39,54,[0,0,0],m.black);
  for(let j=-4;j<=3;j++)cylinder(head,43,2,[0,0,j*6],m.metal);
  ring(head,35.7,44,5,[0,0,28.5],m.black,'z');
  cylinder(head,35.5,1.2,[0,0,27.6],ivory);
  led(0,0,28.7,7);
  for(let i=0;i<8;i++) {
   const a=i*Math.PI/4;led(22*Math.cos(a),22*Math.sin(a),28.7,7);
  }
  cylinder(head,35.5,.6,[0,0,G.emitterZ.bench-.3],window);
  ring(head,35.7,40,1.5,[0,0,31],m.metal,'z');
  for(let i=0;i<4;i++) {
   const a=(i+.5)*Math.PI/2;stage.bolt(head,[41*Math.cos(a),41*Math.sin(a),31.2],1.8);
  }
  const postY=fy+112,top=lz+26;
  cylinder(root,22,5,[fx,postY,baseZ+2.5],m.metal);
  cylinder(root,6,top-baseZ-5,[fx,postY,(top+baseZ+5)/2],m.steel);
  cylinder(root,12,20,[fx,postY,lz-45],m.black);
  stage.knob(root,[fx+18,postY,lz-45],8,'x');
  box(root,[14,56,13],[fx,ly+30,lz+16],m.black);
  label('FLAT-FIELD LED',[143,9],[fx,fy+91,baseZ+.2],'#ccdbdf');
 }
 // Both assemblies have ~150 mm working distance. The calibrated flat field
 // covers the entire cell AND the probe at x=77 mm, not just the silicon.
 const spot=new THREE.SpotLight('#fff4d5',0,600,G.beamHalfAngleRad,.05,0);
 spot.position.copy(head.position).addScaledVector(direction,G.emitterZ[state.variant]);
 spot.target.position.set(fx,fy,fz);stage.scene.add(spot,spot.target);
 function updateOptics() {
  const fraction=Math.min(1,state.illuminanceLux/G.luxMax);
  glow.emissive.set('#fff0ba');glow.emissiveIntensity=fraction*1.3;
  spot.intensity=fraction*2;
 }
 // Prewired two-terminal cell and Kelvin sensing inside the passive bank.
 const plus=h.terminal(root,[fx-44,fy,fz-4.8],red);
 const minus=h.terminal(root,[fx+44,fy,fz-4.8],m.black);
 label('+ REAR',[29,7],[fx-43,fy-18,fz-4.7]);
 label('− GRID',[29,7],[fx+43,fy-18,fz-4.7]);
 // Separate front and rear takeoffs, never two opposite-polarity front busbars.
 h.cable(root,[[fx-27,fy,fz-.8],[fx-32,fy,fz+2],plus],gold,.65);
 h.cable(root,[[fx+10,fy+19,fz+.15],[fx+25,fy+19,fz+2],minus],silver,.65);
 const lampBack=new THREE.Vector3(0,0,module?-15:-27)
  .applyQuaternion(head.quaternion).add(head.position).toArray();
 const probeOut=[probeX+19.5,fy,fz-6];
 if(module) {
  const input=h.terminal(root,[606,79,93.2],red);
  const ret=h.terminal(root,[606,22,93.2],m.black);
  label('Si +',[30,7],[600,100,93.3]);label('Si −',[30,7],[600,44,93.3]);
  h.cable(root,[plus,[fx-70,fy-47,fz+12],[536,-71,118],[565,92,123],input],red,2);
  h.cable(root,[minus,[fx+49,fy-36,fz+12],[530,-43,123],[566,9,118],ret],m.rubber,2);
  cylinder(root,7,3,[545,36,94.5],blue);
  h.cable(root,[probeOut,[531,10,109],[545,36,99],[545,36,96]],blue,1.4);
  label('E REF',[38,6],[546,54,93.3]);
  cylinder(root,7,3,[515,122,94.5],m.black);
  h.cable(root,[lampBack,[fx+73,fy+105,lz+18],
   [fx+80,fy+106,125],[515,122,96]],m.rubber,2);
  label('Si+ → A → R_L → Si−    /    U_L across R_L',[275,10],[765,-5,93.3]);
  for(const x of [302,889]) {
   for(const dx of [-24,24])box(root,[14,5,19],[x+dx,-166.5,43],m.black);
   h.cable(root,[[x-24,-170,43],[x-21,-188,43],
    [x+21,-188,43],[x+24,-170,43]],m.rubber,4);
  }
  h.print(root,'PV-40    /    INTEGRATED MODULE',[340,16],[594,-165.4,44],'#f4e5cd','y');
 } else {
  const input=h.terminal(root,[957,-37,108.2],red);
  const ret=h.terminal(root,[1006,-37,108.2],m.black);
  label('CELL +',[40,7],[957,-19,108.3]);label('CELL −',[40,7],[1006,-19,108.3]);
  label('U_L across R_L',[111,9],[978,-80,108.3]);
  label('PASSIVE RELAY BANK',[111,7],[978,-96,108.3]);
  h.cable(root,[plus,[491,-59,64],[663,-141,35],
   [972,-139,135],[971,-75,133],input],red,2.2);
  h.cable(root,[minus,[644,-55,68],[658,-148,35],[810,-162,27],
   [1060,-148,32],[1048,-108,126],ret],m.rubber,2.2);
  for(const y of [56,120]) {
   cylinder(root,7,4,[387,y,60],m.black,'x');
   cylinder(root,4,3,[390,y,60],m.metal,'x');
  }
  h.cable(root,[lampBack,[fx+12,fy+116,lz+22],
   [fx+12,fy+117,baseZ+12],[502,190,27],[411,183,34],[392,120,60]],m.rubber,2);
  h.cable(root,[probeOut,[fx+95,fy+44,fz-7],[fx+97,182,42],
   [423,183,31],[407,69,61],[392,56,60]],blue,1.45);
  h.print(root,'LED',[27,8],[389.2,120,78],'#dbe8e5','x');
  h.print(root,'PROBE',[39,8],[389.2,56,78],'#dbe8e5','x');
 }
 // Fixed wiring has no draggable ends or hidden auto-connect operations.

 let maxPenetration=0;
 function sync() {
  const d=read();updateOptics(d);
  for(const {id,k,top,pitch} of knobs) {
   h.spin(k,Math.PI/2-2*Math.PI*(id==='load'?d.loadOhm:d.luxSet)/pitch);
   maxPenetration=Math.max(maxPenetration,top+G.knob.ringTop-(k.position.z-3.5),0);
  }
  indicator.color.set(d.lampOn?'#66d18b':'#284e34');
  indicator.emissive.set(d.lampOn?'#154b24':'#000000');
  const key=JSON.stringify(d);
  for(const display of displays)if(display.key!==key) {
   display.draw(display.tex.canvas.getContext('2d'),d);
   display.tex.texture.needsUpdate=true;display.key=key;
  }
 }
 const baseRender=stage.render;sync();
 return {...stage,render(v){sync();baseRender(v);},audit(){return {
  max_recorded_penetration:maxPenetration,
  scope:'mm; full rotary-knob envelope vs faceplate and mounting ring. Fixed manufactured joints and electrical contacts are excluded.',
  load_stop_ohm:[G.loadMin,G.loadMax],light_stop_lx:[G.luxMin,G.luxMax]
 };}};
}
