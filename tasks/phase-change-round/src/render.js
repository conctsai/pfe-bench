import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {makeMassRenderer} from './mass-render.js';
import {makeThermometryPanel} from './thermometry-render.js';
import {makeDockRenderer} from './thermometry-dock.js';
import {CABINET, CARD, CONTROL, PLATE, AIR, crucibleParts, fixtures, prismVertices, dielectricFaceGeometry, quaternion} from './geometry.js';
import {calibrationPresenter} from './calibration-view.js';

export const FRONT = {horizontal:9,vertical:26,zoom:1.7,target:[-40,-20,70]};
export const INSPECTION = {
  meter:{horizontal:0,vertical:26,zoom:3.12,target:[9,69,79]},
  plate:{horizontal:22,vertical:39,zoom:5.5,target:[PLATE.x,PLATE.y,52]},
  card:{horizontal:0,vertical:6,zoom:6,target:[CARD.x,CARD.y-4,CARD.z]},
};

export function makePhaseRenderer(canvas, world, renderSize) {
  const st = createStage(canvas,renderSize ? {renderSize} : undefined);
  const {root,box,cylinder,texture,panel,mesh,register,materials:m} = st;
  const h = hardware(st), s = world.state;
  const calibration=calibrationPresenter(st,s);
  const colors = {
    ...m,
    aluminium:new THREE.MeshStandardMaterial({color:'#b7c5cd',roughness:.32,metalness:.78}),
    graphite:new THREE.MeshStandardMaterial({color:'#414751',roughness:.78,metalness:.12}),
    ceramic:new THREE.MeshStandardMaterial({color:'#e8d8bc',roughness:.82}),
    alumina:new THREE.MeshStandardMaterial({color:'#f7f4e9',roughness:.65,metalness:0}),
    shoe:new THREE.MeshStandardMaterial({color:'#a46e47',roughness:.43,metalness:.55}),
    seal:new THREE.MeshStandardMaterial({color:'#404344',roughness:.66}),
  };
  function makePart(parent,f) {
    if (f.type === 'dielectricFace') return mesh(parent,dielectricFaceGeometry(f),colors[f.material],f.pos);
    if (f.type === 'box') return box(parent,f.size,f.pos,colors[f.material]);
    if (f.type === 'cylinder') return cylinder(parent,f.r,f.length,f.pos,colors[f.material],f.axis);
    const vertices = prismVertices(f.r,f.length);
    const indices = [];
    for (let i=1;i<5;i++) indices.push(0,i+1,i,6,6+i,7+i);
    for (let i=0;i<6;i++) {
      const j=(i+1)%6;
      indices.push(i,j,6+j,i,6+j,6+i);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    const faces = geometry.toNonIndexed();
    geometry.dispose();
    faces.computeVertexNormals();
    return mesh(parent,faces,colors[f.material],f.pos);
  }
  for (const f of fixtures()) if (!f.hidden && !f.massApparatus) makePart(root,f);
  const cup = new THREE.Group();
  root.add(cup);
  for (const p of crucibleParts(s.instrument.crucible)) if(!p.hidden) makePart(cup,p);
  register('crucible',cup,['pick']);
  const dockRenderer=makeDockRenderer(st,world,cup,h);
  const massRenderer=makeMassRenderer(st,world,makePart);
  const hex = s.instrument.crucible === 'hex';
  const lid = hex ? 28.95 : 25.95;
  h.print(cup,'X LID',[13,4],[12,-5,lid],hex ? '#e6e4da' : '#223342');
  h.print(root,'ROOM AIR',[31,4],[AIR.x,AIR.y-20.1,AIR.z+9],'#e4edf2','y');
  h.print(root,'STEADY  >',[31,4],[AIR.x,AIR.y-20.1,AIR.z-9],'#e4edf2','y');
  for(let i=-3;i<=3;i++)box(root,[26,.25,1],[AIR.x,AIR.y-20.15,AIR.z+i*1.6],m.black);
  // Visible outlet grille, facing the exposed lid, above the plate footprint.
  for(let i=-2;i<=2;i++)box(root,[.3,27,.7],[AIR.mouthX+.16,AIR.y,AIR.z+i*3.3],m.metal);
  // The dock renderer labels the actual dielectric faces and isolated paths.
  const front = CABINET.front;
  const faceplate=box(root,[357,.6,117],[CABINET.x,front-.3,CABINET.z],m.blue);
  faceplate.castShadow=false;
  faceplate.receiveShadow=false;
  for (const x of [-164,182]) for (const z of [19,124]) {
    st.bolt(root,[x,front-.65,z],1.65,'y');
  }
  for (let i=0;i<11;i++) box(root,[.24,29,1.4],[194.12,107,37+5*i],m.black);
  for (const dx of [-31,31]) for (const dy of [-31,31]) {
    st.bolt(root,[PLATE.x+dx,PLATE.y+dy,35.2],1.75);
  }
  h.print(root,'ELECTRICAL CALORIMETER',[170,8],[-67,front-.64,128],'#e4edf2','y');
  h.print(root,'DC SUPPLY',[86,8],[147,front-.64,128],'#e4edf2','y');

  const screens = new Map();
  function screen(id,x,z,w,hg,label,units,places) {
    const position = [x,front-.64,z];
    const tex = texture(Math.round(w*10),Math.round(hg*10),()=>{});
    panel(root,[w,hg],position,tex,'y');
    screens.set(id,{tex,label,units,places});
  }
  const thermometryPanel=makeThermometryPanel(st,world,screen,h,calibration);
  screen('sample',-125,92,81,42,'BASE NTC','mV',2);
  screen('plate',-38,92,81,42,'PLATE','°C',2);
  screen('jacket',49,92,81,42,'JACKET NTC','mV',2);
  screen('energy',-119,39,94,42,'INPUT ENERGY','J',1);
  screen('time',-15,39,94,42,'ELAPSED','s',1);
  screen('ambient',74,39,64,42,'AMBIENT','°C',2);
  screen('voltage',116,93,47,36,'VOLTAGE','V',1);
  screen('current',168,93,49,36,'CURRENT','A',2);
  const knob = st.knob(root,CONTROL.voltage,12,'y');
  register('voltage',knob,['turn']);
  h.print(root,'SET V',[45,5],[129,front-.64,21],'#e4edf2','y');

  const buttonMaterial = new THREE.MeshStandardMaterial({color:'#ae6348',roughness:.54});
  const power = box(root,[22,8,11],CONTROL.power,buttonMaterial);
  const reset = box(root,[22,8,11],CONTROL.meterReset,m.black);
  register('power',power,['press']);
  register('meterReset',reset,['press']);
  h.print(root,'HEAT',[24,4],[175,front-.64,54],'#e4edf2','y');
  h.print(root,'ZERO',[24,4],[175,front-.64,31],'#e4edf2','y');
  const led = new THREE.MeshStandardMaterial({color:'#102a24',emissive:'#000000'});
  cylinder(root,2.7,2,[154,front-.7,43],led,'y');

  const certificate = world.cardCalibration();
  const cert = texture(1400,970,c=>{
    c.fillStyle='#f4ecdb';c.fillRect(0,0,1400,970);
    c.fillStyle='#233536';c.textAlign='left';
    c.font='600 42px monospace';c.fillText('CELL X / CALIBRATION / NTC PROBES',54,50);
    c.font='36px monospace';
    c.fillText(`Cell tare (no X) = ${(certificate.tare*1000).toFixed(3)} g`,54,125);
    c.fillText(`C(base) = ${certificate.Cb.toFixed(2)} J/K`,710,125);
    c.fillText(`C(solid) = ${certificate.Cs.toFixed(2)} J/K`,54,205);
    c.fillText(`C(liquid) = ${certificate.Cl.toFixed(2)} J/K`,710,205);
    c.fillText(`C(plate) = ${certificate.Cp.toFixed(2)} J/K`,54,285);
    c.fillText(`C(jacket) = ${certificate.Cj.toFixed(2)} J/K`,710,285);
    c.fillText(`Link G(20 C) = ${certificate.Gx.toFixed(3)} W/K`,54,365);
    c.fillText(`Link G(80 C) = ${certificate.G80.toFixed(3)} W/K`,710,365);
    c.fillText(`BASE probe tau = ${certificate.tauBase.toFixed(2)} s`,54,445);
    c.fillText(`JACKET probe tau = ${certificate.tauJacket.toFixed(2)} s`,710,445);
    c.font='32px monospace';
    c.fillText(`Heater 4.50 ohm / ${(certificate.standard*1000).toFixed(2)} g standard`,54,525);
  });
  calibration.panel('card',[163,93],[CARD.x,CARD.y-4.04,CARD.z],cert,certificate,30*93/970);
  h.cable(root,[[PLATE.x+40,PLATE.y+14,11],[-50,8,6],[-64,37,6],[-42,56,7],[104,64,7],[120,69,12]],m.rubber,1.9);
  h.cable(root,[[PLATE.x-25,PLATE.y+33,30],[-150,17,4],[-156,59,4],[-157,69,24]],m.black,1.25);
  // The two bottom pads supply the NTC electronics only when docked.
  // RF telemetry avoids a mechanical tether on the comparator pan.
  const rf=texture(256,128,c=>{
    c.fillStyle='#193c46';c.fillRect(0,0,256,128);c.fillStyle='#e5f2e8';
    c.font='600 72px sans-serif';c.textAlign='center';c.fillText('RF',128,91);
  });
  panel(cup,[10,5],[-13,-7,lid],rf);

  const last = new Map();
  function update() {
    const p=s.pose, r=world.reading();
    massRenderer.update();thermometryPanel.update();dockRenderer.update();
    cup.position.set(p.x,p.y,p.z);
    cup.quaternion.copy(quaternion(p));
    h.spin(knob,-s.voltage/7*2*Math.PI);
    led.emissive.set(s.power ? (s.cutout ? '#b75d19' : '#4fbd90') : '#000000');
    for (const [id,{tex,label,units,places}] of screens) {
      if (!tex) continue;
      const value = r[id].toFixed(places);
      if (last.get(id) === value) continue;
      last.set(id,value);
      const {width:w,height:hg}=tex.canvas,c=tex.canvas.getContext('2d');
      c.fillStyle='#10272a';c.fillRect(0,0,w,hg);
      c.fillStyle='#bed1c5';c.font=`${hg*.13}px sans-serif`;
      c.textAlign='left';c.fillText(label,w*.07,hg*.24);
      c.textAlign='right';c.fillText(units,w*.93,hg*.89);
      c.fillStyle='#b8efd3';c.font=`600 ${hg*.43}px monospace`;
      c.fillText(value,w*.93,hg*.68,w*.86);
      tex.texture.needsUpdate=true;
    }
  }
  return {...st,readCalibration:calibration.read,
    render(v){update();st.render(v);calibration.present(v);}};
}
