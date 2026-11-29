// render.js
import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT, getSpecimen, receiverPose, getPose} from './geometry.js';

export {FRONT};

export function meterView() {
 return {horizontal:0, vertical:72, zoom:2.1, target:[870,-758,98]};
}
export function angleView(state) { return meterView(state); }
export function latticeView(state) {
 return {
  horizontal:state.crystalDeg + 55, vertical:38, zoom:2.3,
  target:[...G.pivot]
 };
}

export function makeRenderer(canvas, state, renderSize) {
 const stage = createStage(canvas, {renderSize});
 const h = hardware(stage);
 const {root, materials:m} = stage;
 const specimen = getSpecimen(state);
 const rad = a => a * Math.PI / 180;
 const group = (parent, pos=[0,0,0]) => {
  const g = new THREE.Group();
  g.position.set(...pos); parent.add(g); return g;
 };
 const navy = stage.mat('#24495f', .65, .3);
 const brass = stage.mat('#b39652', .75, .3);
 const sheet = stage.mat('#90cfd8', .05, .24);
 sheet.transparent = true;
 sheet.opacity = .28;
 sheet.depthWrite = false;
 sheet.side = THREE.DoubleSide;
 const edge = stage.mat('#548995', .25, .4);
 const lamp = stage.mat('#20372e', .1, .3);
 const P = G.pivot, H = G.horn;

 // A closed eight-vertex solid; used for hollow-horn walls and fitted supports.
 function solid(parent, vertices, material) {
  const faces = [
   [0,3,2,1], [4,5,6,7], [0,1,5,4],
   [1,2,6,5], [2,3,7,6], [3,0,4,7]
  ];
  const positions = [];
  for (const [a,b,c,d] of faces)
   for (const i of [a,b,c,a,c,d]) positions.push(...vertices[i]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  return stage.mesh(parent, geometry, material);
 }

 stage.box(root, G.bench.size, G.bench.center, m.bench);
 const glass=stage.mat('#bedee0',0,.15);
 glass.transparent=true;glass.opacity=.13;glass.depthWrite=false;
 const fluid=stage.mat('#91c1b5',0,.2);
 fluid.transparent=true;fluid.opacity=.055;fluid.depthWrite=false;
 const bath=G.bath;
 stage.cylinder(root,bath.outerRadius,bath.bottom,[600,0,bath.bottom/2],m.metal);
 const wall=stage.ring(root,bath.innerRadius,bath.outerRadius,
  bath.top-bath.bottom,[600,0,(bath.top+bath.bottom)/2],glass,'z');
 wall.userData.ignoreRay=true;
 stage.ring(root,bath.innerRadius,bath.outerRadius,3,[600,0,bath.top+1.5],m.metal,'z');
 const liquid=stage.cylinder(root,bath.innerRadius-.2,bath.top-bath.bottom-5,
  [600,0,(bath.top+bath.bottom-5)/2],fluid);
 liquid.userData.ignoreRay=true;liquid.castShadow=false;liquid.receiveShadow=false;
 if(!state.hardening)h.housing(root, [168,150,12], [600,0,6], navy);
 stage.cylinder(root, G.spindle.radius,
  G.spindle.top-G.spindle.bottom,
  [600,0,(G.spindle.top+G.spindle.bottom)/2], m.steel);

 const crystal = group(root, P);const specimenParts=[];
 stage.cylinder(crystal, G.crystalMount.radius, G.crystalMount.thickness,
  [0,0,G.crystalMount.z-P[2]], navy);
 // A thin edge band is outside the plate, not a coincident second cylinder.
 stage.ring(crystal, G.crystalMount.radius, G.crystalMount.radius+1,
  3, [0,0,G.crystalMount.z-P[2]], brass, 'z');

 const height = G.sample.height, W = specimen.W;
 for (const y of specimen.planeOffsets) {
  const plane = group(crystal, [0,y,0]);specimenParts.push(plane);
  if (state.variant === 'wire-grid') {
   const r = G.sample.frameRadius;
   // Side rails terminate on horizontal rails; all rails stay inside W × H.
   for (const z of [-height/2+r, height/2-r])
    stage.cylinder(plane,r,W,[0,0,z],brass,'x');
   for (const x of [-W/2+r,W/2-r])
    stage.cylinder(plane,r,height-4*r,[x,0,0],brass);
   const n = Math.floor((W-6*r)/G.sample.wirePitch);
   for (let i=0;i<=n;i++) {
    const x=(i-n/2)*G.sample.wirePitch;
    stage.cylinder(plane,G.sample.wireRadius,height-4*r,[x,0,0],m.steel);
   }
  } else {
   const t = G.sample.dielectricThickness, b = 1;
   // Narrow opaque borders replace, rather than overlap, the sheet edges.
   stage.box(plane,[W-2*b,t,height-2*b],[0,0,0],sheet);
   for (const z of [-height/2+b/2,height/2-b/2])
    stage.box(plane,[W,t,b],[0,0,z],edge);
   for (const x of [-W/2+b/2,W/2-b/2])
    stage.box(plane,[b,t,height-2*b],[x,0,0],edge);
  }
 }

 const mirror=group(crystal);
 stage.box(mirror,[W,1.5,height],[0,0,0],m.metal);
 mirror.visible=false;
 const receiver = group(root, [P[0],P[1],0]);
 stage.ring(receiver,G.receiverHub.innerRadius,G.receiverHub.outerRadius,
  G.receiverHub.thickness,[0,0,G.receiverHub.z],m.metal,'z');
 const arm = G.receiverArm;
 stage.box(receiver,[arm.outerRadius-arm.innerRadius,arm.width,arm.thickness],
  [(arm.innerRadius+arm.outerRadius)/2,0,arm.z],navy);
 // The arm joins the outside of the annular hub, clear of the spindle.
 for (const r of [185,300,445])
  stage.bolt(receiver,[r,0,arm.z+arm.thickness/2+.55],2.6);

 function horn(parent, pos, yaw, floorZ) {
  const g = group(parent,pos);
  g.rotation.z = yaw;
  const body = group(g);
  const section = (x,w,z) => [
   [x,-w/2,-z/2], [x,w/2,-z/2],
   [x,w/2,z/2], [x,-w/2,z/2]
  ];
  const front = section(0,H.mouthWidth,H.mouthHeight);
  const back = section(-H.length,H.throatWidth,H.throatHeight);
  const fi = section(0,H.mouthWidth-2*H.wall,H.mouthHeight-2*H.wall);
  const bi = section(-H.length,H.throatWidth-2*H.wall,H.throatHeight-2*H.wall);
  for (let i=0;i<4;i++) {
   const j=(i+1)%4;
   solid(body,[back[i],back[j],front[j],front[i],
    bi[i],bi[j],fi[j],fi[i]],m.metal);
  }
  // A recessed throat termination leaves the entire flare visibly open.
  stage.box(body,[2,H.throatWidth,H.throatHeight],
   [-H.length-1,0,0],navy);
  stage.box(body,[.4,H.throatWidth-2*H.wall,H.throatHeight-2*H.wall],
   [-H.length+.2,0,0],m.rubber);

  // Circular bearing clears the rotated throat at every polarization angle.
  stage.ring(g,28,31,6,[-146,0,0],m.metal,'x');
  const supportHeight=pos[2]-floorZ-31;
  stage.box(g,[12,16,supportHeight],[-146,0,-31-supportHeight/2],navy);
  stage.ring(body,25.8,27.5,2,[-146,0,0],brass,'x');
  return body;
 }

 if(!state.hardening)h.housing(root,[88,104,12],[117,0,6],navy);
 horn(root,G.source.mouth,0,12);
 const receiverHorn=horn(receiver,[G.receiverRadius,0,P[2]],Math.PI,
  arm.z+arm.thickness/2);
 // Stop pins retract below their dogs; the rotating dog contacts a pin face.
 function stops(parent, radius, z, angles, tangent=4) {
  const pins=[];
  for(const a of angles) {
   const g=group(parent,[P[0]+radius*Math.cos(rad(a)),P[1]+radius*Math.sin(rad(a)),z]);
   const pin=stage.cylinder(g,2,24,[0,tangent,0],m.steel);
   stage.ring(g,2.05,4,8,[0,tangent,-10],m.metal,'z');
   g.rotation.z=rad(a);pins.push({a,pin,g});
   h.print(g,String(a)+' deg',[38,9],[0,0,-7],'#172322');
  }
  return pins;
 }
 const crystalStops=stops(root,170,150,[0,30,60]);
 const receiverStops=stops(root,52,58,[0,60,120],15);
 const stopPlate=new THREE.Shape();
 stopPlate.absarc(0,0,180,0,Math.PI*2,false);
 const shaftHole=new THREE.Path();shaftHole.absarc(0,0,22,0,Math.PI*2,true);
 stopPlate.holes.push(shaftHole);
 for(const a of [0,30,60]){
  const hole=new THREE.Path();
  hole.absarc(170*Math.cos(rad(a))-4*Math.sin(rad(a)),
   170*Math.sin(rad(a))+4*Math.cos(rad(a)),4.05,0,Math.PI*2,true);
  stopPlate.holes.push(hole);
 }
 const stopSupport=new THREE.ExtrudeGeometry(stopPlate,{depth:4,bevelEnabled:false,curveSegments:64});
 stage.mesh(root,stopSupport,m.metal,[600,0,138]);
 for(const a of [0,60,120])
  stage.ring(root,2.05,3,32,[600+52*Math.cos(rad(a))-15*Math.sin(rad(a)),
   52*Math.sin(rad(a))+15*Math.cos(rad(a)),28],m.metal,'z');
 stage.box(crystal,[12,4,6],[170,0,-60],m.steel);
 // A small immersed reference antenna is geometrically part of the leakage path.
 const antenna=group(root,G.bridge.anchor);
 stage.cylinder(antenna,2.2,42,[0,0,0],brass);
 stage.box(antenna,[20,8,8],[0,0,-28],navy);
 stage.cylinder(antenna,3,G.bridge.anchor[2]-12-32,
  [0,0,-32-(G.bridge.anchor[2]-12-32)/2],m.metal);

 // Air reference arm: two rails carry a moving short, with a real scale.
 const bridge=group(root,[300,-760,20]);
 stage.box(bridge,[350,180,16],[0,0,0],navy);
 for(const y of [-47,-23])
  stage.cylinder(bridge,3,100,[75,y,23],m.steel,'x');
 const carriage=group(bridge,[35,-35,23]);
 stage.box(carriage,[12,10,12],[0,0,0],m.metal);
 for(const y of [-12,12])stage.ring(carriage,3.1,5,12,[0,y,0],m.metal,'x');
 stage.box(carriage,[12,34,3],[0,0,7.5],m.metal);
 stage.box(carriage,[2,40,38],[7,0,25],m.metal);
 stage.box(bridge,[80,24,24],[-15,-35,23],brass);
 for(let x=0;x<=40;x+=2) {
  stage.box(bridge,[.6,x%10===0?9:4,.3],[35+x,-70,8.2],m.ink);
  if(x%10===0)h.print(bridge,String(x),[18,8],[35+x,-81,8.3]);
 }
 h.print(bridge,'mm',[20,9],[12,-81,8.3]);
 // A matched-window liquid/air chamber has a travelling separator, not a
 // fixed cell with an unobservable integer phase order.
 stage.box(bridge,[160,30,2],[-30,38,15],m.metal);
 for(const y of [21,55])stage.box(bridge,[160,2,38],[-30,y,35],glass);
 for(const x of [-111,51])stage.box(bridge,[2,36,40],[x,38,34],brass);
 const piston=group(bridge,[-109.5,38,35]);
 stage.box(piston,[1,32,36],[0,0,0],glass);
 stage.box(piston,[2,36,3],[0,0,21.5],m.steel);
 const cellFluid=stage.box(bridge,[1,30,34],[-109.5,38,34],fluid);
 cellFluid.userData.ignoreRay=true;
 for(let x=0;x<=120;x+=5) {
  stage.box(bridge,[.5,x%20===0?9:4,.3],[-110+x,70,8.2],m.ink);
  if(x%20===0)h.print(bridge,String(x),[20,8],[-110+x,82,8.3]);
 }
 h.print(bridge,'mm',[20,9],[36,82,8.3]);
 for(const x of [-138,80]) {
  stage.box(bridge,[44,24,26],[x,38,31],brass);
  stage.bolt(bridge,[x,38,45],2);
 }
 h.cable(root,[[240,-720,35],[220,-630,310],[200,-440,310],
  [200,-360,310],[190,-310,65]],m.rubber,3);
 h.cable(root,[[375,-760,34],[500,-800,24],[650,-780,24],[690,-720,55]],m.rubber,2);
 // Two independent microwave standards are selected into the detector input.
 for(const [x,value] of [[490,'6.0 uW'],[565,'24.0 uW']]) {
  const standard=h.housing(root,[62,50,28],[x,-905,20],m.metal);
  h.print(root,value,[54,12],[x,-905,35.2]);
  stage.cylinder(standard,5,10,[0,30,0],brass,'x');
 }

 // Electronics stay on the negative-Y side, outside every receiver-arm sweep.
 h.housing(root,G.console.size,G.console.center,navy);
 const controls = {};
 function knob(id,pos,r) {
  const body = stage.cylinder(root,r,10,pos,m.black);
  const cap = stage.cylinder(body,r-2,.8,[0,0,5.4],m.metal);
  stage.box(cap,[2,r*.65,.25],[0,r*.35,.525],m.ink);
  // Children are visible parts of this control, not expanded hit regions.
  stage.register(id,body,[['power','sample','load','crystalStop','receiverStop'].includes(id)?'press':'turn']);
  controls[id]=body;
 }
 knob('crystal',G.console.crystalControl,23);
 knob('receiver',G.console.receiverControl,23);
 knob('power',G.console.powerControl,15);if(state.hardening)knob('sample',G.console.sampleControl,16);
 if(state.hardening){
  knob('polarization',G.console.polarizationControl,20);
  knob('attenuation',G.console.attenuationControl,20);
  knob('load',G.console.loadControl,16);
  knob('path',G.console.pathControl,16);
  knob('cell',G.console.cellControl,16);
  knob('crystalStop',G.console.crystalStopControl,16);
  knob('receiverStop',G.console.receiverStopControl,16);
 }
 const names={sample:'INPUT',crystal:'CRYSTAL',receiver:'RECEIVER',power:'POWER',
  polarization:'POL',attenuation:'ATT',load:'LOAD',path:'PATH',cell:'CELL',
  crystalStop:'C STOP',receiverStop:'R STOP'};
 for(const [id,name] of Object.entries(names))
  if(controls[id])h.print(root,name,[id==='receiver'?78:68,12],
   [G.console[id+'Control'][0],G.console[id+'Control'][1]-30,96.2],'#eef3ed');
 h.print(root,`${G.frequencyGHz.toFixed(3)} GHz`,[82,10],
  [1000,-850,96.2],'#d6e5e9');
 stage.cylinder(root,3,1,[1029,-685,96.5],lamp);

 const screenPos=[870,-610,97.1];
 stage.box(root,[400,66,2],[870,-610,96],m.black);
 const display=stage.texture(1800,290,()=>{});
 const displayMesh=stage.panel(root,[396,62],screenPos,display);
 if (displayMesh) {
  displayMesh.castShadow=false;
  displayMesh.userData.ignoreRay=true;
 }
 let previous='';
 function updateDisplay() {
  const labels=['C deg','R deg',state.sampleMode+' mV','MON mV','POL deg','ATT dB'];
  const values=[state.crystalDeg,state.receiverDeg,state.signalMV,state.monitorMV,
   state.polarizationDeg,state.attenuationDB].map(v=>v.toFixed(1));
  const signature=JSON.stringify([values,state.pathMM,state.cellMM,state.crystalStop,
   state.receiverStop,state.loadKOhm]);
  if (!display || signature===previous) return;
  previous=signature;
  const c=display.canvas.getContext('2d');
  c.fillStyle='#101e26'; c.fillRect(0,0,1800,290);
  for (let i=0;i<6;i++) {
   const x=(i+.5)*300;
   c.textAlign='center'; c.textBaseline='middle';
   c.fillStyle='#a9c9d2'; c.font='32px sans-serif';
   c.fillText(labels[i],x,38,285);
   c.fillStyle=i===2?'#a8efd0':'#f0f3df';
   c.font='bold 66px monospace';
   c.fillText(values[i],x,101,285);
   const sublabels=['PATH mm','CELL mm','LOAD kOhm','C STOP deg','R STOP deg',''];
   const subvalues=[state.pathMM.toFixed(1),state.cellMM.toFixed(1),String(state.loadKOhm),
    state.crystalStop===null?'FREE':String(state.crystalStop),
    state.receiverStop===null?'FREE':String(state.receiverStop),''];
   c.fillStyle='#a9c9d2';c.font='32px sans-serif';c.fillText(sublabels[i],x,177,285);
   c.fillStyle='#f0f3df';c.font='bold 62px monospace';c.fillText(subvalues[i],x,242,285);
  }
  display.texture.needsUpdate=true;
 }

 // Conservative analytic envelope checks cover the full independent travel,
 // not merely sampled poses. Intended mounting and rail contacts are excluded.
 const halfNormal = state.variant==='wire-grid'
  ? G.sample.frameRadius : G.sample.dielectricThickness/2;
 const sampleR = Math.hypot(W/2,
  Math.max(...specimen.planeOffsets.map(Math.abs))+halfNormal);
 const sampleBottom=P[2]-height/2;
 const plateTop=G.crystalMount.z+G.crystalMount.thickness/2;
 const plateBottom=G.crystalMount.z-G.crystalMount.thickness/2;
 const armTop=arm.z+arm.thickness/2;
 const sourceNear=P[0]-G.source.mouth[0];
 const sourceCenter=sourceNear+H.length/2;
 const receiverCenter=G.receiverRadius+H.length/2;
 const hornBound=Math.hypot(H.length/2+2,Math.hypot(H.mouthWidth,H.mouthHeight)/2);
 const minimumSeparation=rad(180-144);
 const hornClearance=Math.sqrt(
  sourceCenter**2+receiverCenter**2
  -2*sourceCenter*receiverCenter*Math.cos(minimumSeparation)
 )-2*hornBound;
 const clearances={
  specimen_mount_radial:G.crystalMount.radius-sampleR,
  specimen_mount_vertical:sampleBottom-plateTop,
  spindle_hub:G.receiverHub.innerRadius-G.spindle.radius,
  arm_mount_vertical:plateBottom-armTop,
  specimen_source:sourceNear-sampleR,
  specimen_receiver:G.receiverRadius-sampleR,
  source_receiver_all_yaws:hornClearance,
  arm_console_all_yaws:
   arm.outerRadius*Math.sin(rad(G.receiverMin-8))
   -arm.width/2*Math.cos(rad(G.receiverMin-8))
   -(G.console.center[1]+G.console.size[1]/2),
  interplane:specimen.d-2*halfNormal,
  rotating_throat_bearing:28-Math.hypot(
   (H.throatWidth+(H.mouthWidth-H.throatWidth)*12/H.length)/2,
   (H.throatHeight+(H.mouthHeight-H.throatHeight)*12/H.length)/2),
  horn_roll_arm:P[2]-Math.hypot(H.mouthWidth,H.mouthHeight)/2-armTop
  ,bath_horn: bath.innerRadius-Math.hypot(G.receiverRadius+H.length+2,H.throatWidth/2),
  bath_console:Math.abs(G.console.center[1])-G.console.size[1]/2-bath.outerRadius,
  bridge_console:G.console.center[0]-G.console.size[0]/2-475,
  cell_separator_end:40-36,
  carriage_rail:34-24
 };
 let maxPenetration=0;
 function check() {
  maxPenetration=Math.max(maxPenetration,
   ...Object.values(clearances).map(gap=>Math.max(0,-gap)));
  if (state.crystalDeg<G.crystalMin || state.crystalDeg>G.crystalMax ||
      state.receiverDeg<G.receiverMin || state.receiverDeg>G.receiverMax)
   throw Error('Renderer angle outside verified travel');
 }
 function render(view=FRONT) {
  check();
  crystal.rotation.z=rad(getPose(state).crystal);
  specimenParts.forEach(p=>p.visible=!state.hardening||state.sampleMode==='LATTICE');mirror.visible=state.hardening&&state.sampleMode==='MIRROR';
  // receiverPose and the radial arm use the same geometry-defined yaw.
  receiver.rotation.z=receiverPose(state).yaw-Math.PI;
  receiverHorn.rotation.x=rad(getPose(state).roll);
  controls.crystal.rotation.z=-2*Math.PI*state.winding.crystal;
  controls.receiver.rotation.z=-2*Math.PI*state.winding.receiver;
  if(state.hardening){
   controls.polarization.rotation.z=-2*Math.PI*state.winding.polarization;
   controls.attenuation.rotation.z=-2*Math.PI*state.winding.attenuation;
   controls.path.rotation.z=-2*Math.PI*state.winding.path;
   controls.cell.rotation.z=-2*Math.PI*state.winding.cell;
   crystalStops.forEach(({a,pin})=>pin.position.z=state.crystalStop===a?0:-19);
   receiverStops.forEach(({a,pin})=>pin.position.z=state.receiverStop===a?0:-19);
   carriage.position.x=35+state.pathMM;
   piston.position.x=-109.5+state.cellMM;
   cellFluid.scale.x=Math.max(.001,state.cellMM);
   cellFluid.position.x=-110+state.cellMM/2;
   cellFluid.visible=state.cellMM>0;
  }
  controls.power.position.z=G.console.powerControl[2]-(state.power?1:0);
  // Power button has a one-millimetre well, below the console top.
  // Keep the physical button on its top seating plane instead of sinking it.
  controls.power.position.z=G.console.powerControl[2];
  lamp.color.set(state.power?'#74e6a7':'#20372e');
  lamp.emissive.set(state.power?'#245b38':'#000000');
  updateDisplay();
  stage.render(view);
 }
 check();
 return {
  ...stage, render,
  audit:()=>({
   max_recorded_penetration:maxPenetration,
   scope:'Conservative XY radial/horn envelopes and exact Z intervals over '
    +'all independent crystal and receiver angular bounds; includes specimen '
    +'planes, plate, spindle, hub, arm, horn supports and console separation. '
    +'Intended mounting contacts, fasteners and control assemblies excluded.'
  })
 };
}
