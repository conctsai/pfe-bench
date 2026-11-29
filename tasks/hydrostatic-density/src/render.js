import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {FRONT, G, TRANSFER_FRAME, transferHeadParts, bathInstrumentParts} from './geometry.js';
import {nativeIndication,halfExtents,boxClearance} from './physics.js';
import {caliperParts,caliperPose,caliperSupports} from './metrology.js';

export function makeRenderer(canvas, state, renderSize = [1280, 720]) {
 const stage = createStage(canvas, {renderSize});
 const h = hardware(stage), m = stage.materials, root = stage.root;
 const {box, cylinder, ring, bolt, texture, panel} = stage;
 const specimen = state.specimen;
 const wall = 3, floorThickness = 4;
 const railZ = Math.max(300, G.zMax + specimen.height + 78);
 const railEnds = [G.xMin - 80, G.xMax + 80];
 const gaugePosition = [-310, -12, 177];
 const shells = [], fluids = [], levels = [], supportBounds = [], bathBounds = [];
 let maxPenetration = 0, fluidKey = '', destroyed = false;
 const thermalDisplays=[], thermostatKnobs=[], standards=[];

 const alloy = stage.mat('#9caeb9', .78, .31);
 const brushed = texture(256, 256, c => {
  c.fillStyle = '#a7b7c1'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i++) {
   c.fillStyle = `rgba(255,255,255,${.025 + (i * 17 % 13) / 180})`;
   c.fillRect(0, i, 256, 1);
  }
 });
 if (brushed) alloy.map = brushed.texture;
 const glass = stage.mat('#d0ecf0', .04, .13);
 Object.assign(glass, {transparent:true, opacity:.16, depthWrite:false,
  side:THREE.DoubleSide});
 const water = stage.mat('#86bfcb', .02, .22);
 Object.assign(water, {transparent:true, opacity:.20, depthWrite:false,
  side:THREE.DoubleSide});
 const red = stage.mat('#b65540', .3, .4);

 function group(parent = root, pos = [0, 0, 0]) {
  const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g;
 }
 function text(s, size, pos, parent = root, color = '#23323b') {
  return h.print(parent, s, size, pos, color, 'y');
 }
 function ringY(parent, inner, outer, length, pos, material) {
  const o = ring(parent, inner, outer, length, pos, material, 'z');
  o.geometry.rotateX(Math.PI / 2); return o;
 }
 function shell(size, pos, material = glass) {
  box(root, size, pos, material);
  shells.push({size, pos});
 }
 function rectangle(x0, x1, y0, y1, Shape = THREE.Shape) {
  const s = new Shape();
  s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1);
  s.lineTo(x0, y1); s.closePath(); return s;
 }

 // The tank's rendered inner faces are exactly the world's aperture boundaries.
 box(root, [860, 370, 18], [-55, 65, -13], m.bench);
 h.housing(root, [810, 252, 12], [-55, 55, 10], alloy, 12);
 for (const x of [-420, 310]) for (const y of [-45, 155]) {
  cylinder(root, 15, 8, [x, y, 0], m.rubber);
  cylinder(root, 11, 5, [x, y, 5], m.steel);
 }
 G.tankX.forEach((x, i) => {
  const W = G.insideWidth, D = G.insideDepth;
  const height = G.rimZ - G.floorZ, z = (G.rimZ + G.floorZ) / 2;
  shell([W + 2 * wall, D + 2 * wall, floorThickness],
   [x, G.tankY, G.floorZ - floorThickness / 2]);
  for (const side of [-1, 1]) {
   shell([wall, D + 2 * wall, height],
    [x + side * (W + wall) / 2, G.tankY, z]);
   shell([W, wall, height],
    [x, G.tankY + side * (D + wall) / 2, z]);
   box(root, [W + 2 * wall, 2, 2],
    [x, G.tankY + side * (D / 2 + wall), G.rimZ], alloy);
   box(root, [2, D + 2 * wall, 2],
    [x + side * (W / 2 + wall), G.tankY, G.rimZ], alloy);
  }
  box(root, [W + 12, D + 12, 2], [x, G.tankY, G.floorZ - 5], m.rubber);
  for (const sx of [-1, 1]) for (const sy of [-1, 1])
   box(root, [3, 3, height], [x + sx * (W / 2 + wall),
    G.tankY + sy * (D / 2 + wall), z], alloy);
  fluids.push(group());
  levels.push(group());
  if (i === 0) {
   box(root, [94, 1.2, 19], [x, G.tankY - D / 2 - wall - .8, 42], m.white);
   text('WATER', [90, 10],
    [x, G.tankY - D / 2 - wall - 1.5, 42]);
  }
  const instruments=bathInstrumentParts(i),housing=instruments[2];
  for(const part of instruments){
   const [width,,length]=part.size;
   if(part.kind==='cylinder')cylinder(root,width/2,length,part.pos,m.steel);
   else if(part.kind==='ring')ring(root,part.innerRadius,width/2,length,part.pos,alloy,'z');
   else box(root,part.size,part.pos,part===housing?m.black:alloy);
   bathBounds.push(part);
  }
  const displayPosition=[housing.pos[0],housing.pos[1]-housing.size[1]/2-.5,housing.pos[2]];
  const thermometer=texture(384,160,()=>{});
  panel(root,[39,16],displayPosition,thermometer,'y');
  thermalDisplays.push(thermometer);
  text('C', [38,6],[displayPosition[0],displayPosition[1]-.1,159]);
 });

 // Rear uprights, twin rails and a travelling hoist carriage.
 for (const x of railEnds) {
  box(root, [52, 50, 8], [x, 116, 20], m.black);
  for (const dx of [-18, 18]) for (const dy of [-16, 16])
   bolt(root, [x + dx, 116 + dy, 24.6], 3);
  cylinder(root, 12, railZ - 24, [x, 116, (railZ + 24) / 2], alloy);
  supportBounds.push({size:[32,32,railZ-24],pos:[x,116,(railZ+24)/2]});
  for (const z of [36, railZ - 14]) {
   cylinder(root, 16, 15, [x, 116, z], m.black);
   bolt(root, [x, 99.5, z], 3, 'y');
  }
  box(root, [34, 124, 20], [x, 68, railZ], m.black);
 }
 for (const y of [30, 90]) {
  cylinder(root, 6, railEnds[1] - railEnds[0], [0, y, railZ], m.steel, 'x');
  supportBounds.push({size:[railEnds[1]-railEnds[0],12,12],pos:[0,y,railZ]});
  for (const x of railEnds) ring(root, 6, 11, 6, [x, y, railZ], alloy, 'x');
 }
 cylinder(root, 3, railEnds[1] - railEnds[0], [0, 60, railZ + 15], alloy, 'x');
 const carriage = group();
 box(carriage, [54, 92, 8], [0, 60, railZ + 7], alloy);
 ring(carriage, 3.15, 6, 20, [0,60,railZ+15], alloy, 'x');
 for (const y of [30, 90])
  ring(carriage, 6.12, 11, 44, [0, y, railZ], m.black, 'x');
 for (const y of [44,76]) box(carriage,[12,6,25],[0,y,railZ+23.5],m.blue);
 const spool = group(carriage, [0, 60, railZ + 36]);
 cylinder(spool, 13, 26, [0, 0, 0], m.black, 'y');
 for (const y of [-14, 14]) cylinder(spool, 19, 2, [0, y, 0], alloy, 'y');
 for (let y = -11; y <= 11; y += 2)
  ringY(spool, 12.8, 13.6, .8, [0, y, 0], m.steel);
 box(carriage, [30, 24, 28], [0, 60, railZ - 27], m.blue);
 text('LOAD CELL', [26, 5], [0, 47.8, railZ - 27], carriage, '#f1f4f2');
 cylinder(carriage, 4, 8, [0, 60, railZ - 45], m.steel);
 const cableTop = G.cableTop;
 const suspension = cylinder(root, G.wireRadius, 1, [0, G.tankY, 0], m.steel);
 const hook=ring(root,G.wireRadius,4,3,[0,G.tankY,0],m.black,'z');
 const sample = group();
 if (specimen.kind === 'cylinder') {
  cylinder(sample, specimen.radius, specimen.height,
   [0, 0, specimen.height / 2], alloy);
 } else {
  box(sample, [specimen.width, specimen.depth, specimen.height],
   [0, 0, specimen.height / 2], alloy);
 }

 // A genuine spatial ruler, not an inferred specimen dimension.
 const rulerHeight = G.zMax + 30 - G.floorZ;
 box(root, [25, 3, rulerHeight], [railEnds[1] - 9, 10,
  G.floorZ + rulerHeight / 2], m.white);
 for (let z = Math.ceil(G.floorZ); z <= G.zMax + 30; z++) {
  const major = z % 10 === 0, middle = z % 5 === 0;
  box(root, [major ? 10 : middle ? 7 : 4, .2, major ? .45 : .25],
   [railEnds[1] - 20 + (major ? 5 : middle ? 3.5 : 2), 8.35, z], m.ink);
  if (major) text(String(z / 10), [9, 4.5], [railEnds[1] - 3, 8.2, z]);
 }
 text('cm', [12, 6], [railEnds[1] - 8, 8.2, G.zMax + 40]);

 // Operator controls have real, ray-testable surfaces.
 box(root, [342, 52, 39], [0, -79, 36], m.blue);
 const traverse = stage.knob(root, [-65, -111, 39], 17, 'y');
 const hoist = stage.knob(root, [65, -111, 39], 17, 'y');
 stage.register('traverse', traverse, ['turn']);
 stage.register('hoist', hoist, ['turn']);
 text('TRAVERSE', [62, 8], [-65, -105.2, 62]);
 text('HOIST', [52, 8], [65, -105.2, 62]);
 const sampleKey = cylinder(root, 9, 6, [0,-111,40], m.white, 'y');
 stage.register('sample', sampleKey, ['press']);
 text('SAMPLE LATCH', [65,7], [0,-105.2,61]);
 box(root,[54,54,8],[270,60,28],m.black);
 text('PARK', [32,6], [270,29,28]);
 for(const [i,x] of [[0,-137],[1,137]]) {
  const knob=stage.knob(root,[x,-111,39],15,'y');
  stage.register(i?'liquidHeat':'waterHeat',knob,['turn']);
  thermostatKnobs.push(knob);
  text(i?'TEST C':'WATER C',[59,8],[x,-105.2,62]);
  for(let j=0;j<=12;j++){
   const a=(-135+270*j/12)*Math.PI/180;
   box(root,[.7,.3,3],[x+21*Math.sin(a),-105.5,39+21*Math.cos(a)],m.white);
   if(j%3===0)text(String(28+2*j),[9,5],
    [x+27*Math.sin(a),-105.7,39+27*Math.cos(a)],root,'#edf1ee');
  }
 }
 // A rail-mounted transfer gripper carries the released sample above the rims.
 const transferHead=group();
 const headParts=transferHeadParts(specimen);
 const headMeshes=headParts.map(part=>part.kind==='cylinder'?
  cylinder(transferHead,part.size[0]/2,part.size[2],part.pos,m.steel):
  box(transferHead,part.size,part.pos,part.size[2]>3?m.black:alloy));
 for(const part of TRANSFER_FRAME)box(root,part.size,part.pos,alloy);
 // Calibrated effective-force standards, offloaded onto independent shelves.
 box(root,[114,58,8],[-366,104,250],m.black);
 for(let i=1;i<4;i++){
  const x=-426+i*30,g=group(root,[x,104,264]);
  cylinder(g,11,8+i*7,[0,0,(8+i*7)/2],alloy);
  ring(g,3,5,3,[0,0,10+i*7],m.black,'z');
  text(String(G.standardLoads[i])+' g',[24,6],[0,-11.3,6+i*3],g,'#f1f4f2');
  standards.push(g);
  cylinder(root,1.2,49,[x,104,298],m.steel);
 }
 const standardKnob=stage.knob(root,[-367,-42,59],12,'y');
 stage.register('standard',standardKnob,['turn']);
 text('STD',[118,7],[-367,-35,78]);
 const clutch=cylinder(root,8,6,[-271,-42,59],m.white,'y');
 stage.register('clutch',clutch,['press']);
 text('CELL CLUTCH',[59,7],[-271,-35,78]);
 const caliperSupportMeshes=caliperSupports(state.x).map(part=>
  box(root,part.size,part.pos,alloy));
 const calipers=[0,1,2].map(i=>{
  const tool=group(),parts=caliperParts(i,state.caliperGap[i],0,state.x);
  const meshes=parts.map(part=>box(tool,part.size,part.pos,alloy));
  const knob=stage.knob(root,i===0?[-205,-68,70]:i===1?[-258,27,70]:
   [182,-68,70],9,'y');
  const id=['boreX','boreY','wireCaliper'][i];
  stage.register(id,knob,i<2?['turn','press']:['turn']);
  text(['X','Y','d'][i],[16,6],i===0?[-205,-61,89]:
   i===1?[-258,34,89]:[182,-61,89]);
  const d=texture(512,160,()=>{});
  const screen=panel(root,[24,8],[0,0,0],d,'z');
  return {meshes,d,screen,knob};
 });
 h.cable(root, [[-108,-65,43],[-170,-65,30],[-245,-45,30],[-310,15,125]],
  m.rubber, 2);
 cylinder(root, 10, 104, [-310, 21, 73], alloy);
 box(root, [86, 65, 8], [-310, 21, 22], m.black);

 const gauge = group(root, gaugePosition);
 let display = null, needle = null;
 const auxiliary=texture(900,280,()=>{});
 box(gauge,[146,16,44],[0,0,-72],m.black);
 panel(gauge,[139,38],[0,-9,-72],auxiliary,'y');
 if (state.variant === 'digital') {
  box(gauge, [148, 36, 88], [0, 0, 0], m.blue);
  box(gauge, [131, 2, 58], [0, -19, 3], m.black);
  display = texture(1024, 384, () => {});
  panel(gauge, [122, 46], [0, -20.2, 4], display, 'y');
  text('g', [69, 9], [0, -18.2, 34], gauge, '#f0f4ef');
  text('500 g', [123, 8], [0, -18.2, -34],
   gauge, '#f0f4ef');
  for (const x of [-66, 66]) for (const z of [-35, 35])
   bolt(gauge, [x, -18.8, z], 2.2, 'y');
 } else {
  cylinder(gauge, 73, 30, [0, 0, 0], m.black, 'y');
  ringY(gauge, 65, 73, 6, [0, -17, 0], alloy);
  const face = texture(1024, 1024, c => {
   c.clearRect(0,0,1024,1024);
   c.fillStyle = '#f1eee1'; c.beginPath();
   c.arc(512,512,510,0,2*Math.PI); c.fill();
   const point = (a, r) => [512 + r * Math.cos(a), 512 - r * Math.sin(a)];
   for (let i = 0; i <= 100; i++) {
    const a = (225 - 270 * i / 100) * Math.PI / 180;
    const major = i % 10 === 0, p = point(a, 451);
    const q = point(a, major ? 389 : i % 2 === 0 ? 413 : 430);
    c.strokeStyle = '#172a32'; c.lineWidth = major ? 4 : 2;
    c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke();
    if (major) {
     c.font = '40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
     c.fillStyle = '#172a32'; c.fillText(String(i * 5), ...point(a, 342));
    }
   }
   c.textAlign = 'center'; c.fillStyle = '#24353d';
   c.font = '44px sans-serif'; c.fillText('g', 512, 680);
   c.font = '27px sans-serif'; c.fillText('LOAD • 500 g', 512, 744);
  });
  const plate=panel(gauge, [129, 129], [0, -20.2, 0], face, 'y');
  if(plate){
   plate.material.transparent=true;
   plate.material.depthWrite=false;
   plate.castShadow=false;
  }
  needle = group(gauge, [0, -21, 0]); needle.rotation.x = Math.PI / 2;
  const blade = new THREE.Shape();
  blade.moveTo(-11,-1.7); blade.lineTo(56,0); blade.lineTo(-11,1.7); blade.closePath();
  stage.mesh(needle, new THREE.ShapeGeometry(blade), red);
  cylinder(gauge, 4, 2, [0, -22, 0], m.black, 'y');
 }

 function clear(g) {
  for (const o of [...g.children]) { o.geometry?.dispose(); g.remove(o); }
 }
 function fluidSlab(g, tankX, bottom, top, hole) {
  if (top - bottom <= 1e-8) return;
  const s = rectangle(tankX - G.insideWidth / 2, tankX + G.insideWidth / 2,
   G.tankY - G.insideDepth / 2, G.tankY + G.insideDepth / 2);
  if (hole) {
   const p = new THREE.Path();
   if (hole==='wire' || specimen.kind === 'cylinder')
    p.absarc(state.x, G.tankY, hole==='wire'?G.wireRadius:state.body.radius, 0, 2 * Math.PI, true);
   else {
    const w=state.body.width/2,d=state.body.depth/2;
    p.moveTo(state.x-w,G.tankY-d); p.lineTo(state.x-w,G.tankY+d);
    p.lineTo(state.x+w,G.tankY+d); p.lineTo(state.x+w,G.tankY-d); p.closePath();
   }
   s.holes.push(p);
  }
  const geometry = new THREE.ExtrudeGeometry(s,
   {depth:top-bottom, bevelEnabled:false, curveSegments:64, steps:1});
  geometry.translate(0, 0, bottom);
  const o = new THREE.Mesh(geometry, water); o.renderOrder = 1; g.add(o);
 }
 function updateFluids() {
  const key = [state.x, state.z, state.body.scale, ...state.surface,state.attached].join('|');
  if (key === fluidKey) return;
  fluidKey = key;
  G.tankX.forEach((x, i) => {
   clear(fluids[i]); clear(levels[i]);
   const top = state.surface[i], bottom = G.floorZ;
   const [rx,ry]=halfExtents(state.body);
   const contained = Math.abs(state.x-x)+rx <= G.insideWidth/2 + 1e-8 &&
    ry <= G.insideDepth/2;
   const tip=state.z+specimen.height,bodyBottom=tip-state.body.height;
   const a = Math.max(bottom, bodyBottom), b = Math.min(top, tip);
   if (state.attached && contained && b > a) {
    fluidSlab(fluids[i], x, bottom, a, false);
    fluidSlab(fluids[i], x, a, b, 'body');
    fluidSlab(fluids[i], x, b, top, 'wire');
   } else if(Math.abs(state.x-x)+G.wireRadius<=G.insideWidth/2 && top>tip){
    fluidSlab(fluids[i],x,bottom,tip,false);
    fluidSlab(fluids[i],x,tip,top,'wire');
   } else fluidSlab(fluids[i], x, bottom, top, false);
   const line = new THREE.Mesh(new THREE.BoxGeometry(G.insideWidth, .35, .35), water);
   line.position.set(x, G.tankY-G.insideDepth/2+.2, top);
   line.renderOrder = 2; levels[i].add(line);
  });
 }
 function penetration({size:s, pos:p}) {
  const pose=state.samplePose,body=state.body;
  const dz = Math.min(pose.z+body.height,p[2]+s[2]/2)-Math.max(pose.z,p[2]-s[2]/2);
  if (dz <= 0) return 0;
  let horizontal;
  if (specimen.kind === 'cylinder') {
   const dx = Math.abs(pose.x-p[0])-s[0]/2, dy = Math.abs(G.tankY-p[1])-s[1]/2;
   horizontal = dx <= 0 && dy <= 0 ? body.radius-Math.max(dx,dy) :
    body.radius-Math.hypot(Math.max(0,dx),Math.max(0,dy));
  } else {
   horizontal = Math.min(
    Math.min(pose.x+body.width/2,p[0]+s[0]/2)-Math.max(pose.x-body.width/2,p[0]-s[0]/2),
    Math.min(G.tankY+body.depth/2,p[1]+s[1]/2)-Math.max(G.tankY-body.depth/2,p[1]-s[1]/2));
  }
  return Math.max(0, Math.min(dz, horizontal));
 }
 function audit() {
  const tip=state.z+specimen.height;
  const wireBounds={size:[2*G.wireRadius,2*G.wireRadius,cableTop-tip],
   pos:[state.x,G.tankY,(cableTop+tip)/2]};
  const tools=state.caliperGap.map((gap,i)=>
   caliperParts(i,gap,state.caliperTravel[i],state.x));
  const toolBounds=tools.flat(),mountBounds=caliperSupports(state.x);
  const fixedBounds=[...shells,...supportBounds,...TRANSFER_FRAME,...bathBounds,...mountBounds];
  const toolClearance=Math.min(...tools.flatMap((parts,i)=>
   parts.flatMap(part=>[...fixedBounds,wireBounds,...tools.slice(i+1).flat()]
    .map(obstacle=>boxClearance(part,obstacle)))));
  const obstacles=[...fixedBounds,...toolBounds,wireBounds];
  const pose=state.samplePose;
  const [hx,hy]=halfExtents(state.body);
  const bodyBounds={size:[2*hx,2*hy,state.body.height],
   pos:[pose.x,G.tankY,pose.z+state.body.height/2]};
  const headBounds=transferHeadParts(state.body,pose.z).map(part=>({size:part.size,
   pos:[part.pos[0]+pose.x,part.pos[1],part.pos[2]+pose.z+state.body.height+8]}));
  const headClearance=state.transfer?
   Math.min(...headBounds.flatMap(part=>
    [...obstacles,bodyBounds].map(o=>boxClearance(part,o)))):null;
  const current = Math.max(0,...obstacles.map(penetration),
   headClearance===null?0:-headClearance,-toolClearance);
  maxPenetration = Math.max(maxPenetration, current);
  const [rx,ry]=state.attached?halfExtents(state.body):[G.wireRadius,G.wireRadius];
  const clearance = Math.max(...G.tankX.map(x =>
   Math.min(G.insideWidth/2-Math.abs(state.x-x)-rx, G.insideDepth/2-ry)));
  const bottom=state.attached?state.samplePose.z:state.z+specimen.height;
  const freeboard = state.surface.map(z => G.rimZ-z);
  const cableBottom = suspension.position.z-suspension.scale.z/2;
  return {
   max_recorded_penetration:maxPenetration, current_penetration:current,
   nonpenetration_ok:current <= .01, aperture_clearance_mm:clearance,
   transfer_head_clearance_mm:headClearance,
   caliper_clearance_mm:toolClearance,
   lowered_aperture_ok:bottom >= G.rimZ || clearance >= -.01,
   floor_clearance_mm:bottom-G.floorZ, liquid_freeboard_mm:freeboard,
   liquid_containment_ok:freeboard.every((v,i) => v >= 0 && state.surface[i] >= G.floorZ),
   cable_attachment_error_mm:Math.abs(cableBottom-(state.z+specimen.height)),
   gauge_in_range:Number.isFinite(state.gaugeG) && state.gaugeG >= -50 && state.gaugeG <= 500
  };
 }
 function render(view = FRONT) {
  if (destroyed) return;
  sample.position.set(state.samplePose.x,G.tankY,state.samplePose.z);
  sample.scale.setScalar(state.body.scale??1);
  transferHead.visible=!!state.transfer;
  transferHead.position.set(state.samplePose.x,0,state.samplePose.z+state.body.height+8);
  transferHeadParts(state.body,state.samplePose.z).forEach((part,i)=>{
   headMeshes[i].position.set(...part.pos);
   headMeshes[i].scale.set(...part.size.map((v,axis)=>v/headParts[i].size[axis]));
  });
  carriage.position.x = state.x;
  caliperSupports(state.x).forEach((part,i)=>caliperSupportMeshes[i].position.set(...part.pos));
  hook.position.set(state.x,G.tankY,state.z+specimen.height+1.5);
  const top = state.z+specimen.height, length = cableTop-top;
  suspension.scale.z = length; suspension.position.set(state.x, G.tankY, (top+cableTop)/2);
  h.spin(traverse, -state.winding.traverse * 2 * Math.PI);
  h.spin(hoist, -state.winding.hoist * 2 * Math.PI);
  spool.rotation.y = state.winding.hoist * 2 * Math.PI;
  standards.forEach((g,i)=>g.position.z=264-state.weightTravel[i+1]*8);
  h.spin(standardKnob,-state.standard*Math.PI/2);
  thermostatKnobs.forEach((k,i)=>h.spin(k,-(state.setC[i]-28)/24*1.5*Math.PI));
  calipers.forEach((tool,i)=>{
   const parts=caliperParts(i,state.caliperGap[i],state.caliperTravel[i],state.x);
   parts.forEach((part,j)=>tool.meshes[j].position.set(...part.pos));
   const pose=caliperPose(i,state.caliperTravel[i],state.x),housing=parts[1];
   tool.screen.position.set(housing.pos[0],housing.pos[1],housing.pos[2]+7.6);
   tool.screen.rotation.z=pose.angle;
   const c=tool.d.canvas.getContext('2d');
   c.fillStyle='#cfdfd5';c.fillRect(0,0,512,160);
   c.fillStyle='#142c24';c.font='90px monospace';c.textAlign='center';c.textBaseline='middle';
   c.fillText(state.caliperGap[i].toFixed(2)+' mm',256,80);tool.d.texture.needsUpdate=true;
  });
  for(let i=0;i<2;i++){
   const d=thermalDisplays[i];if(!d)continue;
   const c=d.canvas.getContext('2d');
   c.fillStyle='#cfdfd5';c.fillRect(0,0,384,160);
   c.fillStyle='#142c24';c.font='116px monospace';c.textAlign='center';c.textBaseline='middle';
   c.fillText(state.bathRead[i].toFixed(1),192,82);d.texture.needsUpdate=true;
  }
  if(auxiliary){
   const c=auxiliary.canvas.getContext('2d');
   c.fillStyle='#cfdfd5';c.fillRect(0,0,900,280);
   c.fillStyle='#142c24';c.font='70px monospace';c.textAlign='left';c.textBaseline='top';
   c.fillText('CELL '+state.cellRead.toFixed(1)+' C',24,15);
   c.fillText('BODY '+state.sampleRead.toFixed(1)+' C',24,100);
   c.font='50px monospace';
   c.fillText(state.isolated?'CLUTCH: OPEN':'CLUTCH: LOAD',24,200);
   auxiliary.texture.needsUpdate=true;
  }
  if (display) {
   const c = display.canvas.getContext('2d');
   c.fillStyle = '#c5d6bf'; c.fillRect(0,0,1024,384);
   c.fillStyle = '#172b25'; c.font = '240px monospace'; c.textAlign = 'right';
   c.textBaseline = 'middle';
   const value = state.gaugeG < -50 || state.gaugeG > 500 ? 'OL' :
    nativeIndication(state.gaugeG,state.variant).toFixed(1);
   c.fillText(value, 920, 200); display.texture.needsUpdate = true;
  }
  if (needle) needle.rotation.z =
   (225-270*Math.max(0,Math.min(500,state.gaugeG))/500)*Math.PI/180;
  updateFluids(); audit(); stage.render(view);
 }
 return {...stage, render, audit, destroy() {
  if (!destroyed) { destroyed = true; stage.destroy(); }
 }};
}

export function meterView() {
 return {horizontal:0,vertical:0,zoom:4.0,target:[-310,-32.2,157]};
}

export function caliperView(state,index) {
 const part=caliperParts(index,state.caliperGap[index],state.caliperTravel[index],state.x)[1];
 return {horizontal:index===2?-90:0,vertical:index===2?40:72,zoom:9,
  target:[part.pos[0],part.pos[1],part.pos[2]+7.6]};
}

export function thermometerView(index) {
 const housing=bathInstrumentParts(index)[2];
 return {horizontal:0,vertical:0,zoom:8,
  target:[housing.pos[0],housing.pos[1]-housing.size[1]/2-.5,housing.pos[2]]};
}
