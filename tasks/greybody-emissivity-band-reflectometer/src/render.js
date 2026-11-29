import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, layoutFor} from './geometry.js';

export const meterView = s => structuredClone(layoutFor(s).meterView);
export const heaterView = s => structuredClone(layoutFor(s).heaterView);
export const sourceView = s => structuredClone(layoutFor(s).sourceView);
export const geometryView = s => structuredClone(layoutFor(s).geometryView);

export function makeRenderer(canvas, state, renderSize, readDisplay) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials:m, box, cylinder, ring, texture, panel} = stage;
 const h = hardware(stage), L = layoutFor(state), integrated = state.variant === 'module';
 const cream = stage.mat('#e4deca', .18, .58);
 const teal = stage.mat(integrated ? '#214957' : '#4b5e50', .45, .38);
 const copper = stage.mat('#b97844', .75, .3);
 const red = stage.mat('#a54430', .22, .52);
 const displays = [], knobs = {}, lamps = {};
 const print = (text, size, pos, color = '#283c40', parent = root, axis = 'z') =>
  h.print(parent, text, size, pos, color, axis);

 box(root, G.bench.size, G.bench.center, m.bench);
 box(root, [1070,12,28], [570,339,-9], teal);
 for (const x of [65,1075]) box(root, [22,566,12], [x,32,-29], m.rubber);
 function enclosure(spec, title) {
  const [x,y,z] = spec.center, [w,d,height] = spec.size, top = z + height/2;
  h.housing(root, spec.size, spec.center, teal, 9);
  box(root, [w-6,d-6,2], [x,y,top+1], cream);
  print(title, [w-26,10], [x,y+d/2-16,top+2.2]);
  for (let j=0;j<8;j++) box(root, [1,10,3], [x+w/2+.15,y-43+j*13,top-20], m.ink);
 }
 if (integrated) enclosure(L.housing, 'GR-2  /  ROTARY THERMAL COMPARATOR  /  module');
 else {
  enclosure(L.heater, 'DUAL OVEN  /  bench');
  enclosure(L.meter, 'GR-1  THERMAL RADIOMETER');
  h.housing(root, L.sourceBase.size, L.sourceBase.center, teal, 6);
 }

 function display(spec, draw) {
  const [x,y,z] = spec.center, [w,hgt] = spec.size;
  box(root, [w+8,hgt+8,4], [x,y,z-1], m.black);
  box(root, [w+2,hgt+2,1], [x,y,z+1.2], m.metal);
  const tex = texture(1024, Math.round(1024*hgt/w), () => {});
  const face = panel(root, [w,hgt], [x,y,z+1.8], tex);
  if (face) face.castShadow = false;
  if (tex) displays.push({tex, draw, last:null});
 }
 function screen(c, title) {
  const w=c.canvas.width, ht=c.canvas.height;
  c.fillStyle='#152f32'; c.fillRect(0,0,w,ht);
  c.strokeStyle='#567f76'; c.lineWidth=3; c.strokeRect(9,9,w-18,ht-18);
  c.fillStyle='#b2d7bc'; c.textBaseline='middle'; c.textAlign='left';
  c.font=`600 ${ht*.102}px sans-serif`; c.fillText(title,w*.045,ht*.11);
  return {w,ht};
 }
 display(L.heaterFace, (c,r) => {
  const {w,ht}=screen(c,'CONTACT TEMPERATURES / °C');
  c.fillStyle='#e0edc9'; c.font=`600 ${ht*.216}px monospace`;
  c.fillText('BB  '+r.blackC.toFixed(1),w*.045,ht*.32);
  c.fillText('S   '+r.sampleC.toFixed(1),w*.045,ht*.56);
  c.font=`${ht*.108}px monospace`; c.fillStyle='#b2d7bc';
  c.fillText('SET '+r.setpointC.toFixed(1)+' °C',w*.045,ht*.77);
  c.font=`${ht*.093}px sans-serif`;
  c.fillText('AMB '+r.ambientC.toFixed(1)+' °C   '+(!r.heater?'HEAT OFF':r.stable?'READY':'WARMING'),w*.045,ht*.92);
 });
 display(L.meterFace, (c,r) => {
  const {w,ht}=screen(c,'THERMOPILE  /  mV');
  c.fillStyle='#f5dda0'; c.font=`600 ${ht*.35}px monospace`;
  c.fillText(r.overload?'OL':(r.signalMV>=0?'+':'')+r.signalMV.toFixed(2),w*.06,ht*.39);
  c.fillStyle='#b2d7bc'; c.font=`600 ${ht*.115}px sans-serif`;
  c.fillText('PORT '+r.source+'   '+(r.shutterOpen?'OPEN':'DARK'),w*.045,ht*.65);
  c.font=`${ht*.135}px monospace`;
  c.fillText('d = '+r.distanceMM.toFixed(0)+' mm',w*.045,ht*.82);
  c.font=`${ht*.07}px sans-serif`;
  c.fillText('±199.99 mV    RES 0.01 mV    BATTERY READOUT',w*.045,ht*.951);
 });
 function button(id, title, color) {
  const p=L.controls[id], group=new THREE.Group(); group.position.set(...p); root.add(group);
  cylinder(group,15,2,[0,0,-4],m.metal);
  cylinder(group,12,6,[0,0,0],color);
  stage.register(id,group,['press']);
  print(title,[62,8],[p[0],p[1]-24,p[2]-6]);
  const lm=stage.mat('#304538',.1,.5); lamps[id]=lm;
  cylinder(root,2.6,1.4,[p[0]+21,p[1]+5,p[2]-4],lm);
 }
 button('power','HEAT',red);
 button('source','BB / SAMPLE',teal);
 button('shutter','SHUTTER',m.black);
 function dial(id, title, pitchText, divisions) {
  const p=L.controls[id];
  cylinder(root,24,2,[p[0],p[1],p[2]-6],m.metal);
  const scale=texture(512,512,c=>{
   c.clearRect(0,0,512,512); c.strokeStyle='#354a4b'; c.fillStyle='#354a4b';
   for(let i=0;i<divisions;i++) {
    const a=i/divisions*Math.PI*2-Math.PI/2, major=i%(divisions/10)===0;
    c.lineWidth=major?3:1.5; c.beginPath();
    c.moveTo(256+(major?184:198)*Math.cos(a),256+(major?184:198)*Math.sin(a));
    c.lineTo(256+216*Math.cos(a),256+216*Math.sin(a)); c.stroke();
   }
  });
  const face=panel(root,[70,70],[p[0],p[1],p[2]-7.8],scale);
  if(face) {face.material.transparent=true; face.userData.ignoreRay=true; face.castShadow=false;}
  knobs[id]=h.dialKnob(root,p,20); stage.register(id,knobs[id],['turn']);
  print(title,[65,8],[p[0],p[1]-37,p[2]-8]);
  print(pitchText,[84,7],[p[0],p[1]-48,p[2]-8]);
 }
 dial('temperature','SET / °C','10 °C / rev',100);
 dial('distance','DISTANCE','20 mm / rev',20);

 // Twin radiators: equal 44 mm exit ports, not emissivity-colored light sources.
 const sourceAssembly=new THREE.Group(); root.add(sourceAssembly);
 const cavity=stage.mat('#080d0b',0,.98); cavity.side=THREE.DoubleSide;
 const grey=stage.mat('#62675e',.12,.83);
 function radiator(y, black) {
  const g=new THREE.Group(); g.position.y=y; sourceAssembly.add(g);
  ring(g,22,36,78,[-41,0,0],copper,'x');
  cylinder(g,36,6,[-83,0,0],m.black,'x');
  for(let i=0;i<6;i++) ring(g,31,42,3,[-10-i*12,0,0],m.metal,'x');
  ring(g,22,34,4,[-2,0,0],cream,'x');
  ring(g,33,38,3,[-3,0,0],copper,'x');
  if(black) {
   const cone=new THREE.ConeGeometry(22,35,64,1,true);
   cone.rotateZ(Math.PI/2);
   stage.mesh(g,cone,cavity,[-24.5,0,0]);
   ring(g,21.99,22.4,7,[-3.5,0,0],cavity,'x');
  } else cylinder(g,22,2,[-1,0,0],grey,'x');
  // Rotary tags fit entirely within the drum's radial clearance envelope.
  const tagWidth=integrated?52:86, tagZ=integrated?50:54;
  box(g,[2,tagWidth,integrated?14:18],[0,0,tagZ],cream);
  print(black?'BB  ε = 0.995':'S  GREYBODY',[tagWidth-5,integrated?8:10],
   [1.1,0,tagZ],'#293c3c',g,'x');
  print('Ø44 mm',[50,7],[1.2,0,-30],'#293c3c',g,'x');
  for(const a of [45,135,225,315]) {
   const q=a*Math.PI/180;
   stage.bolt(g,[.8,29*Math.cos(q),29*Math.sin(q)],2,'x');
  }
 }
 if(integrated) {
  const centerY=L.axisY-L.sourceSpacing/2;
  sourceAssembly.position.set(L.sourceFaceX,centerY,L.axisZ);
  cylinder(sourceAssembly,103,6,[-77,0,0],teal,'x');
  radiator(L.sourceSpacing/2,true); radiator(-L.sourceSpacing/2,false);
  // Stationary insulated drum with a real open circular front.
  ring(root,106,115,86,[L.sourceFaceX-40,centerY,L.axisZ],cream,'x');
  ring(root,105.5,117,4,[L.sourceFaceX+5,centerY,L.axisZ],copper,'x');
  cylinder(root,38,30,[L.sourceFaceX-98,centerY,L.axisZ],teal,'x');
  box(root,[105,96,14],[L.sourceFaceX-63,centerY,96],teal);
  for(const y of [centerY-38,centerY+38])
   box(root,[50,12,68],[L.sourceFaceX-85,y,137],m.metal);
  print('180° SOURCE TURRET',[151,10],[353,205,84]);
 } else {
  sourceAssembly.position.set(L.sourceFaceX,L.axisY,L.axisZ);
  radiator(0,true); radiator(L.sourceSpacing,false);
  // Elevated cross-slide; it clears the controller even at the SAMPLE detent.
  box(sourceAssembly,[102,L.sourceSpacing+78,10],[-36,L.sourceSpacing/2,-52],teal);
  for(const y of [0,L.sourceSpacing]) cylinder(sourceAssembly,8,6,[-41,y,-44],m.metal);
  for(const x of [L.sourceFaceX-8,L.sourceFaceX+18]) {
   cylinder(root,4,330,[x,88,115],m.steel,'y');
   for(const y of [3,229]) {
    cylinder(root,7,59,[x,y,81],m.metal);
    box(root,[20,23,12],[x,y,110],teal);
   }
  }
  print('TWIN OVEN / TRANSLATION',[162,9],[323,250,49]);
 }
 // Physical reference plate, readable by the camera; no specimen target is engraved.
 const plate=texture(1024,224,c=>{
  c.fillStyle='#d7c49b'; c.fillRect(0,0,1024,224);
  c.strokeStyle='#66583e'; c.lineWidth=5; c.strokeRect(7,7,1010,210);
  c.fillStyle='#293c3c'; c.textAlign='center'; c.textBaseline='middle';
  c.font='600 37px sans-serif'; c.fillText('GREYBODY EMISSIVITY  /  '+state.variant,512,39);
  c.font='31px sans-serif'; c.fillText('εBB = 0.995   ·   BOTH PORTS Ø44 mm   ·   40–220 °C',512,89);
  c.fillText('εS = 0.995 × (US − U0) / (UBB − U0)    at equal T, d',512,137);
  c.font='28px sans-serif'; c.fillText('σ = 5.670374419 × 10⁻⁸ W m⁻² K⁻⁴   ·   tolerance ±0.015',512,184);
 });
 box(root,[348,78,2],[590,-234,1],copper);
 panel(root,[344,75],[590,-234,2.1],plate);

 // One differential receiver on a motor-driven, millimetre-calibrated rail.
 const railLength=L.rail.endX-L.rail.startX, railMid=(L.rail.startX+L.rail.endX)/2;
 const rz=L.rail.centerZ;
 box(root,[railLength+28,82,16],[railMid,L.axisY,rz-6],teal);
 for(const y of [L.axisY-23,L.axisY+23]) {
  cylinder(root,5,railLength,[railMid,y,rz+7],m.steel,'x');
  for(const x of [L.rail.startX,L.rail.endX]) box(root,[12,18,18],[x,y,rz+3],m.metal);
 }
 cylinder(root,3,railLength,[railMid,L.axisY,rz+9],m.metal,'x');
 cylinder(root,16,35,[L.rail.endX+22,L.axisY,rz+10],teal,'x');
 const ruler=texture(1280,160,c=>{
  c.fillStyle='#e4e8df'; c.fillRect(0,0,1280,160);
  c.fillStyle='#273e40'; c.strokeStyle='#273e40'; c.textBaseline='middle'; c.textAlign='center';
  for(let d=120;d<=320;d+=5) {
   const x=(d-110)/220*1280, major=d%20===0;
   c.lineWidth=major?3:1.5; c.beginPath(); c.moveTo(x,6);
   c.lineTo(x,major?65:35); c.stroke();
   if(major) {c.font='42px sans-serif';c.fillText(String(d),x,111);}
  }
 });
 const rulerZ=rz+4;
 box(root,[220,25,2],[L.sourceFaceX+220,L.axisY-48,rulerZ-1.1],m.metal);
 panel(root,[220,25],[L.sourceFaceX+220,L.axisY-48,rulerZ],ruler);
 print('APERTURE → SENSOR   d / mm',[235,10],[railMid,L.axisY-70,rz-1]);
 const detector=new THREE.Group(); root.add(detector);
 box(detector,[72,65,12],[20,0,rz+15-L.axisZ],teal);
 const postBottom=rz+21, postTop=L.axisZ-27;
 cylinder(detector,8,postTop-postBottom,[26,0,(postTop+postBottom)/2-L.axisZ],m.metal);
 ring(detector,3.3,27,64,[32,0,0],teal,'x');
 ring(detector,3.3,25,5,[2.5,0,0],m.metal,'x');
 ring(detector,25,28,4,[7,0,0],copper,'x');
 cylinder(detector,27,5,[66.5,0,0],m.black,'x');
 cylinder(detector,Math.sqrt(G.receiverAreaMM2/Math.PI),.1,[.05,0,0],cavity,'x');
 // A real field tube rejects the other hot source without clipping the selected disk.
 // Its front is 60 mm before the active receiver, leaving room for the rear shutter.
 ring(detector,G.collimatorRadiusMM,18,G.collimatorLengthMM-12,
  [-(G.collimatorLengthMM+12)/2,0,0],m.rubber,'x');
 ring(detector,17,20,4,[-G.collimatorLengthMM+3,0,0],copper,'x');
 box(detector,[38,10,8],[-19,0,-38],m.metal);
 box(detector,[10,10,15],[0,0,-31.5],m.metal);
 cylinder(detector,4,16,[-33,0,-26],m.metal);
 print('FIELD STOP Ø28',[46,6],[-35,0,18.4],'#d4e3dd',detector);
 print('THERMOPILE',[65,9],[33,-.1,28],'#d4e3dd',detector);
 box(detector,[1.2,17,2],[0,-48,rulerZ+2-L.axisZ],red);
 // The shutter is at ambient temperature; it covers the actual entrance aperture.
 box(detector,[10,100,8],[-10,29,-38],m.metal);
 const shutter=new THREE.Group(); detector.add(shutter);
 cylinder(shutter,29,1.8,[-10,0,0],cream,'x');
 ring(shutter,27,30,2,[-10,0,0],copper,'x');
 box(shutter,[5,5,10],[-10,0,-34],m.metal);
 print('Ta / DARK',[41,9],[-11,0,0],'#283c40',shutter,'x');
 const terminal=h.terminal(root,integrated?[846,153,84]:[985,1,111],teal);
 let lastDistance=null, cable=null;
 if(!integrated) {
  h.cable(root,[[282,-40,64],[272,-9,70],[280,20,60],[313,28,52]],m.rubber,3);
  h.cable(root,[[292,-40,66],[282,-4,73],[290,30,64],[325,30,52]],red,1.8);
 }
 const mechanicalSync = () => {
  if(integrated) sourceAssembly.rotation.x=state.source==='SAMPLE'?Math.PI:0;
  else sourceAssembly.position.y=L.axisY-(state.source==='SAMPLE'?L.sourceSpacing:0);
  detector.position.set(L.sourceFaceX+state.distanceMM,L.axisY,L.axisZ);
  shutter.position.y=state.shutterOpen?70:0;
  if(lastDistance!==state.distanceMM) {
   const x=detector.position.x;
   const points=[[x+69,L.axisY,L.axisZ],[x+95,L.axisY+30,L.axisZ-16],
    [terminal[0]-18,L.axisY+45,integrated?109:57],terminal];
   if(!cable) cable=h.cable(root,points,m.rubber,2.1);
   else {
    cable.geometry.dispose();
    cable.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),64,2.1,12,false);
   }
   lastDistance=state.distanceMM;
  }
 };
 function sync() {
  const r=readDisplay(), key=JSON.stringify(r);
  for (const d of displays) if (d.last!==key) {
   d.draw(d.tex.canvas.getContext('2d'),r); d.tex.texture.needsUpdate=true; d.last=key;
  }
  h.spin(knobs.temperature,Math.PI/2-2*Math.PI*state.winding.temperature);
  h.spin(knobs.distance,Math.PI/2-2*Math.PI*state.winding.distance);
  for(const [id,on] of Object.entries({power:r.heater,source:r.source==='SAMPLE',shutter:r.shutterOpen})) {
   lamps[id].color.set(on?'#83c595':'#294536');
   lamps[id].emissive.set(on?'#173829':'#000000');
  }
  mechanicalSync();
 }
 const portGroups=sourceAssembly.children.filter(o=>o.isGroup);
 let maxRecordedPenetration=0;
 function geometryAudit() {
  root.updateWorldMatrix(true,true);
  const aperture=portGroups[state.source==='BB'?0:1].getWorldPosition(new THREE.Vector3());
  const receiver=detector.getWorldPosition(new THREE.Vector3());
  const actualDistance=receiver.x-aperture.x;
  const clearances={
   railNear:receiver.x-16-L.rail.startX,
   railFar:L.rail.endX-receiver.x-56,
   temperatureKnob:knobs.temperature.position.z-3.5-(L.controls.temperature[2]-5),
   distanceKnob:knobs.distance.position.z-3.5-(L.controls.distance[2]-5)
  };
  if(integrated) clearances.rotor=105.5-Math.max(L.sourceSpacing/2+42,
   Math.hypot(L.sourceSpacing/2+26,57));
  maxRecordedPenetration=Math.max(maxRecordedPenetration,0,...Object.values(clearances).map(x=>-x));
  const receiverR=Math.sqrt(G.receiverAreaMM2/Math.PI), f=G.collimatorLengthMM/actualDistance;
  return {
   units:'mm', variant:state.variant, apertureCenter:aperture.toArray(), receiverCenter:receiver.toArray(),
   renderedDistanceMM:actualDistance, displayedDistanceMM:readDisplay().distanceMM,
   axisErrorMM:Math.hypot(receiver.y-aperture.y,receiver.z-aperture.z),
   controllerStops:[G.distanceMinMM,G.distanceMaxMM], clearancesMM:clearances,
   selectedFieldMarginMM:G.collimatorRadiusMM-(G.apertureRadiusMM*f+receiverR*(1-f)),
   unselectedFieldMarginMM:(L.sourceSpacing-G.apertureRadiusMM)*f-receiverR*(1-f)-G.collimatorRadiusMM,
   max_recorded_penetration:maxRecordedPenetration,
   scope:'Rail-carriage end travel, knob mounting gaps and rotating drum radial envelope only. Fixed joints and guide bearings are intentional contacts.',
   display:readDisplay()
  };
 }
 const baseRender=stage.render;
 sync(); geometryAudit();
 return {...stage, render(view) {sync(); geometryAudit(); baseRender(view);}, audit:geometryAudit};
}
