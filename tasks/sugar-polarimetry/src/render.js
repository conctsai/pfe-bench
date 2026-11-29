import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, layout, cellPositions} from './geometry.js';

const TAU = 2 * Math.PI;
const cellText = {blank: 'B  WATER', standard: 'S  100.0 g/L', sample: 'U  UNKNOWN'};
const signed = x => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2)}°`;

export function makeRenderer(canvas, state, renderSize, read) {
 const stage = createStage(canvas, {renderSize}), h = hardware(stage);
 const {root, materials: m, box, cylinder, ring, texture, panel} = stage;
 const L = layout(state), compact = state.variant === 'module';
 const teal = stage.mat('#245965', 0.42, 0.4);
 const plum = stage.mat('#4b405a', 0.3, 0.45);
 const cream = stage.mat('#e8e2cf', 0.13, 0.68);
 const brass = stage.mat('#bc9149', 0.7, 0.28);
 const orange = stage.mat('#cc7932', 0.2, 0.5);
 const green = stage.mat('#315d49', 0.1, 0.5);
 const bodyMat = compact ? plum : teal;
 const displays = [], controls = {}, keys = {};
 function decal(face) {
  if (face) {
   face.material.polygonOffset = true;
   face.material.polygonOffsetFactor = -2; face.material.polygonOffsetUnits = -2;
   face.castShadow = false;
  }
  return face;
 }
 const print = (text, size, pos, color = '#263a42', axis = 'z', parent = root) =>
  decal(h.print(parent, text, size, pos, color, axis));

 box(root, G.table.size, G.table.center, m.bench);
 box(root, [1034, 12, 16], [550, 294, 1], m.black);
 print('SUGAR POLARIMETRY', [270, 12], [550, -300.2, -14], '#26343c', 'y');
 const enclosure = h.housing(root, L.body.size, L.body.center, bodyMat, compact ? 18 : 8);
 box(root, [L.body.size[0] - 8, L.body.size[1] - 8, 1],
  [L.body.center[0], L.body.center[1], L.body.top + 0.5], cream);
 print(compact ? 'P-100' : 'P-200',
  [compact ? 287 : 384, compact ? 10 : 8], [compact ? 711 : 650, compact ? 143 : -45, L.body.top + 1.2]);
 for (let i = 0; i < 12; i++) box(root, [1, 6, 13],
  [L.body.center[0] + L.body.size[0] / 2 + 0.15, L.body.center[1] - 60 + 10 * i, L.body.top - 25], m.ink);
 for (const dx of [-1, 1]) for (const dy of [-1, 1]) stage.bolt(root,
  [L.body.center[0] + dx * (L.body.size[0] / 2 - 13), L.body.center[1] + dy * (L.body.size[1] / 2 - 13), L.body.top + 1.3], 2);

 function dynamicPanel(pos, size, draw) {
  box(root, [size[0] + 9, size[1] + 9, 4], [pos[0], pos[1], pos[2] - 2], m.black);
  const t = texture(1200, Math.round(1200 * size[1] / size[0]), () => {});
  const face = panel(root, size, [pos[0], pos[1], pos[2] + 0.1], t);
  decal(face);
  if (t) displays.push({t, draw});
 }
 dynamicPanel(L.screen.center, L.screen.size, (c, d) => {
  const w = c.canvas.width, ht = c.canvas.height;
  c.fillStyle = d.power ? '#cfe0c4' : '#829183'; c.fillRect(0, 0, w, ht);
  c.strokeStyle = '#60755f'; c.lineWidth = 3; c.strokeRect(10, 10, w - 20, ht - 20);
  c.fillStyle = d.power ? '#183b31' : '#435849';
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = `600 ${ht * 0.102}px sans-serif`; c.fillText('θ', w * 0.04, ht * 0.13);
  c.textAlign = 'right'; c.fillText(state.hardened ? `${d.cell.toUpperCase()}  ${d.fillLabel}` : cellText[d.cell], w * 0.96, ht * 0.13);
  c.font = `600 ${ht * 0.37}px monospace`; c.fillText(d.power ? signed(d.angleDeg) : 'OFF', w * 0.94, ht * 0.425);
  c.textAlign = 'left'; c.font = `${ht * 0.114}px monospace`;
  c.fillText(d.power ? `L  ${(state.hardened?d.leftMV:d.leftPct).toFixed(3)} ${state.hardened?'mV':'%'}` : 'L  ———', w * 0.05, ht * 0.69);
  c.fillText(d.power ? `R  ${(state.hardened?d.rightMV:d.rightPct).toFixed(3)} ${state.hardened?'mV':'%'}` : 'R  ———', w * 0.54, ht * 0.69);
  c.fillRect(w * 0.04, ht * 0.78, w * 0.92, 1.5);
  c.font = `${ht * 0.069}px sans-serif`;
  if(state.hardened) {
   c.fillText(`T1 ${d.temperaturesC[0].toFixed(2)}  T2 ${d.temperaturesC[1].toFixed(2)}  T3 ${d.temperaturesC[2].toFixed(2)} °C  SET ${d.jacketC.toFixed(1)} °C`, w * 0.045, ht * 0.84);
   c.fillText(`${d.detectorLabel}  ${d.spectrumLabel}  X ${d.carriageReading.toFixed(1)}${compact?'°':'mm'}  Q ${d.flowMLS.toFixed(2)} mL/s  ${d.pump?'ON':'OFF'}`, w * 0.045, ht * 0.94);
  } else c.fillText(`${d.temperatureC.toFixed(2)}°C`, w * 0.045, ht * 0.91);
 });

 for (const id of ['coarse', 'fine']) {
  const p = L.controls[id];
  const dial = texture(320, 320, c => {
   c.clearRect(0, 0, 320, 320); c.strokeStyle = '#33464b'; c.lineWidth = 2;
   for (let i = 0; i < 50; i++) {
    const a = i * TAU / 50, r = i % 5 ? 143 : 136;
    c.beginPath(); c.moveTo(160 + r * Math.sin(a), 160 + r * Math.cos(a));
    c.lineTo(160 + 152 * Math.sin(a), 160 + 152 * Math.cos(a)); c.stroke();
   }
  });
  const d = panel(root, [58, 58], [p[0], p[1], L.body.top + 1.1], dial);
  if (d) { decal(d); d.material.transparent = true; d.material.depthWrite = false; d.userData.ignoreRay = true; }
  const k = h.dialKnob(root, p, 20); stage.register(id, k, ['turn']); controls[id] = k;
  print(id === 'coarse' ? `COARSE  ${G.coarseDegPerTurn}° / rev` : `FINE  ${G.fineDegPerTurn.toFixed(2)}° / rev`, [compact ? 92 : 106, 8],
   [p[0], p[1] - 37, L.body.top + 1.2]);
 }
 if(state.hardened&&!compact)
  h.housing(root,[50,60,24],[392,-160,95],teal,4);
 if(state.hardened)for(const id of ['fill','temperature','detector','spectrum']) {
  const p=L.controls[id],k=h.dialKnob(root,p,16);stage.register(id,k,['turn']);
  print(id==='fill'?'FILL':id==='detector'?'DETECTOR':id==='spectrum'?'λ nm':'JACKET °C',
   [id==='spectrum'?40:65,7],[p[0],p[1]-26,L.body.top+1.2]);
  if(id==='detector') {
   print('0 DARK / 1 PHOTO',[76,5.5],[p[0],p[1]+25,L.body.top+1.2]);
   print('2 1% / 3 4% / 4 10%',[82,5.5],[p[0],p[1]+35,L.body.top+1.2]);
  }
 }
 if(state.hardened) {
  const p=L.controls.pump,g=new THREE.Group();g.position.set(...p);root.add(g);
  cylinder(g,11,2,[0,0,-1],m.black);cylinder(g,8.5,4,[0,0,1],green);
  stage.register('pump',g,['press']);
  print('PUMP ON / OFF',[82,7],[p[0],p[1]-22,L.body.top+1.2]);
 }
 for (const id of G.cells) {
  const p = L.controls[id], g = new THREE.Group(); g.position.set(...p); root.add(g);
  cylinder(g, 11, 2, [0, 0, -1], m.black);
  const key = cylinder(g, 8.5, 4, [0, 0, 1], id === 'standard' ? brass : id === 'sample' ? orange : m.white);
  stage.register(id, g, ['press']); keys[id] = key;
  print(cellText[id], [compact ? 77 : 88, 7.2], [p[0], p[1] - 20, L.body.top + 1.2]);
  const lm = stage.mat('#33433a'); cylinder(root, 2.5, 1, [p[0] + 17, p[1], L.body.top + 1.5], lm);
  keys[id].userData.lamp = lm;
 }
 const pp = L.controls.power, powerGroup = new THREE.Group(); powerGroup.position.set(...pp); root.add(powerGroup);
 cylinder(powerGroup, 12, 2, [0, 0, -1], m.metal); cylinder(powerGroup, 9, 4, [0, 0, 1], green);
 stage.register('power', powerGroup, ['press']);
 print('LAMP', [51, 8], [pp[0], pp[1] - 26, L.body.top + 1.2]);
 const powerLamp = stage.mat('#283b31'); cylinder(root, 3.5, 2, [pp[0], pp[1] + 23, L.body.top + 2], powerLamp);
 let referenceWheel=null, referenceUpper=null, referenceLower=null, mixerBody=null;
 let spectralWheel=null,spectralUpper=null,spectralLower=null;
 if(state.hardened) {
  referenceWheel=new THREE.Group();referenceWheel.position.set(265,-118,29);root.add(referenceWheel);
  const disk=new THREE.Shape();disk.absarc(0,0,47,0,TAU,false);
  for(let i=0;i<5;i++) {
   const a=-Math.PI/2+i*TAU/5,x=31*Math.cos(a),y=31*Math.sin(a);
   const hole=new THREE.Path();hole.absarc(x,y,8,0,TAU,true);disk.holes.push(hole);
   const filter=stage.mat(i<2?'#151719':'#3f4251',0,0.15);
   filter.transparent=i>=2;filter.opacity=i<2?1:1-[.01,.04,.10][i-2];
   if(i!==1)cylinder(referenceWheel,8,0.5,[x,y,0],filter);
   const at=[40*Math.cos(a),40*Math.sin(a),1.8];
   print(['0','PHOTO','1%','4%','10%'][i],[i===1?19:12,5],at,'#ece9dd','z',referenceWheel);
  }
  const geo=new THREE.ExtrudeGeometry(disk,{depth:3,bevelEnabled:false,curveSegments:48});
  geo.translate(0,0,-1.5);stage.mesh(referenceWheel,geo,m.black,[0,0,0]);
  cylinder(root,3,14,[265,-118,22],brass);
  referenceLower=cylinder(root,7.5,8,[265,-149,20],teal);
  referenceUpper=cylinder(root,7.5,8,[265,-149,38],teal);
  for(const x of [209,321])box(root,[8,8,35],[x,-118,17.5],teal);
  box(root,[120,8,5],[265,-118,5],teal);
  h.cable(root,[[237,85,130],[237,10,12],[265,-149,12]],m.rubber,1.3);
  h.cable(root,[[265,-149,43],[307,-163,43],[415,-163,70]],m.rubber,1.3);
 }
 if(state.hardened) {
  spectralWheel=new THREE.Group();spectralWheel.position.set(125,-118,29);root.add(spectralWheel);
  const disk=new THREE.Shape();disk.absarc(0,0,38,0,TAU,false);
  for(let i=0;i<4;i++) {
   const a=-Math.PI/2+i*TAU/4,x=23*Math.cos(a),y=23*Math.sin(a);
   const hole=new THREE.Path();hole.absarc(x,y,7.5,0,TAU,true);disk.holes.push(hole);
   if(i) {
    const filter=stage.mat(['','#d7b53d','#b0c1e4','#647384'][i],0,.18);
    filter.transparent=true;filter.opacity=.58;
    cylinder(spectralWheel,7.5,.6,[x,y,0],filter);
   }
   print(['ALL','589.3','365.0','253.7'][i],[19,4.5],
    [32*Math.cos(a),32*Math.sin(a),1.7],'#ece9dd','z',spectralWheel);
  }
  const geo=new THREE.ExtrudeGeometry(disk,{depth:3,bevelEnabled:false,curveSegments:48});
  geo.translate(0,0,-1.5);stage.mesh(spectralWheel,geo,m.black,[0,0,0]);
  cylinder(root,3,14,[125,-118,22],brass);
  spectralLower=cylinder(root,7,8,[125,-141,20],teal);
  spectralUpper=cylinder(root,7,8,[125,-141,38],teal);
  for(const x of [81,169])box(root,[8,8,35],[x,-118,17.5],teal);
  box(root,[96,8,5],[125,-118,5],teal);
  h.cable(root,[[237,85,128],[216,-141,12],[125,-141,12]],m.rubber,1.1);
  h.cable(root,[[125,-141,43],[178,-186,43],[415,-186,70]],m.rubber,1.1);
 }

 if(state.hardened) {
  // Separate flowmeters observe the three actual branches before their mixer.
  mixerBody=box(root,[145,61,21],G.blendStation.center,teal);
  for(const [i,x] of [[0,202],[1,247],[2,292]]) {
   cylinder(root,5,36,[x,251,84],glassMaterial(),'z');
   cylinder(root,6.2,3,[x,251,65],brass);
   cylinder(root,6.2,3,[x,251,103.5],brass);
   h.cable(root,[[x,251,64],[x,242,57],[450,242,57]],m.rubber,.8);
   print(['WATER','SUCROSE','FRUCTOSE'][i],[40,5],[x,251,107]);
   if(i)print('300 g/L',[38,5],[x,251,114]);
  }
  dynamicPanel(G.blendStation.screen,[120,51],(c,d)=>{
   const w=c.canvas.width,ht=c.canvas.height;
   c.fillStyle='#cfe0c4';c.fillRect(0,0,w,ht);c.fillStyle='#183b31';
   c.textAlign='left';c.textBaseline='middle';c.font=`${ht*.17}px monospace`;
   c.fillText(`W ${d.waterFlowMLS.toFixed(3)} mL/s`,w*.04,ht*.15);
   c.fillText(`S ${d.stockFlowMLS.toFixed(3)} mL/s`,w*.04,ht*.39);
   c.fillText(`F ${d.fructoseFlowMLS.toFixed(3)} mL/s`,w*.04,ht*.63);
   c.font=`${ht*.13}px monospace`;
   c.fillText(`M ${d.blendReading.toFixed(1)}%  F ${d.compositionReading.toFixed(1)}%`,w*.04,ht*.87);
  });
  const blend=h.dialKnob(root,L.controls.blend,12);
  stage.register('blend',blend,['turn']);controls.blend=blend;
  print('MIX',[31,6],[325,196,79]);
  const composition=h.dialKnob(root,L.controls.composition,12);
  stage.register('composition',composition,['turn']);controls.composition=composition;
  print('F',[20,6],[325,268,79]);
  for(let i=0;i<6;i++) {
   const x=170+45*i;
   cylinder(root,12,38,[x,272,24],cream);
   cylinder(root,13,5,[x,272,45],teal);
   print(i===5?'U':`${50*i} g/L`,[33,7],[x,257,44]);
   h.cable(root,[[x,272,48],[x,246,55],[450,246,55]],m.rubber,.8);
  }
  box(root,[58,48,38],[450,230,26],teal);
  h.cable(root,[[450,230,47],[520,230,55],[590,230,55]],m.rubber,1.2);
 }
 function glassMaterial() {
  const material=stage.mat('#b8d6d3',0.05,.16);
  material.transparent=true;material.opacity=.42;return material;
 }
 // Real fluid cells: the two windows, not the outer screw caps, define L.
 const glass = stage.mat('#b8d6d3', 0.05, 0.16);
 glass.transparent = true; glass.opacity = 0.32; glass.depthWrite = false;
 const liquid = stage.mat('#e4ddba', 0, 0.18);
 liquid.transparent = true; liquid.opacity = 0.24; liquid.depthWrite = false;
 const cellGroups = G.cells.map((id, i) => {
  const g = new THREE.Group(); root.add(g); g.userData.windows = [];
  const axis = compact ? 'z' : 'x', n = compact ? 2 : 0;
  const shell = ring(g, 9, G.tubeRadius, L.lengthMM, [0, 0, 0], glass, axis); shell.castShadow = false;
  if(state.hardened) {
   const full=L.lengthMM-G.stackThicknessMM.reduce((sum,t)=>sum+t,0);
   let cursor=-L.lengthMM/2;
   G.stackFractions.forEach((fraction,j)=>{
    const len=full*fraction,at=[0,0,0];at[n]=cursor+len/2;
    cylinder(g,8.9,len,at,liquid,axis).castShadow=false;cursor+=len;
    if(j<G.stackThicknessMM.length) {
     const t=G.stackThicknessMM[j],diaphragm=[0,0,0];diaphragm[n]=cursor+t/2;
     cylinder(g,8.9,t,diaphragm,glass,axis).castShadow=false;
     ring(g,9,10.4,2,diaphragm,brass,axis);cursor+=t;
    }
   });
  } else cylinder(g,8.9,L.lengthMM,[0,0,0],liquid,axis).castShadow=false;
  for (const sign of [-1, 1]) {
   const at = [0, 0, 0]; at[n] = sign * (L.lengthMM / 2 + 4);
   ring(g, 8, G.endCapRadius, 8, at, m.black, axis);
   const edge = [...at]; edge[n] += sign * 2.5; ring(g, 8, 14.3, 1.4, edge, brass, axis);
   const window = [0, 0, 0]; window[n] = sign * (L.lengthMM + G.windowThicknessMM) / 2;
   const w = cylinder(g, G.windowRadius, G.windowThicknessMM, window, glass, axis); w.castShadow = false;
   g.userData.windows.push(w);
  }
  if (compact) {
   box(g, [18, 0.6, 17], [0, -11, 0], i === 0 ? cream : i === 1 ? brass : orange);
   print(['B', 'S', 'U'][i], [14, 13], [0, -11.4, 0], '#1f3034', 'y', g);
  } else {
   box(g, [96, 12, 0.3], [0, 0, 10.3], i === 0 ? cream : i === 1 ? brass : orange);
   print(cellText[id], [89, 8], [0, 0, 10.6], '#1f3034', 'z', g);
  }
  if(state.hardened) {
   const port=compact?[11,0,20]:[20,0,11];
   cylinder(g,2,5,port,brass,compact?'x':'z');
   if(!compact)h.cable(g,[[20,0,14],[25,0,30],[65,0,30],[65,15,0]],m.rubber,1.2);
   else h.cable(g,[[14,0,20],[24,0,20],[24,0,-20],[17,0,-45]],m.rubber,1.2);
  }
  return g;
 });
 const carriage = new THREE.Group(); root.add(carriage);
 const rotor = new THREE.Group(); rotor.position.set(...L.analyzer); root.add(rotor);
 const rotorAxis = compact ? 'z' : 'x';
 ring(rotor, compact ? 9 : 20, compact ? 27 : 38, compact ? 26 : 18, [0, 0, 0], brass, rotorAxis);
 ring(rotor, compact ? 10 : 21, compact ? 28 : 39, 3, [0, 0, 0], m.black, rotorAxis);
 if (compact) box(rotor, [2, 0.4, 18], [0, -27.1, 0], cream);
 else box(rotor, [0.4, 2, 14], [9.1, 0, 29], cream);
 const emitter = stage.mat('#5e4b29', 0.1, 0.2);
 const movingFrame = [], lowerOptics = [];
 let railBody, leftDuct, rightDuct;
 if (!compact) {
  railBody = h.housing(root, L.rail.size, L.rail.center, teal, 5);
  for (const y of [5, 171]) box(root, [746, 7, 4], [500, y, 40], m.metal);
  const stand = (x, height, width = 50) => {
   box(root, [width, 52, 8], [x, 85, 42], m.black);
   cylinder(root, 8, height - 46, [x, 85, (height + 46) / 2], m.metal);
   stage.bolt(root, [x - width / 2 + 7, 66, 46.5], 2);
   stage.bolt(root, [x + width / 2 - 7, 104, 46.5], 2);
  };
  stand(195, 110, 62);
  cylinder(root, 34, 82, L.source, teal, 'x');
  for (const x of [154, 236]) ring(root, 24, 35, 6, [x, 85, 142], brass, 'x');
  cylinder(root, 24, 1, [237, 85, 142], emitter, 'x');
  print(state.hardened?'253.7 / 365.0 / 589.3 nm':'589.3 nm', [91, 9], [195, 85, 176.2], '#ece2bd');
  if(state.hardened)for(const z of [130,142,154])
   cylinder(root,5,1,[237.6,85,z],stage.mat(z===132?'#282b33':'#e4c459',0,.2),'x');
  for (const [p, r, title] of [[L.polarizer, 32, 'POLARIZER'], [L.halfShade, 25, 'HALF SHADE']]) {
   stand(p[0], p[2] - r);
   ring(root, 8, r, 12, p, m.black, 'x'); ring(root, 8, r + 1, 2, [p[0] + 5, p[1], p[2]], brass, 'x');
   print(title, [69, 7], [p[0], 46, 38.3]);
  }
  stand(625, 105, 62); stand(745, 124, 70);
  // Short light-tight ducts leave 2 mm clearance to the moving end caps.
  for (const [a, b, r] of [[239, 274, 17], [286, 319, 13], [331, 355, 12], [575, 616, 12], [634, 717, 20]]) {
   const duct = ring(root, 7.5, r, b - a, [(a + b) / 2, 85, 142], m.rubber, 'x');
   if (b === 355) leftDuct = duct;
   if (a === 575) rightDuct = duct;
   for (let x = a + 3; x < b; x += 6) ring(root, r, r + 1.3, 1.2, [x, 85, 142], m.black, 'x');
  }
  cylinder(root, 13, 32, [625, 140, 142], teal, 'y');
  box(root, [7, 9, 8], [625, 85, 184], m.ink);
  box(root, [56, 56, 52], [745, 85, 148], teal);
  ring(root, 27, 33, 42, [745, 85, 192], m.black, 'z');
  ring(root, 28, 35, 8, [745, 85, 215], m.rubber, 'z');
  print('ANALYZER', [81, 7], [625, 45, 38.3]);
  print('DUAL FIELD', [83, 7], [745, 43, 38.3]);
  // Linear bearing carriage. Its transverse travel is 76 mm end to end.
  for (const x of [361, 569]) {
   cylinder(root, 4, 182, [x, 85, 106], m.metal, 'y');
   for (const y of [2, 168]) box(root, [15, 17, 61], [x, y, 76.5], teal);
   cylinder(carriage, 7, 20, [x, 85, 106], brass, 'y');
  }
  box(carriage, [238, 120, 8], [465, 85, 116], teal);
  for (let i = 0; i < 3; i++) for (const x of [361, 569])
   box(carriage, [18, 24, 8], [x, 85 + (i - 1) * 38, 124], m.black);
  print('200 mm', [60, 7], [465, 28, 120.2], '#e9dcb5', 'z', carriage);
  h.cable(root, [[195, 109, 120], [195, 190, 54], [844, 190, 45], [846, -38, 62]], m.rubber, 2.5);
  h.cable(root, [[625, 155, 142], [640, 180, 67], [866, 163, 58], [864, -38, 68]], m.rubber, 2);
  h.cable(root, [[763, 63, 150], [795, -14, 136], [789, -38, 92]], m.rubber, 2.8);
 } else {
  // Vertical carousel: native 100 mm cells, source below, analyzer above.
  const baseShape = new THREE.Shape(); baseShape.absarc(0, 0, 72, 0, TAU, false);
  const port = new THREE.Path(); port.absarc(0, -48, 9, 0, TAU, true); baseShape.holes.push(port);
  const baseGeometry = new THREE.ExtrudeGeometry(baseShape, {depth: 12, bevelEnabled: false, curveSegments: 64});
  baseGeometry.translate(0, 0, -6); stage.mesh(root, baseGeometry, plum, [398, 76, 121]);
  ring(root, 64, 75, 7, [398, 76, 130], m.metal, 'z');
  lowerOptics.push(cylinder(root, 20, 14, L.source, emitter));
  lowerOptics.push(ring(root, 8, 22, 4, L.polarizer, m.black, 'z'));
  lowerOptics.push(ring(root, 8, 17, 1, L.halfShade, brass, 'z'));
  box(root, [34, 24, 184], [398, 161, 211], plum);
  box(root, [36, 151, 18], [398, 92, 294], plum);
  ring(root, 23, 28, 32, [398, 28, 299], m.black, 'z');
  ring(root, 25, 34, 12, [398, 28, 315], m.rubber, 'z');
  carriage.position.set(398, 76, 0);
  cylinder(carriage, 8, 125, [0, 0, 194.5], m.metal);
  for (const z of [134, 254]) {
   movingFrame.push(ring(carriage, 68, 75, 5, [0, 0, z], brass, 'z'));
   for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * TAU / 3;
    // Struts stop outside the cell aperture; separate spokes support the rim.
    const inner = box(carriage, [31, 7, 4], [15.5 * Math.cos(a), 15.5 * Math.sin(a), z], plum); inner.rotation.z = a;
    const b = a + Math.PI / 3;
    const outer = box(carriage, [70, 6, 4], [35 * Math.cos(b), 35 * Math.sin(b), z], plum); outer.rotation.z = b;
    const retainer = ring(carriage, 11, 18, z === 134 ? 5 : 2,
     [48 * Math.cos(a), 48 * Math.sin(a), z === 134 ? 134.5 : 254], m.black, 'z');
    movingFrame.push(inner, outer, retainer);
   }
  }
  print('100 mm', [26, 12], [398, 148.7, 277], '#ecdec5', 'y');
  h.cable(root, [[415, 160, 277], [477, 163, 235], [510, 153, 121]], m.rubber, 2.5);
 }
 // A fluorescent screen converts the UV field to blue emission; the D line
 // is transmitted. These raw spectral powers also drive the photometers.
 if(state.hardened) {
  ring(root,L.fieldRadius,L.fieldRadius+1,0.3,L.field,m.white,'z');
  print('SCREEN',[32,4.5],[L.field[0],L.field[1]+L.fieldRadius+5,L.field[2]+0.2],'#cec9aa');
 }
 const fieldTex = texture(640, 640, () => {});
 if (fieldTex) {
  const fm = new THREE.MeshBasicMaterial({map: fieldTex.texture, side: THREE.DoubleSide});
  const image = stage.mesh(root, new THREE.CircleGeometry(L.fieldRadius, 96), fm,
   [L.field[0], L.field[1], L.field[2] + 0.15]); image.castShadow = false;
  displays.push({t: fieldTex, draw(c, d) {
   const size = c.canvas.width;
   c.fillStyle = '#030507'; c.fillRect(0, 0, size, size);
   for (let side = 0; side < 2; side++) {
    const pct = d.power ? (side ? d.rightPct : d.leftPct) : 0;
    const spectral=state.hardened?(side?d.rightSpectralPct:d.leftSpectralPct):[pct,0,0];
    const rgb=[[246,186,48],[87,115,246],[87,115,246]].reduce((sum,color,i)=>sum.map((x,n)=>
     x+color[n]*16*spectral[i]/100),[0,0,0]);
    c.fillStyle = `rgb(${rgb.map(x=>Math.round(4+246*Math.pow(Math.min(1,x/246),1/2.2))).join(',')})`;
    c.fillRect(side * size / 2, 0, size / 2, size);
   }
   c.strokeStyle = '#17160e'; c.lineWidth = 2;
   c.beginPath(); c.moveTo(size / 2, 0); c.lineTo(size / 2, size); c.stroke();
   c.strokeStyle = '#15140d88';
   c.beginPath(); c.moveTo(size / 2 - 12, size / 2); c.lineTo(size / 2 + 12, size / 2); c.stroke();
  }});
 }
 for (const [text, x] of [['L', -1], ['R', 1]])
  print(text, [4, 5], [L.field[0] + x * (L.fieldRadius + 3.5), L.field[1], L.field[2] + 0.2], '#cec9aa');
 function syncOptics(d) {
  const selected = state.carriageIndex, positions = cellPositions(state.variant, state.cell, selected);
  cellGroups.forEach((g, i) => { g.position.set(...positions[i]); if (compact) g.rotation.z = (i - selected) * TAU / 3; });
  if (compact) carriage.rotation.z = -selected * TAU / 3;
  else carriage.position.y = (1 - selected) * L.rowSpacing;
  rotor.rotation[compact ? 'z' : 'x'] = -state.shaftDeg * Math.PI / 180;
  if(controls.blend)h.spin(controls.blend,-TAU*state.blendOpening/G.blendDegPerTurn);
  if(controls.composition)h.spin(controls.composition,-TAU*state.compositionOpening/G.blendDegPerTurn);
  if(referenceWheel)referenceWheel.rotation.z=-state.detectorMode*TAU/5;
  emitter.emissive.setRGB(0.35 * d.lampPct / 100, 0.19 * d.lampPct / 100, 0.015 * d.lampPct / 100);
 }

 let last = '', maxPenetration = 0, clearances = {}, measuredLength = 0, axisError = 0;
 const bounds = object => new THREE.Box3().setFromObject(object);
 function inspectGeometry() {
  root.updateWorldMatrix(true, true);
  const selected = cellGroups[G.cells.indexOf(state.cell)];
  const windows = selected.userData.windows.map(o => o.getWorldPosition(new THREE.Vector3()));
  // Fluid path is between the facing inner surfaces, not the glass midplanes.
  measuredLength = windows[0].distanceTo(windows[1]) -
   selected.userData.windows.reduce((sum, w) => sum + w.geometry.parameters.height / 2, 0);
  const middle = windows[0].clone().add(windows[1]).multiplyScalar(0.5);
  axisError = middle.distanceTo(new THREE.Vector3(...L.tubeCenter));
  if (compact) {
   const moving = new THREE.Box3(), lower = new THREE.Box3();
   movingFrame.forEach(o => moving.union(bounds(o)));
   lowerOptics.forEach(o => lower.union(bounds(o)));
   clearances = {lower_frame: moving.min.z - lower.max.z, upper_frame: bounds(rotor).min.z - moving.max.z};
  } else {
   const tube = bounds(selected), body = bounds(enclosure);
   clearances = {left_coupling: tube.min.x - bounds(leftDuct).max.x,
    right_coupling: bounds(rightDuct).min.x - tube.max.x,
    rail_to_console: bounds(railBody).min.y - body.max.y,
    carriage_to_console: bounds(carriage).min.y - body.max.y};
  }
  for (const gap of Object.values(clearances)) maxPenetration = Math.max(maxPenetration, -gap);
  if(referenceWheel) {
   const wheel=bounds(referenceWheel);
   clearances.reference_lower=wheel.min.z-bounds(referenceLower).max.z;
   clearances.reference_upper=bounds(referenceUpper).min.z-wheel.max.z;
   for(const gap of [clearances.reference_lower,clearances.reference_upper])
    maxPenetration=Math.max(maxPenetration,-gap);
  }
  if(spectralWheel) {
   const wheel=bounds(spectralWheel);
   clearances.spectral_lower=wheel.min.z-bounds(spectralLower).max.z;
   clearances.spectral_upper=bounds(spectralUpper).min.z-wheel.max.z;
   for(const gap of [clearances.spectral_lower,clearances.spectral_upper])
    maxPenetration=Math.max(maxPenetration,-gap);
  }
  if(mixerBody) {
   const cells=new THREE.Box3();
   cellGroups.forEach(g=>cells.union(bounds(g)));
   clearances.mixer_to_cells=bounds(mixerBody).min.y-cells.max.y;
   clearances.mixer_knob_to_housing=controls.blend.position.z-3.5-bounds(mixerBody).max.z;
   clearances.composition_knob_to_housing=controls.composition.position.z-3.5-bounds(mixerBody).max.z;
   for(const gap of [clearances.mixer_to_cells,clearances.mixer_knob_to_housing,clearances.composition_knob_to_housing])
    maxPenetration=Math.max(maxPenetration,-gap);
  }
 }
 function sync() {
  const d = read();
  syncOptics(d);
  if(spectralWheel)spectralWheel.rotation.z=-state.spectrumMode*TAU/4;
  inspectGeometry();
  for (const id of ['coarse', 'fine']) {
   h.spin(controls[id], -TAU * state.winding[id]);
   const gap = controls[id].position.z - 3.5 - (L.body.top + 1);
   maxPenetration = Math.max(maxPenetration, -gap);
  }
  for (const id of G.cells) {
   keys[id].position.z = id === state.cell ? 0.3 : 1;
   keys[id].userData.lamp.color.set(id === state.cell ? '#76c983' : '#2a4134');
  }
  powerLamp.color.set(state.power ? '#7ce6a1' : '#2b4636');
  const signature = JSON.stringify(d);
  if (signature !== last) {
   for (const o of displays) { o.draw(o.t.canvas.getContext('2d'), d); o.t.texture.needsUpdate = true; }
   last = signature;
  }
 }
 const baseRender = stage.render; sync();
 return {...stage, render(view) { sync(); baseRender(view); }, audit() {
  return {max_recorded_penetration: maxPenetration,
   scope: 'mm; measured knob/face, moving cell coupling or carousel axial envelopes, mixer/cell, and bench rail/console clearances. Intentional shafts, cell clamps, internal housing construction and electrical joints excluded; not an all-pairs collision solver.',
   clearance_mm: {...clearances}, active_axis_error_mm: axisError,
   analyzer_limits_deg: [G.angleMin, G.angleMax], fluid_path_mm: measuredLength};
 }};
}
