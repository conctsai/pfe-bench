import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,tipHeight} from './electrical-geometry.js';
export {FRONT,meterView,specimenView,massView,calibrationView,driveView} from './electrical-geometry.js';

export function makeElectricalRenderer(canvas,s,renderSize=[2560,1440],read) {
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage);
 const shadowLights=[];
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){
  o.target.position.set(-50,10,95);Object.assign(o.shadow.camera,{left:-550,right:550,top:420,bottom:-420});o.shadow.normalBias=.08;
  // Light-space geometry is unchanged during most temperature sampling frames.
  // Rebuild its shadow map whenever a real moving part or control changes.
  o.shadow.autoUpdate=false;o.shadow.needsUpdate=true;shadowLights.push(o);
 }});
 const metal=stage.mat('#909ba4',.82,.28),insulation=stage.mat('#dfd0a9',0,.95),
  ceramic=stage.mat('#f1ebe0',0,.75),red=stage.mat('#ac4036',.1,.55),blue=stage.mat('#326b85',.15,.55);
 box(root,[860,454,24],[0,0,-12],m.bench);
 // The independent balance carries only the specimen and pre-tared support.
 box(root,[194,126,48],[G.blockX,5,24],m.black);
 for(const x of [-80,80])for(const y of [-46,46])cylinder(root,7,5,[G.blockX+x,5+y,2.5],m.rubber);
 cylinder(root,50,6,[G.blockX,G.blockY,53],m.steel);
 for(let i=0;i<3;i++){
  const a=i*2*Math.PI/3;
  cylinder(root,G.supportR,G.supportLength,[G.blockX+24*Math.cos(a),G.blockY+24*Math.sin(a),60],ceramic);
 }
 const bottom=G.blockBottom+G.blockH-G.boreDepth;
 cylinder(root,G.blockR,G.blockH-G.boreDepth,[G.blockX,G.blockY,(G.blockBottom+bottom)/2],metal);
 const shape=new THREE.Shape();shape.absarc(0,0,G.blockR,0,2*Math.PI,false);
 for(const [x,r]of [[G.heaterX,G.heaterBoreR],[G.probeX,G.probeBoreR]]){
  const hole=new THREE.Path();hole.absarc(x,0,r,0,2*Math.PI,true);shape.holes.push(hole);
 }
 mesh(root,new THREE.ExtrudeGeometry(shape,{depth:G.boreDepth,bevelEnabled:false,curveSegments:80}),metal,[G.blockX,G.blockY,bottom]);
 h.print(root,'X',[11,13],[G.blockX,G.blockY-G.blockR-.08,98],'#ecf0f1','y');
 // A bench-mounted gantry, not the pan, supports both inserts and the jacket.
 for(const dx of [-124,124]){
  cylinder(root,5,252,[G.blockX+dx,95,126],m.steel);
  box(root,[32,30,6],[G.blockX+dx,95,3],m.black);
 }
 box(root,[264,16,12],[G.blockX,95,254],m.black);
 for(const dx of [G.heaterX,G.probeX]){
  box(root,[6,9,123],[G.blockX+dx,78,190],m.steel);
  box(root,[18,23,22],[G.blockX+dx,78,263],m.black);
  cylinder(root,3,8,[G.blockX+dx,78,248],m.metal);
 }
 for(const dy of [-56,56])cylinder(root,2,252,[G.blockX,G.blockY+dy,58],m.steel,'x');
 function halfRing(inner,outer,height,side,z,parent,material) {
  const sh=new THREE.Shape(),a=side>0?-Math.PI/2:Math.PI/2;
  for(let i=0;i<=64;i++){
   const t=a+i*Math.PI/64,x=outer*Math.cos(t),y=outer*Math.sin(t);
   if(i===0)sh.moveTo(x,y);else sh.lineTo(x,y);
  }
  for(let i=64;i>=0;i--){const t=a+i*Math.PI/64;sh.lineTo(inner*Math.cos(t),inner*Math.sin(t));}sh.closePath();
  return mesh(parent,new THREE.ExtrudeGeometry(sh,{depth:height,bevelEnabled:false}),material,[0,0,z]);
 }
 const jackets=[];
 for(const side of [-1,1]){
  const group=new THREE.Group();root.add(group);jackets.push({side,group});
  halfRing(G.jacketInner,G.jacketOuter,G.jacketHeight,side,G.jacketBottom,group,insulation);
  halfRing(G.aperture,G.jacketOuter,G.lidThickness,side,G.lidBottom,group,insulation);
  for(const z of [62,130])halfRing(G.jacketOuter,G.jacketOuter+1,2,side,z,group,m.metal);
  for(const dy of [-56,56])ring(group,2.1,4,9,[side*44,dy,58],m.black,'x');
  h.print(group,'INSULATION',[26,6],[side*31,-G.jacketOuter*.78,105],'#574b37','y');
 }
 const inserts={};
 for(const [id,x,r,length,color]of [['heater',G.heaterX,G.heaterR,G.heaterLength,red],['probe',G.probeX,G.probeR,G.probeLength,blue]]){
  const group=new THREE.Group();root.add(group);inserts[id]=group;
  if(id==='probe'&&s.probeCells){cylinder(group,r,G.probeBulbLength,[0,0,G.probeBulbLength/2],blue);cylinder(group,r,length-G.probeBulbLength,[0,0,(length+G.probeBulbLength)/2],m.steel);}
  else cylinder(group,r,length,[0,0,length/2],m.steel);
  cylinder(group,r+2,7,[0,0,length+3],ceramic);
  box(group,[10,40,G.carriageThickness],[0,20,length],m.black);
  box(group,[14,15,12],[0,40,length],color);
  cylinder(group,4,9,[0,0,length+10],color);
  h.print(group,id==='heater'?'H':'Pt',[8,7],[0,32,length+8],'#f3efdd','y');
 }
 // Instrument cases and native front-face controls.
 box(root,[306,126,168],[174,-83,84],m.black);
 for(const x of [39,309])for(const z of [10,158])stage.bolt(root,[x,-146.6,z],2,'y');
 const meter=texture(1600,840,()=>{});panel(root,[298,158],[174,-146.15,84],meter,'y');
 box(root,[272,70,62],[-208,-119,31],m.black);
 const drives=texture(1300,270,()=>{});panel(root,[264,54],[-208,-154.15,32],drives,'y');
 const knobs={};
 for(const [id,x,y,z,r]of [['voltage',76,-153,22,11],['output',157,-153,22,8],
  ['clock',229,-153,22,8],['resetClock',292,-153,22,8],
  ['heater',-294,-160,18,8],['probe',-208,-160,18,8],['jacket',-122,-160,18,8]]){
  const k=stage.knob(root,[x,y,z],r,'y');register(id,k,['voltage','heater','probe','jacket'].includes(id)?['turn']:['press']);knobs[id]=k;
 }
 // Raised balance indicator clears the lower feed-control console.
 box(root,[14,18,25],[G.blockX,-43,59],m.metal);
 box(root,[184,13,46],[G.blockX,-52,86],m.black);
 const balance=texture(900,208,()=>{});panel(root,[177,38],[G.blockX,-58.65,86],balance,'y');
 const tipSensor=Boolean(s.probeCells),plateZ=tipSensor?230:207,plateH=tipSensor?112:75;
 box(root,[273,7,plateH],[173,7,plateZ],m.white);
 const plateLeg=plateZ-plateH/2+3.5;
 for(const x of [57,289])box(root,[5,12,plateLeg],[x,14,plateLeg/2],m.metal);
 const certificate=tipSensor?texture(1536,650,c=>{
  c.fillStyle='#eee8d6';c.fillRect(0,0,1536,650);c.strokeStyle='#58646b';c.lineWidth=5;c.strokeRect(14,14,1508,622);
  c.textAlign='center';c.fillStyle='#203949';c.font='bold 51px sans-serif';c.fillText('THERMAL / DIMENSIONAL CALIBRATION',768,74);
  c.font='49px monospace';c.fillText('HEATER 12.0 J/K   Pt TOTAL 1.8 J/K',768,153);
  c.font='43px monospace';c.fillText('X: Ø68 × 64 mm   BORES: Ø9.4 / Ø5.6 mm',768,232);
  c.fillText('BLIND DEPTH 54 mm   FREE TOP GAP 8 mm',768,307);
  c.fillText('Pt ACTIVE REGION: 0–4 mm FROM TIP',768,382);
  c.fillText('Pt TIP 0.12 J/K + STEM 1.68 J/K',768,457);
  c.font='36px sans-serif';c.fillText('NET X / support tared · inserts carried by gantry',768,555);
 }):texture(1536,430,c=>{
  c.fillStyle='#eee8d6';c.fillRect(0,0,1536,430);c.strokeStyle='#58646b';c.lineWidth=5;c.strokeRect(14,14,1508,402);
  c.textAlign='center';c.fillStyle='#203949';c.font='bold 58px sans-serif';c.fillText('THERMAL ADDENDA / CALIBRATED',768,82);
  c.font='58px monospace';c.fillText('HEATER  '+G.heaterCapacity.toFixed(1)+' J/K    Pt  '+G.probeCapacity.toFixed(1)+' J/K',768,174);
  c.font='45px sans-serif';c.fillText('Balance: NET X / empty support pre-tared',768,266);
  c.font='39px sans-serif';c.fillText('Inserts + insulation carried by gantry, NOT by pan',768,338);
 });panel(root,[265,plateH-5],[173,3.35,plateZ],certificate,'y');
 // Actual cable geometry follows the moving heads. Flexible cable collisions
 // and their negligible stored heat are outside the lumped model.
 const cables=[];
 const sense=stage.mat('#ab8741',.1,.6);
 for(const [id,dx,color,end,radius]of [['heater',-2,red,[75,-18,181],1.4],['heater',2,m.rubber,[96,-18,181],1.4],
  ['heater',-2.5,sense,[136,-18,181],.65],['heater',2.5,blue,[155,-18,181],.65],['probe',0,blue,[257,-18,181],1.25]]){
  h.terminal(root,[...end.slice(0,2),169],color);
  const tube=h.cable(root,[[0,0,0],[0,1,2],[0,2,3]],color,radius);tube.userData.ignoreRay=true;
  cables.push({id,dx,tube,end,radius});
 }
 let last='',lastMotion='',lastShadow='';
 const ledMaterial=stage.mat('#447953',0,.4);cylinder(root,2.3,1,[157,-147.1,41],ledMaterial,'y');
 function paintMeters(r) {
  if(!meter)return;
  const c=meter.canvas.getContext('2d');c.fillStyle='#20313d';c.fillRect(0,0,1600,840);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#e2e8e5';c.font='37px sans-serif';
  c.fillText('DC CALORIMETRY  /  FOUR-WIRE HEATER TERMINALS',800,38);
  function lcd(x,y,w,h,label,value,unit,font=89) {
   c.fillStyle='#c2d2b4';c.fillRect(x,y,w,h);c.fillStyle='#314336';c.font='31px sans-serif';c.fillText(label,x+w/2,y+27);
   c.font=font+'px monospace';c.fillText(value+' '+unit,x+w/2,y+h*.68,w-20);
  }
  lcd(32,79,748,176,'HEATER VOLTAGE',r.V.toFixed(2),'V');
  lcd(818,79,748,176,'SERIES CURRENT',r.I.toFixed(3),'A');
  lcd(32,282,748,166,tipSensor?'Pt TIP TEMPERATURE':'EMBEDDED Pt TEMPERATURE',r.T.toFixed(2),'°C');
  lcd(818,282,748,166,'ROOM',r.ambient.toFixed(2),'°C');
  lcd(32,477,748,149,s.clockRunning?'STOPWATCH / RUN':'STOPWATCH / STOP',r.t.toFixed(2),'s',76);
  lcd(818,477,748,149,'ENERGIZED TIME / HOLDS AT POWER OFF',r.heatingTime.toFixed(2),'s',76);
  c.fillStyle='#d9e2e2';c.font='34px sans-serif';
  for(const [x,text]of [[272,'SET '+r.voltageSet.toFixed(2)+' V'],[708,r.cutout?'TRIP >110°C':r.output?'OUTPUT ON':'OUTPUT OFF'],[1095,'RUN / STOP'],[1420,'RESET']])c.fillText(text,x,672);
  c.font='21px sans-serif';c.fillText('0–18 V / 1 V per turn',272,824);c.fillText('RESET clears both timers',1260,824);
  meter.texture.needsUpdate=true;
 }
 function paintDrives(r) {
  if(!drives)return;const c=drives.canvas.getContext('2d');c.fillStyle='#253c48';c.fillRect(0,0,1300,270);c.textAlign='center';c.textBaseline='middle';
  ['heater','probe','jacket'].forEach((id,i)=>{
   const x=220+430*i,d=r.drive[id];c.fillStyle='#e8e3d3';c.font='31px sans-serif';c.fillText(['H FEED ↓ / mm','Pt FEED ↓ / mm','JACKET CLOSE / mm'][i],x,25);
   c.fillStyle='#c2d2b4';c.fillRect(x-181,48,362,62);c.fillStyle='#273e34';c.font='39px monospace';c.fillText(d.position.toFixed(1)+' → '+d.target.toFixed(1),x,81);
   c.fillStyle='#bacad1';c.font='24px sans-serif';c.fillText('ACTUAL     COMMAND',x,131);
   c.font='20px sans-serif';c.fillText('MOTOR / 5 mm per turn',x,260);
  });drives.texture.needsUpdate=true;
 }
 function update() {
  const r=read();
  const shadowKey=JSON.stringify([s.drive,s.voltageSet,s.outputOn,s.clockRunning]);
  if(shadowKey!==lastShadow){lastShadow=shadowKey;for(const light of shadowLights)light.shadow.needsUpdate=true;}
  for(const {side,group}of jackets)group.position.set(G.blockX+side*(G.jacketTravel-s.drive.jacket.position),G.blockY,0);
  for(const [id,group]of Object.entries(inserts))group.position.set(G.blockX+(id==='heater'?G.heaterX:G.probeX),G.blockY,tipHeight(id,s.drive[id].position));
  for(const [id,k]of Object.entries(knobs)) {
   const turns=id==='voltage'?s.voltageSet/G.voltagePitch:s.drive[id]?s.drive[id].target/5:id==='output'?(r.output?.25:0):id==='clock'?(s.clockRunning?.25:0):0;
   k.quaternion.copy(k.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-2*Math.PI*turns));
  }
  ledMaterial.color.set(r.output?'#5dda79':'#2c4534');ledMaterial.emissive.set(r.output?'#164a20':'#000000');
  const motion=[s.drive.heater.position,s.drive.probe.position].join('/');
  if(lastMotion!==motion){lastMotion=motion;
   for(const {id,dx,tube,end,radius}of cables){
    const pos=inserts[id].position,length=id==='heater'?G.heaterLength:G.probeLength;
    const points=[[pos.x+dx,pos.y,pos.z+length+14],[pos.x+dx,112,249],[end[0]-35,154,200],[end[0],38,184],end];
    tube.geometry.dispose();tube.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),72,radius,10,false);
   }
  }
  const key=JSON.stringify([r,s.clockRunning]);if(key!==last){last=key;paintMeters(r);paintDrives(r);
   if(balance){const c=balance.canvas.getContext('2d');c.fillStyle='#bfd0b4';c.fillRect(0,0,900,208);c.fillStyle='#293e32';c.textAlign='center';c.textBaseline='middle';c.font='35px sans-serif';c.fillText('NET X   /   EMPTY SUPPORT TARED',450,32);c.font='91px monospace';c.fillText((r.mass*1000).toFixed(1)+' g',450,115);c.font='29px sans-serif';c.fillText('RESOLUTION   0.1 g',450,185);balance.texture.needsUpdate=true;}
  }
 }
 return {...stage,render(view){update();stage.render(view);}};
}
