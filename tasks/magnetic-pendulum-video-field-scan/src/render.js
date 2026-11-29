import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,slotBalance} from './geometry.js';
export {meterView,controlsView,pendulumView} from './geometry.js';

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,texture,panel,materials:m}=stage;
 const h=hardware(stage), L=layout(state), isModule=state.variant==='module';
 const navy=stage.mat('#244b60',.4,.4), cream=stage.mat('#e7e0ce',.06,.66);
 const copper=stage.mat('#bd693c',.7,.34), green=stage.mat('#278766',.1,.5);
 const amber=stage.mat('#bd822c',.1,.55), red=stage.mat('#a93b37',.14,.6);
 const aluminum=stage.mat('#d5dee1',.45,.38);
 const ceramic=stage.mat('#efe6c7',.02,.72);
 const named=(mesh,name)=>{mesh.name=name;return mesh;};
 const obstacles=[];
 const fixed=(mesh,kind)=>{mesh.userData.clearanceObstacle=kind;obstacles.push({mesh,kind});return mesh;};
 fixed(box(root,[1060,560,28],[550,30,-20],m.bench),'base');
 fixed(h.housing(root,L.baseSize,L.baseCenter,isModule?cream:navy,12),'base');
 h.print(root,isModule?'MP-02':'MP-01',[58,12],
  [L.baseCenter[0]+L.baseSize[0]/2-54,126,24.2],isModule?'#244b60':'#e1e6df');

 const [cx,cy,bottom]=L.console, [cw,cd,ch]=L.consoleSize;
 const frontY=cy-cd/2;
 const consoleGroup=new THREE.Group(); root.add(consoleGroup);
 consoleGroup.position.set(cx,cy,bottom+ch/2); consoleGroup.rotation.x=Math.PI/2;
 fixed(h.housing(consoleGroup,[cw,ch,cd],[0,0,0],isModule?navy:cream,9),'console');
 const face=new THREE.Group(); root.add(face);
 face.position.set(cx,frontY-.2,bottom); face.rotation.x=Math.PI/2;
 const print=(text,w,z,color='#213946',x=0,size=10)=>h.print(face,text,[w,size],[x,z-bottom,.2],color);
 print('MAGNETIC PENDULUM',cw-30,bottom+ch-(isModule?18:10),isModule?'#e8e5d7':'#213946',0,isModule?13:9);
 if(isModule) {
  print('MP-02  /  INTEGRATED MODULE',cw-32,405,'#d1dfdf',0,9);
  print('OPTICAL PEAK RECORDER',cw-28,389,'#d1dfdf',0,9);
 }
 const [sx,sy,sz]=L.screen, [sw,sh]=L.screenSize;
 box(root,[sw+10,5,sh+10],[sx,sy+1,sz],m.black);
 box(root,[sw+3,1,sh+3],[sx,sy-1.8,sz],m.metal);
 const lcd=texture(1536,Math.round(1536*sh/sw),()=>{});
 const lcdFace=panel(root,[sw,sh],[sx,sy-2.5,sz],lcd,'y');
 if(lcdFace) lcdFace.castShadow=false;
 const settingTex=texture(1024,160,()=>{});
 const settingZ=isModule?222:174;
 const settingFace=panel(face,[cw-34,21],[0,settingZ-bottom,.5],settingTex);
 if(settingFace) settingFace.castShadow=false;

 const knobs={};
 for(const id of ['field','launch']) {
  const p=L.controls[id], local=[p[0]-cx,p[2]-bottom,frontY-p[1]];
  cylinder(face,22,1,[local[0],local[1],1],m.metal);
  cylinder(face,20,1,[local[0],local[1],1.7],m.ink);
  // Ten actual dial divisions; electrical multi-turn controls have end stops.
  for(let i=0;i<10;i++) {
   const a=i*Math.PI/5;
   const tick=box(face,[1,3,.4],[local[0]+25*Math.sin(a),local[1]+25*Math.cos(a),.7],isModule?cream:m.ink);
   tick.rotation.z=-a;
  }
  knobs[id]=h.dialKnob(face,local,16);
  stage.register(id,knobs[id],['turn']);
  const labelColor=isModule?'#edf0e8':'#213946';
  print(id==='field'?'FIELD / mT':'LAUNCH / deg',112,p[2]-34,labelColor,p[0]-cx,9);
  print(id==='field'?'0–400  •  50 / rev':'4–12  •  1 / rev',112,p[2]-47,labelColor,p[0]-cx,8);
 }
 const buttons={};
 for(const [id,color,text] of [['magnet',red,'FIELD ON'],['plate',m.black,'PLATE'],['reset',amber,'RESET'],['release',green,'RELEASE']]) {
  const p=L.controls[id], local=[p[0]-cx,p[2]-bottom,frontY-p[1]];
  cylinder(face,11,2,[local[0],local[1],1.5],m.metal);
  const cap=cylinder(face,9,5,local,color);
  stage.register(id,cap,['press']); buttons[id]=cap;
  print(text,isModule?53:64,p[2]-19,isModule?'#eef0e6':'#213946',p[0]-cx,8);
 }
 const lamp=stage.mat('#3b4541',.1,.3);
 cylinder(face,3,1,[L.controls.magnet[0]-cx-17,L.controls.magnet[2]-bottom,2],lamp);

 const [px,py,pz]=L.pivot, plateZ=L.plateCenter[2];
 if(isModule) {
  // A rigid integrated portal, unlike the open single-column bench form.
  fixed(box(root,[360,10,482],[px,py+86,265],cream),'frame');
  for(const side of [-1,1]) fixed(box(root,[18,30,488],[px+side*178,py+72,268],navy),'frame');
  fixed(box(root,[376,34,24],[px,py+70,512],navy),'frame');
  h.print(root,'MP-02  /  GUARDED PENDULUM',[310,14],[px,py+51,512],'#e1e9e1','y');
 } else {
  fixed(box(root,[28,32,pz-24],[px,py+60,(pz+24)/2],m.metal),'frame');
  fixed(box(root,[152,70,12],[px,py+55,30],m.black),'frame');
  for(const dx of [-61,61]) stage.bolt(root,[px+dx,py+55,37],4);
 }
 fixed(box(root,[115,28,20],[px+15,py+54,pz],isModule?navy:m.metal),'frame');
 cylinder(root,8,80,[px,py+23,pz],m.steel,'y');
 cylinder(root,20,26,[px,py+53,pz],m.black,'y');
 h.print(root,'PIVOT / ENCODER',[105,12],[px+15,py+54,pz+10.2],isModule?'#e5e9dc':'#253f4a');
 cylinder(root,11,3,[px,py-18.5,pz],amber,'y');
 const moving=named(new THREE.Group(),'rotor'); moving.position.set(px,py,pz); root.add(moving);
 named(box(moving,[9,5,280],[0,0,-142],aluminum),'pendulum-rod');
 function cassette(parent,center,name) {
  const g=named(new THREE.Group(),name); parent.add(g); g.position.set(...center);
  const p=G.plate, trim=slotBalance();
  const solid=named(box(g,[p.width,p.thickness,p.height],[0,0,0],aluminum),'solid-sheet');
  const slotted=named(new THREE.Group(),'slotted-sheet'); g.add(slotted);
  const web=p.height-p.slotDepth, tooth=(p.width-p.slotCount*p.slotWidth)/(p.slotCount+1);
  named(box(slotted,[p.width,p.thickness,web],[0,0,p.height/2-web/2],aluminum),'slot-web');
  for(let i=0;i<=p.slotCount;i++) named(box(slotted,[tooth,p.thickness,p.slotDepth],
   [-p.width/2+tooth/2+i*(tooth+p.slotWidth),0,-p.height/2+p.slotDepth/2],aluminum),'finger-'+i);
  // Eight isolated ceramic pucks, on fingers only; no strip bridges the real slots.
  // Their mass, centroid and moment about the pivot replace the removed aluminium.
  trim.centers.forEach((v,i)=>named(cylinder(slotted,G.ballast.radiusMm,trim.thicknessMm,v,ceramic,'y'),'trim-'+i));
  for(const x of [-35,35]) {
   named(cylinder(g,5,3,[x,-2.5,32],cream,'y'),'clamp-washer');
   named(cylinder(g,3,2,[x,-5,32],m.steel,'y'),'clamp-screw');
  }
  named(cylinder(g,7,8,[0,-4,38],m.steel,'y'),'cassette-hub');
  return {g,solid,slotted};
 }
 const activePlate=cassette(moving,[0,0,-G.lengthM*1000],'moving-cassette');
 const spare=cassette(root,L.spare,'parked-cassette');
 spare.g.traverse(o=>{if(o.isMesh) fixed(o,'parked_cassette');});
 const [spx,spy,spz]=L.spare;
 const rackTop=isModule?spz+50:413;
 fixed(box(root,[12,14,rackTop-24],[spx,spy+18,(rackTop+24)/2],isModule?navy:m.black),'rack');
 fixed(box(root,[119,14,9],[spx,spy+6,spz+44],m.black),'rack');
 h.print(root,'SPARE',[45,7],[spx-32,spy-1.2,spz+44],'#e1e6df','y');

 // A continuous two-limb return yoke: each shoe TOUCHES its return bar.
 // The wound side cores connect front and rear bars outside the full swing.
 const poleZ=plateZ-14, shoeY=G.gapMm/2+G.poleDepthMm/2;
 const barY=G.gapMm/2+G.poleDepthMm+G.yokeDepthMm/2;
 for(const side of [-1,1]) {
  fixed(named(box(root,[G.poleWidthMm,G.poleDepthMm,G.poleHeightMm],
   [px,py+side*shoeY,poleZ],m.metal),side<0?'pole-N':'pole-S'),'pole_faces');
  fixed(named(box(root,[G.yokeWidthMm,G.yokeDepthMm,G.poleHeightMm],
   [px,py+side*barY,poleZ],m.black),side<0?'yoke-front':'yoke-rear'),'yoke');
  fixed(box(root,[22,22,poleZ-24],[px+side*G.coilOffsetMm,py+44,(poleZ+24)/2],m.black),'yoke');
  fixed(named(cylinder(root,13,2*barY,[px+side*G.coilOffsetMm,py,poleZ],m.black,'y'),
   'core-'+side),'coils');
  fixed(named(cylinder(root,21,64,[px+side*G.coilOffsetMm,py,poleZ],copper,'y'),
   'field-coil-'+side),'coils');
  for(let i=0;i<24;i++) fixed(cylinder(root,21.4,.9,
   [px+side*G.coilOffsetMm,py-30+i*2.6,poleZ],amber,'y'),'coils');
  for(const s of [-1,1]) fixed(cylinder(root,G.flangeRadiusMm,4,
   [px+side*G.coilOffsetMm,py+s*34,poleZ],m.black,'y'),'coils');
  // Pole polarity is marked on the top, leaving the facing iron surfaces bare.
  box(root,[28,15,.35],[px-94,py+side*shoeY,poleZ+G.poleHeightMm/2+.2],side<0?red:navy);
  h.print(root,side<0?'N':'S',[20,12],[px-94,py+side*shoeY,poleZ+G.poleHeightMm/2+.4],'#fff4df');
 }
 h.print(root,'GAP 16 mm',[98,10],[px-38,py-barY-G.yokeDepthMm/2-.2,poleZ],'#f1e6cc','y');
 h.print(root,'RETURN YOKE',[111,9],[px+89,py-barY-G.yokeDepthMm/2-.2,poleZ],'#d1dadd','y');
 h.print(root,'DC FIELD COILS',[146,11],[px,-88,24.4],isModule?'#244b60':'#e6e5d2');
 // Two supply leads and a series link, all routed behind/outside the rotor.
 for(const d of [-4,4]) fixed(h.cable(root,[[px+156,py+34,poleZ+d],
  [px+186,py+83,92+d],[cx-38+d,cy+cd/2+26,42],
  [cx-38+d,cy+cd/2+1,75]],d<0?m.rubber:red,1.7),'cables');
 fixed(h.cable(root,[[px-156,py+34,poleZ+18],[px-148,py+65,poleZ+28],
  [px+148,py+65,poleZ+28],[px+156,py+34,poleZ+18]],m.rubber,1.6),'cables');
 fixed(h.cable(root,[[px,py+68,pz],[px+13,py+80,pz-35],[px+14,py+85,54],
  [cx-70,cy+cd/2+25,44],[cx-70,cy+cd/2+1,87]],m.rubber,1.8),'cables');

 // Stationary angular scale: tick geometry is a 250 mm radius about the pivot.
 fixed(box(root,[18,isModule?75:48,8],[px,py+(isModule?49:35),pz-240],m.black),'scale');
 fixed(box(root,[164,2,44],[px,py+12,pz-240],cream),'scale');
 const arcTex=texture(1536,412,c=>{
  c.fillStyle='#ede7d4';c.fillRect(0,0,1536,412);c.strokeStyle='#274254';c.fillStyle='#274254';
  const at=(a,r)=>[(.5+r*Math.sin(a)/164)*1536,(.5-(-r*Math.cos(a)+240)/44)*412];
  for(let n=-30;n<=30;n++) {
   const a=n*.5*Math.PI/180,major=n%10===0;
   const u=at(a,250),v=at(a,major?257:253);
   c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(...u);c.lineTo(...v);c.stroke();
   if(major) {const p=at(a,239);c.font='58px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(n/2),...p);}
  }
 });
 panel(root,[164,44],[px,py+10.8,pz-240],arcTex,'y');
 named(box(moving,[20,1.5,2],[0,-4,-250],red),'angle-pointer');
 const [plaqueX,plaqueY,plaqueZ]=L.plaque;
 fixed(box(root,[10,36,10],[plaqueX,plaqueY+18,plaqueZ],m.black),'nameplate');
 fixed(box(root,[143,4,82],[plaqueX,plaqueY,plaqueZ],m.black),'nameplate');
 const constants=texture(1100,630,c=>{
  c.fillStyle='#ddd5b9';c.fillRect(0,0,1100,630);c.fillStyle='#253a41';c.textBaseline='middle';c.textAlign='center';
  for(const [i,s] of [
   'MATCHED CASSETTES',`B* = ${state.prescribedFieldMT.toFixed(1)} mT`,
   'L eff 320 mm / Al 2 mm','I cal 0.01280 kg m²','Al + TRIM 43.20 g',
   'RES 0.01° / 0.001 s'].entries()) {c.font=(i===1?'bold 71':'56')+'px sans-serif';c.fillText(s,550,57+i*104,1040);}
 });
 panel(root,[139,78],[plaqueX,plaqueY-2.2,plaqueZ],constants,'y');

 function drawLCD(r) {
  if(!lcd) return;
  const c=lcd.canvas.getContext('2d'), w=c.canvas.width, hh=c.canvas.height;
  c.fillStyle='#d6e4ca'; c.fillRect(0,0,w,hh);
  c.textBaseline='middle'; c.textAlign='left'; c.fillStyle='#1b3931';
  const text=(s,x,y,size,align='left')=>{c.font=`${size}px monospace`;c.textAlign=align;c.fillText(s,w*x,hh*y,w*.94);};
  text('PEAK RECORDER / '+r.plate.toUpperCase(),.03,.09,hh*.084);
  text(`B ${r.fieldMT.toFixed(1)} mT   B* ${r.prescribedFieldMT.toFixed(1)} mT`,.03,.205,hh*.075);
  c.fillStyle='#aabc9e'; c.fillRect(w*.02,hh*.277,w*.96,hh*.43);
  c.fillStyle='#1b3931';
  text('PEAK',.04,.325,hh*.061); text('t / s',.49,.325,hh*.064,'right'); text('A / deg',.95,.325,hh*.064,'right');
  for(const [name,p,y] of [['FIRST',r.first,.465],['LAST',r.last,.625]]) {
   text(name,.04,y,hh*.09);
   text(p?p.time.toFixed(3):'---',.53,y,hh*.116,'right');
   text(p?p.amplitude.toFixed(2):'---',.95,y,hh*.13,'right');
  }
  text(`${r.logger}  ${r.peakCount}/12   +PEAK / 4–12 deg`,.03,.77,hh*.068);
  text(r.notice,.03,.88,hh*.060);
  text(`LIVE ${r.thetaDeg.toFixed(2)} deg   t ${r.elapsed===null?'OL':r.elapsed.toFixed(3)} s`,.03,.966,hh*.054);
  lcd.texture.needsUpdate=true;
 }
 function drawSettings(r) {
  if(!settingTex) return;
  const c=settingTex.canvas.getContext('2d');
  c.fillStyle='#b7cfc6'; c.fillRect(0,0,1024,160); c.fillStyle='#173a33';
  c.font='56px monospace'; c.textAlign='center'; c.textBaseline='middle';
  c.fillText(`SET ${r.setpointMT.toFixed(1)} mT    STOP ${r.launchDeg.toFixed(2)}°`,512,80,995);
  settingTex.texture.needsUpdate=true;
 }
 // Conservative boxes of ACTUAL meshes, not a nominal flat plate alone.
 // Rotation extrema are analytic over the entire +/-12 degree travel, including
 // intermediate angles where a corner is lower than at either end stop.
 root.updateWorldMatrix(true,true);
 const rotorParts=[];
 moving.traverse(o=>{if(o.isMesh) {o.userData.clearanceRotor=true;rotorParts.push(o);}});
 const toRotor=new THREE.Matrix4().copy(moving.matrixWorld).invert();
 function sweptBox(mesh) {
  mesh.geometry.computeBoundingBox();
  const b=mesh.geometry.boundingBox, out=new THREE.Box3();
  const matrix=new THREE.Matrix4().multiplyMatrices(toRotor,mesh.matrixWorld);
  const limit=G.launchMaxDeg*Math.PI/180;
  for(const x of [b.min.x,b.max.x]) for(const y of [b.min.y,b.max.y]) for(const z of [b.min.z,b.max.z]) {
   const v=new THREE.Vector3(x,y,z).applyMatrix4(matrix), angles=[-limit,limit];
   for(const a of [Math.atan2(-v.z,v.x),Math.atan2(v.x,v.z)])
    for(let k=-2;k<=2;k++) if(Math.abs(a+k*Math.PI)<=limit) angles.push(a+k*Math.PI);
   for(const a of angles) out.expandByPoint(new THREE.Vector3(
    px+v.x*Math.cos(a)-v.z*Math.sin(a),py+v.y,pz+v.x*Math.sin(a)+v.z*Math.cos(a)));
  }
  return out;
 }
 const stationary=[];
 for(const {mesh,kind} of obstacles) {
  if(mesh.geometry.type==='TubeGeometry') {
   // Separate bounds per tube segment avoid falsely filling the space inside a cable bend.
   const a=mesh.geometry.attributes.position, stride=mesh.geometry.parameters.radialSegments+1;
   for(let i=0;i<mesh.geometry.parameters.tubularSegments;i++) {
    const b=new THREE.Box3();
    for(let j=i*stride;j<(i+2)*stride;j++) b.expandByPoint(
     new THREE.Vector3().fromBufferAttribute(a,j).applyMatrix4(mesh.matrixWorld));
    stationary.push({box:b,kind});
   }
  } else stationary.push({box:new THREE.Box3().setFromObject(mesh),kind});
 }
 // Positive means separated on at least one world axis; negative is a conservative overlap.
 const separation=(a,b)=>Math.max(b.min.x-a.max.x,a.min.x-b.max.x,
  b.min.y-a.max.y,a.min.y-b.max.y,b.min.z-a.max.z,a.min.z-b.max.z);
 function clearances(boxes) {
  const result={};
  for(const {box:b,kind} of stationary) for(const a of boxes) {
   const key=kind+'_mm'; result[key]=Math.min(result[key]??Infinity,separation(a,b));
  }
  result.knob_mm=Math.min(...Object.values(knobs).map(k=>k.position.z-3.5-2.2));
  return result;
 }
 const swept=clearances(rotorParts.map(sweptBox));
 const sweptEnvelope=new THREE.Box3(); rotorParts.forEach(p=>sweptEnvelope.union(sweptBox(p)));
 let lastKey='',maxPenetration=Math.max(0,...Object.values(swept).map(v=>-v));
 const minimum={...swept};
 function sync() {
  moving.rotation.y=-state.thetaDeg*Math.PI/180;
  activePlate.solid.visible=state.plate==='solid'; activePlate.slotted.visible=state.plate==='slotted';
  spare.solid.visible=state.plate!=='solid'; spare.slotted.visible=state.plate!=='slotted';
  h.spin(knobs.field,-2*Math.PI*state.winding.field);
  h.spin(knobs.launch,-2*Math.PI*state.winding.launch);
  lamp.color.set(state.magnet?'#55d48d':'#3b4541');
  lamp.emissive.set(state.magnet?'#165b31':'#000000');
  const r=readDisplay(), key=JSON.stringify(r);
  if(key!==lastKey) {drawLCD(r);drawSettings(r);lastKey=key;}
  root.updateWorldMatrix(true,true);
  const observed=clearances(rotorParts.map(p=>new THREE.Box3().setFromObject(p)));
  for(const key of Object.keys(observed)) minimum[key]=Math.min(minimum[key],observed[key]);
  maxPenetration=Math.max(maxPenetration,...Object.values(minimum).map(v=>Math.max(0,-v)));
 }
 const render=stage.render;
 sync();
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,minimum_clearance:{...minimum},
  swept_range_deg:[-G.launchMaxDeg,G.launchMaxDeg],
  swept_envelope_mm:{min:sweptEnvelope.min.toArray(),max:sweptEnvelope.max.toArray()},
  scope:'mm; analytic full-travel envelopes of both sheets, ceramic trim, rod, pointer and clamps. '+
   'Tested against pole faces, yoke, coils, frame, base, scale, parked cassette, rack, nameplate, '+
   'console and segmented cable meshes. Knob backs versus dial faces. Conservative AABBs; '+
   'intentional bearing/shaft and fixed assembly joints excluded.'
 };}};
}
