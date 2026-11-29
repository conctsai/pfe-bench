import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {MB} from './meter-geometry.js';
import {contactState} from './meter-physics.js';

export function makeMeterRenderer(canvas,s,renderSize=[2560,1440]) {
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,panel,texture}=stage,h=hardware(stage);
 const wood=stage.mat('#b9915e',.03,.72),cream=stage.mat('#eee9d7',.05,.7);
 const navy=stage.mat('#234858',.35,.38),copper=stage.mat('#ba8350',.72,.3);
 const red=stage.mat('#b33229',.08,.56),green=stage.mat('#26735b',.12,.5);
 const wireMat=stage.mat('#444b4c',.6,.48);
 const printed=p=>{
  // Ink is a surface decal: avoid Z-fighting against its backing at the wide
  // bench view without moving a scale, index or ray-intersection surface.
  if(p){p.castShadow=false;p.material.polygonOffset=true;p.material.polygonOffsetFactor=-1;p.material.polygonOffsetUnits=-2;}
  return p;
 };
 const label=(text,size,pos,color='#253940')=>printed(h.print(root,text,size,pos,color));
 box(root,[1280,880,28],[0,0,-14],m.bench);
 h.housing(root,MB.board.size,MB.board.center,wood,8);
 for(const x of [-552,552])for(const y of [-62,302])stage.bolt(root,[x,y,42.2],3);
 label('METRE BRIDGE  ·  UNIFORM MANGANIN WIRE',[560,13],[0,309,42.3]);
 // Broad copper end strips: their actual nodes are A and B, not visual arrows.
 for(const sign of [-1,1]){
  box(root,[14,202,3],[sign*518,179,44],copper);
  box(root,[138,14,3],[sign*449,280,44],copper);
  box(root,[24,14,3],[sign*509,78,44],copper);
  cylinder(root,5,7,[sign*500,78,46.5],copper);
  stage.bolt(root,[sign*500,78,50.7],2.5);
 }
 box(root,[280,14,3],[0,280,44],copper);
 cylinder(root,MB.wireDiameterMm/2,MB.lengthMm,[0,78,50],wireMat,'x');
 label('A',[15,13],[-533,101,42.3]);label('B',[15,13],[533,101,42.3]);
 const pA=h.terminal(root,[-518,280,47],red),pB=h.terminal(root,[518,280,47]);
 const pC=h.terminal(root,[0,280,47]);label('C',[13,11],[0,259,42.3]);
 function resistor(x,unknown){
  h.housing(root,[230,91,27],[x,236,61.5],unknown?m.black:navy,6);
  box(root,[220,81,1],[x,236,75.5],cream);
  const a=h.terminal(root,[x-90,252,77],red),b=h.terminal(root,[x+90,252,77]);
  if(unknown){label('Rₓ',[50,20],[x,234,76.1]);label('UNKNOWN',[115,9],[x,210,76.1]);}
  else{label('S = 100.00 Ω',[158,15],[x,234,76.1]);label('0.01%  ·  STANDARD',[152,8],[x,211,76.1]);}
  return [a,b];
 }
 const rx=resistor(-270,true),standard=resistor(270,false);
 h.cable(root,[pA,[-444,297,69],rx[0]],red,1.8);
 h.cable(root,[rx[1],[-139,277,66],[-95,280,46]],m.rubber,1.8);
 h.cable(root,[[95,280,46],[139,277,66],standard[0]],red,1.8);
 h.cable(root,[standard[1],[444,297,69],pB],m.rubber,1.8);
 const rule=texture(8192,420,c=>{
  c.scale(8192/1020,420/52);c.fillStyle='#f4edd7';c.fillRect(0,0,1020,52);
  c.fillStyle='#1f302f';c.strokeStyle='#1f302f';c.textAlign='center';c.textBaseline='middle';
  for(let mm=0;mm<=1000;mm++){
   const x=10+mm,big=mm%10===0,medium=mm%5===0;
   c.lineWidth=big?.22:.13;c.beginPath();c.moveTo(x,.6);c.lineTo(x,big?13:medium?9:5);c.stroke();
   if(big){c.font=mm%100===0?'bold 7px sans-serif':'4.8px sans-serif';c.fillText(mm/10,x,mm%100===0?24:21);}
  }
  c.font='5px sans-serif';c.textAlign='left';c.fillText('cm',16,43);
  c.textAlign='center';c.font='4px sans-serif';c.fillText('1 mm divisions  ·  A — B = 100.00 cm',510,43);
 });
 const ruleBacking=box(root,[1022,52,2],[0,8,43],m.metal);ruleBacking.name='main-ruler-body';
 const ruleFace=panel(root,MB.ruler.size,MB.ruler.center,rule);printed(ruleFace);
 // Printed connection topology only. The null condition, calculation and
 // operating sequence belong to the operator instructions and video captions.
 const wiring=texture(1024,210,c=>{
  c.fillStyle='#efe8d5';c.fillRect(0,0,1024,210);c.strokeStyle='#7f735c';c.lineWidth=4;c.strokeRect(3,3,1018,204);
  c.strokeStyle='#203a3e';c.fillStyle='#203a3e';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;
  const line=(x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
  line(54,49,220,49);line(358,49,666,49);line(804,49,970,49);
  c.strokeRect(220,30,138,38);c.strokeRect(666,30,138,38);
  line(54,49,54,164);line(970,49,970,164);line(54,164,970,164);
  line(512,49,512,85);line(512,137,512,164);
  c.beginPath();c.arc(512,111,26,0,2*Math.PI);c.stroke();
  for(const [x,y] of [[54,49],[970,49],[512,49],[512,164]]){c.beginPath();c.arc(x,y,4,0,2*Math.PI);c.fill();}
  c.font='28px sans-serif';c.fillText('Rₓ',289,49);c.fillText('S',735,49);c.fillText('G',512,111);
  c.fillText('A',28,108);c.fillText('B',997,108);c.fillText('J',512,188);
  c.font='22px sans-serif';c.fillText('C',512,19);c.fillText('+',54,19);c.fillText('−',970,19);c.fillText('µA',568,111);
  c.font='18px sans-serif';c.fillText('WIRING SCHEMATIC',832,190);
 });
 panel(root,[398,70],[0,159,42.3],wiring);
 // The rail bearings enclose the rail intentionally. Solid stop faces are at
 // ±510 mm; a 60 mm carriage gives the electrical travel interval 20..980 mm.
 cylinder(root,4,1040,[0,MB.railY,MB.railZ],m.steel,'x');
 for(const x of [-519,519]){
  box(root,[18,29,21],[x,MB.railY,52.5],navy);
  stage.bolt(root,[x,MB.railY,63.5],3);
 }
 const carriage=new THREE.Group();root.add(carriage);
 box(carriage,[60,32,18],[0,MB.railY,67],navy);
 cylinder(carriage,3,8,[10,-46,79],m.metal);
 for(const x of [-22,22])ring(carriage,4.2,7.2,8,[x,MB.railY,MB.railZ],m.metal,'x');
 // Offset fork does not cover the zero line or its adjacent millimetre ticks.
 box(carriage,[4,132,5],[-13,16,86],m.metal);
 box(carriage,[12,6,5],[-8,78,86],m.metal);
 ring(carriage,1.42,3.4,5,[0,78,86],m.metal,'z');
 box(carriage,[4,30,29],[-13,-42,72],m.metal);
 cylinder(carriage,.8,39,[-13,45.7,64],m.steel);
 box(carriage,[11,4,1.5],[-9,45.7,44],m.metal);
 const vernierBacking=box(carriage,[108,22,.8],[49,45.7,43.6],cream);vernierBacking.name='vernier-body';
 const vernier=texture(1512,308,c=>{
  c.scale(14,14);c.fillStyle='#f3efdf';c.fillRect(0,0,108,22);
  c.textAlign='center';c.textBaseline='middle';c.font='3.7px sans-serif';
  for(let i=0;i<=10;i++){
   const x=5+i*9.9;c.strokeStyle=i===0?'#ad2420':'#203536';c.fillStyle=c.strokeStyle;c.lineWidth=i===0?.22:.14;
   c.beginPath();c.moveTo(x,22);c.lineTo(x,i===0?3:12);c.stroke();c.fillText(i,x,9);
  }
  c.fillStyle='#35484b';c.font='3.3px sans-serif';c.fillText('VERNIER   ·   0.1 mm',56,3.1);
 });
 // Adjacent, coplanar engraved faces: a height step would corrupt this long
 // vernier under perspective, even though the underlying contact x was right.
 const vernierFace=panel(carriage,[108,22],[49,45.7,MB.ruler.center[2]],vernier);printed(vernierFace);
 // Zero at local x=0: the same x as the actual metal contact, never a rounded x.
 box(carriage,[.18,18,.12],[0,65.7,43.9],red);
 const probe=new THREE.Group();carriage.add(probe);
 cylinder(probe,.55,36.8,[0,78,70.6],m.steel);
 const tipGeometry=new THREE.ConeGeometry(.55,2,32);tipGeometry.rotateX(-Math.PI/2);
 stage.mesh(probe,tipGeometry,m.steel,[0,78,51.2]);
 cylinder(probe,2,6,[0,78,65.2],m.metal);
 const cap=new THREE.Group();cap.position.set(10,-46,82);carriage.add(cap);
 cylinder(cap,9,5,[0,0,0],red);cylinder(cap,7,1,[0,0,3],cream);
 h.print(cap,'J',[8,6],[0,0,3.6]);stage.register('jockey',cap,['press']);
 const spring=new THREE.Mesh(new THREE.BufferGeometry(),m.steel);carriage.add(spring);
 ring(probe,1,3.4,.6,[0,78,68.2],m.metal,'z');
 const springSeat=ring(carriage,1,3.4,.6,[0,78,77],m.metal,'z');
 const pusher=ring(carriage,.57,1.4,6,[0,78,80.3],m.steel,'z');
 let lastPlunger=NaN;
 function updateSpring(){
  if(Math.abs(lastPlunger-s.plungerMm)<1e-6)return;lastPlunger=s.plungerMm;
  const bottom=68.2+contactState(s).gapMm,top=77+s.plungerMm,height=top-bottom,turns=8;
  // The spring's natural length is 8.8 mm. After the tip reaches the wire,
  // overtravel shortens this same visible spring and produces the contact force.
  const naturalWireLength=Math.hypot(2*Math.PI*turns*2.5,8.8);
  const radius=Math.sqrt(naturalWireLength**2-height**2)/(2*Math.PI*turns);
  const points=Array.from({length:193},(_,i)=>{const t=i/192,a=2*Math.PI*turns*t;return new THREE.Vector3(radius*Math.cos(a),78+radius*Math.sin(a),bottom+height*t);});
  spring.geometry.dispose();spring.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),200,.237,8,false);
  springSeat.position.z=top;pusher.position.z=top+3.3;
 }
 function consoleBox(x,title){
  h.housing(root,[320,224,58],[x,-235,35],navy,8);
  box(root,[310,214,1],[x,-235,64.5],cream);
  label(title,[286,12],[x,-141,65.2]);
 }
 consoleBox(-385,'JOCKEY  ·  ASSISTED RACK DRIVE');
 consoleBox(365,'DC SOURCE  ·  15 Ω CURRENT LIMIT');
 const traverse=h.dialKnob(root,MB.controls.traverse,25),fine=h.dialKnob(root,MB.controls.fine,19);
 ring(root,27,30,1,[-455,-229,66.5],m.metal,'z');
 ring(root,21,24,1,[-325,-229,66.5],m.metal,'z');
 stage.register('traverse',traverse,['turn']);stage.register('fine',fine,['turn']);
 label('TRAVERSE',[103,11],[-455,-187,65.2]);label('FINE  ±10 mm',[116,11],[-325,-187,65.2]);
 label('50 mm / turn',[111,10],[-455,-276,65.2]);label('1 mm / turn',[99,10],[-325,-276,65.2]);
 label('TRAVEL 20–980 mm',[210,10],[-385,-324,65.2]);
 const switches={};
 for(const id of ['power','protect']){switches[id]=h.toggle(root,MB.controls[id]);stage.register(id,switches[id].base,['press']);}
 label('POWER',[97,11],[285,-279,65.2]);label('G PROTECT',[114,11],[415,-279,65.2]);
 label('OFF   /   ON',[98,9],[285,-306,65.2]);label('DIRECT / 10 kΩ',[125,9],[415,-306,65.2]);
 const pilotMaterial=stage.mat('#225d43',.1,.4);pilotMaterial.emissive=new THREE.Color('#34c479');
 cylinder(root,4,2,[285,-192,67],pilotMaterial);
 label('10 kΩ SERIES',[112,9],[415,-192,65.2]);
 // Moving-coil galvanometer, 1 µA minor divisions; no resistance readout.
 h.housing(root,[265,242,78],[-20,-235,45],navy,8);
 box(root,[253,230,1],[-20,-235,84.5],cream);
 box(root,[238,158,3],[-20,-209,85.5],m.black);
 const faceTexture=texture(1130,755,c=>{
  c.scale(5,5);c.fillStyle='#f4efdc';c.fillRect(0,0,226,151);
  const px=113,py=127.5;c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#23352f';c.fillStyle='#23352f';
  for(let u=-25;u<=25;u++){
   const a=u/MB.fullScaleUA*MB.fullScaleAngle,r=105,major=u%5===0;
   c.lineWidth=major?.35:.2;c.beginPath();c.moveTo(px+(r-(major?9:4))*Math.sin(a),py-(r-(major?9:4))*Math.cos(a));c.lineTo(px+r*Math.sin(a),py-r*Math.cos(a));c.stroke();
   if(major){c.font=u===0?'bold 7px sans-serif':'5.7px sans-serif';c.fillText(u,px+117*Math.sin(a),py-117*Math.cos(a));}
  }
  c.font='8px sans-serif';c.fillText('G   µA',px,91);c.font='4px sans-serif';c.fillText('MOVING COIL  ·  ZERO CENTRE',px,144);
 });
 const face=panel(root,[226,151],MB.meter.face,faceTexture);if(face)face.castShadow=false;
 const pivot=new THREE.Group();pivot.position.set(...MB.meter.pivot);root.add(pivot);
 const needle=box(pivot,[.7,MB.meter.needleLength,.8],[0,MB.meter.needleLength/2,0],red);needle.castShadow=false;
 cylinder(pivot,3.5,1,[0,0,0],m.black);
 const zero=h.dialKnob(root,MB.controls.zero,13);stage.register('zero',zero,['turn']);
 label('MECHANICAL ZERO',[134,8],[-20,-344,85.2]);
 const gC=h.terminal(root,[-117,-147,87],red),gJ=h.terminal(root,[77,-147,87]);
 const vA=h.terminal(root,[238,-163,67],red),vB=h.terminal(root,[492,-163,67]);
 // Routed outside the swept jockey envelope. Lead C goes to the central gap;
 // lead J goes through a slack helical cord to the translating metal probe.
 h.cable(root,[vA,[215,-142,91],[178,-157,71],[173,-364,28],[143,-386,25],[-594,-386,25],[-614,-361,25],[-612,316,28],[-581,337,40],[-527,328,53],pA],red,1.8);
 h.cable(root,[vB,[546,-161,84],[598,-103,32],[601,311,28],[547,322,45],pB],m.rubber,1.8);
 h.cable(root,[gC,[-169,-111,75],[-588,-106,40],[-583,333,33],[20,343,44],pC],red,1.5);
 const cordAnchor=[-540,-82,64];
 h.cable(root,[gJ,[144,-110,71],[-338,-110,49],[-550,-103,56],cordAnchor],m.rubber,1.4);
 const cord=new THREE.Mesh(new THREE.BufferGeometry(),m.rubber);root.add(cord);
 const cordEnd=new THREE.Mesh(new THREE.BufferGeometry(),m.rubber);root.add(cordEnd);
 let lastCordX=NaN,maxPenetration=0;
 // Constant centreline length for the extensible-coil lead, not a stretched
 // straight line. At either stop, neighbouring turns remain separated.
 function updateCord(x){
  if(Math.abs(x-lastCordX)<.0001)return;lastCordX=x;
  const turns=30,span=x-cordAnchor[0],length=1500,r=Math.sqrt(length*length-span*span)/(2*Math.PI*turns);
  const points=Array.from({length:721},(_,i)=>{const t=i/720,a=2*Math.PI*turns*t;return new THREE.Vector3(cordAnchor[0]+span*t,-82+r*Math.sin(a),64+r*(Math.cos(a)-1));});
  const curve=new THREE.CatmullRomCurve3(points);
  cord.geometry.dispose();cord.geometry=new THREE.TubeGeometry(curve,900,.65,6,false);
  const endCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(x,-82,64),new THREE.Vector3(x+5,-71,68),new THREE.Vector3(x+10,-60,73)]);
  cordEnd.geometry.dispose();cordEnd.geometry=new THREE.TubeGeometry(endCurve,20,1.1,8,false);
 }
 function update(){
  const x=MB.wire.a[0]+s.positionMm;carriage.position.x=x;
  probe.position.z=contactState(s).gapMm;cap.position.z=82+s.plungerMm;updateSpring();
  h.spin(traverse,-s.knobTurns.traverse*2*Math.PI);h.spin(fine,-s.knobTurns.fine*2*Math.PI);
  h.spin(zero,-s.zeroAdjust/MB.zeroPerTurn*2*Math.PI);
  switches.power.lever.rotation.x=(s.power?1:-1)*.35;
  switches.protect.lever.rotation.x=(s.protected?1:-1)*.35;
  pilotMaterial.emissiveIntensity=s.power?.65:0;
  pivot.rotation.z=-s.angleRad;updateCord(x);
 }
 function audit(){
  update();root.updateWorldMatrix(true,true);
  const tip=new THREE.Vector3(0,78,50.2).applyMatrix4(probe.matrixWorld);
  const needleTip=new THREE.Vector3(0,MB.meter.needleLength,0).applyMatrix4(pivot.matrixWorld);
  const mainBounds=new THREE.Box3().setFromObject(ruleBacking),vernierBounds=new THREE.Box3().setFromObject(vernierBacking);
  const clearances={leftStop:s.positionMm-MB.travelMinMm,rightStop:MB.travelMaxMm-s.positionMm,
   probeWire:tip.z-(MB.wire.a[2]+MB.wireDiameterMm/2),bearingRadial:.2,
   probeGuideRadial:1.42-1.4,probeSleeveRadial:.57-.55,
   fineLow:s.fineMm-MB.fineMinMm,fineHigh:MB.fineMaxMm-s.fineMm,
   coarseLow:s.coarseMm-MB.travelMinMm,coarseHigh:MB.travelMaxMm-s.coarseMm,
   vernierRuler:vernierBounds.min.y-mainBounds.max.y,vernierBoard:vernierBounds.min.z-42,forkWire:83.5-50.2,
   springTurnGap:(8.8+s.plungerMm-contactState(s).gapMm)/8-.474,
   springFork:83.5-(77+s.plungerMm+.237),
   traverseFace:new THREE.Box3().setFromObject(traverse).min.z-65,
   fineFace:new THREE.Box3().setFromObject(fine).min.z-65,
   needleFace:MB.meter.pivot[2]-.4-MB.meter.face[2],
   needleEnclosure:Math.min(needleTip.x+133,93-needleTip.x,needleTip.y+284.5,-133.5-needleTip.y)};
  const minimumClearance=Math.min(...Object.values(clearances));
  const penetration=Math.max(0,-minimumClearance);maxPenetration=Math.max(maxPenetration,penetration);
  return {model:'loaded slide-wire bridge; constrained rack, spring contact and moving coil',
   clearances,minimumClearance,max_penetration:penetration,max_recorded_penetration:maxPenetration,
   contact_force_N:contactState(s).forceN,probe_tip_mm:tip.toArray(),wire_split_mm:s.positionMm,
   scale_plane_step_mm:Math.abs(vernierBounds.max.z-mainBounds.max.z),
   max_kcl_residual_A:s.maxKclResidualA,max_power_residual_W:s.maxPowerResidualW};
 }
 return {...stage,render(view){update();stage.render(view);},audit};
}
