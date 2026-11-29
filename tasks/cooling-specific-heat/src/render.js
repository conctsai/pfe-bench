import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';

// All coordinates are mm, Z-up. These views expose only physical instruments.
export const meterView = () => ({
 horizontal:0, vertical:6, zoom:2.7, target:[600,-154,102]
});
export const sampleView = () => ({
 horizontal:24, vertical:28, zoom:5.3, target:[725,25,112]
});
export const calibrationView = () => ({
 horizontal:0, vertical:66, zoom:2.1, target:[600,-30,73]
});

const D = Object.freeze({
 pods:[475,725], podY:25, jacketR:22, jacketBottom:84,
 jacketHeight:36, consoleY:-115, consoleFront:-150,
 fanX:600, fanY:158, fanZ:151, rotorR:44, fanBore:49
});

export function makeRenderer(canvas,state,renderSize) {
 const s=createStage(canvas,{renderSize});
 const h=hardware(s);
 const {root,materials:m}=s;
 const blue=s.mat('#31536c',.55,.32);
 const enamel=s.mat('#e8e5d9',.18,.42);
 const jacket=s.mat('#444c50',.25,.62);
 const ceramic=s.mat('#eee9db',0,.75);
 const red=s.mat('#ae4338',.25,.4);
 const cyan=s.mat('#287a8e',.3,.4);
 const gold=s.mat('#ac9055',.65,.35);
 const green=s.mat('#6ad6a0',.1,.35);
 const dark=s.mat('#101d22',.1,.6);
 const wire=s.mat('#4b5961',.65,.38);
 const orange=s.mat('#d99848',.3,.5);
 const moving={heater:null,fan:null,rotor:null};
 let maxPenetration=0,lastT=state.t,rotorAngle=0;

 function line(parent,a,b,r,material) {
  const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b);
  const delta=bv.clone().sub(av);
  const mesh=s.mesh(parent,new THREE.CylinderGeometry(r,r,delta.length(),12),
   material,av.clone().add(bv).multiplyScalar(.5).toArray());
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  return mesh;
 }
 function ringY(parent,inner,outer,length,pos,material) {
  const mesh=s.ring(parent,inner,outer,length,pos,material,'z');
  mesh.rotation.x=Math.PI/2;
  return mesh;
 }
 function label(text,size,pos,color='#27343d',axis='z') {
  return h.print(root,text,size,pos,color,axis);
 }

 // Quiet, substantial thermal bench.
 s.box(root,[560,365,16],[600,12,0],m.bench);
 for(const x of [355,845])for(const y of [-140,165])
  s.cylinder(root,13,12,[x,y,14],m.rubber);
 h.housing(root,[520,325,18],[600,12,29],blue,9);
 for(const x of [355,845]) {
  s.box(root,[5,285,4],[x,12,40],m.metal);
  for(const y of [-112,136])s.bolt(root,[x,y,42.6],2.5);
 }
 label('COMPARATIVE COOLING',[178,12],[600,152,39.3]);

 // Two geometrically equal outer jackets, with bored probe wells.
 function pod(x,isRef) {
  const color=isRef?cyan:orange;
  h.housing(root,[100,96,18],[x,25,53],enamel,7);
  for(const dx of [-29,29])for(const dy of [-23,23])
   s.cylinder(root,4,4,[x+dx,25+dy,65],ceramic);
  s.cylinder(root,35,10,[x,25,72],blue);
  s.cylinder(root,31,5,[x,25,79.5],ceramic);
  s.ring(root,2.5,24,2,[x,25,83],m.steel,'z');
  s.ring(root,2.5,21.5,36,[x,25,102],m.metal,'z');
  s.ring(root,21.5,22,36,[x,25,102],jacket,'z');
  s.ring(root,2.5,22,2,[x,25,121],jacket,'z');
  for(const z of [85,119])
   s.ring(root,22,22.8,1,[x,25,z],m.metal,'z');
  s.ring(root,2.5,6,2,[x,25,123],gold,'z');
  s.cylinder(root,1.6,47,[x,25,141.5],m.steel);
  s.cylinder(root,3.6,12,[x,25,171],color);
  s.cylinder(root,2.2,3,[x,25,178.5],m.rubber);

  // Rear strain relief is outside the jacket and probe envelope.
  s.cylinder(root,3,100,[x+40,53,113],m.steel);
  s.cylinder(root,8,3,[x+40,53,64.5],m.black);
  s.ring(root,3.1,5,5,[x+40,53,158],m.black,'z');
  h.cable(root,[
   [x,25,180],[x+10,29,188],[x+31,46,185],
   [x+41,63,166],[x+43,73,107],[x+43,77,50],
   [x+58,52,43],[x+62,-44,43],[x+48,-76,56]
  ],color,1.1);
  h.cable(root,[
   [x,59,72],[x,76,70],[x-44,83,48],
   [x-62,60,43],[x-64,-42,43],[x-43,-78,47]
  ],m.rubber,1.8);
  label(isRef?'REF':'SAMPLE',[34,9],[x,2.1,102],'#eef1ee','y');
  label(`${(isRef?state.refMassG:state.sampleMassG).toFixed(2)} g`,
   [73,10],[x,-11,62.2]);

  // A secondary thermometer scale; the digital channels give native 0.01 °C.
  const sx=x-39;
  s.box(root,[17,5,90],[sx,22,117],enamel);
  const tex=s.texture(160,800,c=>{
   c.fillStyle='#e8e5d9';c.fillRect(0,0,160,800);
   c.fillStyle='#263b46';c.strokeStyle='#263b46';c.lineWidth=3;
   c.font='28px sans-serif';c.textAlign='right';
   c.fillText('°C',76,35);
   for(let t=20;t<=90;t+=2) {
    const yy=754-(t-20)*9.5;
    c.beginPath();c.moveTo(t%10===0?83:103,yy);
    c.lineTo(127,yy);c.stroke();
    if(t%10===0)c.fillText(String(t),77,yy+9);
   }
  });
  s.panel(root,[17,85],[sx,19.4,117],tex,'y');
  // Floating marker does not intersect the scale face.
  const marker=s.box(root,[4,.8,1.1],[sx+5.8,18.5,79],color);
  return marker;
 }
 const markers=[pod(D.pods[0],true),pod(D.pods[1],false)];

 // Front-facing readout/controller. Separate physical buttons, not label targets.
 h.housing(root,[380,70,102],[600,D.consoleY,89],blue,9);
 // Feet terminate on the bench deck (housing bottom=38).
 // Front instrument fascia is a thin applied sheet.
 s.box(root,[364,1,87],[600,-150.6,89],enamel);
 for(const x of [426,774])for(const z of [53,125])
  s.bolt(root,[x,-151.8,z],2,'y');

 function screen(x,width,title) {
  s.box(root,[width+5,3,35],[x,-152.6,104],m.black);
  const tex=s.texture(640,200,()=>{});
  const plane=s.panel(root,[width,30],[x,-154.2,104],tex,'y');
  if(plane)plane.castShadow=false;
  label(title,[width,8],[x,-151.3,130],'#233b49','y');
  return tex;
 }
 const refDisplay=screen(479,100,'REF   °C');
 const sampleDisplay=screen(600,100,'SAMPLE   °C');
 const timeDisplay=screen(721,100,'ELAPSED   s');

 function button(id,x,text) {
  ringY(root,8.2,11,3,[x,-153.5,66],m.metal);
  const cap=s.cylinder(root,8,5,[x,-155.3,66],m.black,'y');
  s.register(id,cap,['press']);
  label(text,[64,7],[x,-151.3,49],'#263b46','y');
  s.cylinder(root,3.6,1,[x+21,-151.7,67],m.black,'y');
  const lamp=s.cylinder(root,2.5,.8,[x+21,-152.5,67],dark,'y');
  return {cap,lamp};
 }
 moving.heater=button('heater',553,'HEATER');
 if(state.variant==='forced')moving.fan=button('fan',657,'FAN');
 else label('NATURAL',[65,8],[657,-151.3,66],'#425565','y');

 label('DUAL CHANNEL THERMOMETRY',[175,10],[600,-122,140.3],'#dce8ed');
 label('REFERENCE   c = '+G.referenceHeat+' J/(kg·K)',
  [206,10],[600,-103,140.3],'#e0ecee');
 label('86 °C LIMIT',[70,7],[459,-151.3,66],'#425565','y');

 // Rear equipment is separated from both cylinders and their cabling.
 if(state.variant==='forced') {
  for(const x of [565,635]) {
   s.box(root,[16,44,7],[x,169,42],m.black);
   s.box(root,[8,12,60],[x,176,75.5],m.metal);
  }
  ringY(root,49,58,18,[600,158,151],blue);
  ringY(root,49,59,2,[600,148,151],m.metal);
  ringY(root,49,59,2,[600,168,151],m.metal);
  s.cylinder(root,15,25,[600,190,151],m.black,'y');
  for(const a of [0,2*Math.PI/3,4*Math.PI/3])
   line(root,[600+16*Math.cos(a),174,151+16*Math.sin(a)],
    [600+52*Math.cos(a),170,151+52*Math.sin(a)],2.5,blue);
  s.cylinder(root,3,26,[600,174,151],m.steel,'y');

  const rotor=new THREE.Group();
  rotor.position.set(600,158,151);rotor.rotation.x=Math.PI/2;root.add(rotor);
  s.cylinder(rotor,9,4,[0,0,0],m.metal);
  for(let i=0;i<6;i++) {
   const sh=new THREE.Shape();
   sh.moveTo(10,-2);sh.lineTo(37,-15);sh.quadraticCurveTo(44,-8,43,1);
   sh.lineTo(16,8);sh.closePath();
   const g=new THREE.ExtrudeGeometry(sh,{depth:1.6,bevelEnabled:false});
   g.translate(0,0,-.8);
   const blade=s.mesh(rotor,g,jacket);blade.rotation.z=i*Math.PI/3;
  }
  moving.rotor=rotor;
  // Grille is in front of the entire moving envelope.
  for(let offset=-40;offset<=40;offset+=10) {
   const half=Math.sqrt(48*48-offset*offset);
   line(root,[600-half,144,151+offset],[600+half,144,151+offset],.65,wire);
   line(root,[600+offset,142.5,151-half],[600+offset,142.5,151+half],.65,wire);
  }
  ringY(root,47.4,49.2,2,[600,143.2,151],wire);
  h.cable(root,[[600,203,151],[617,205,105],[620,195,45],
   [670,165,43],[789,107,43],[798,-52,43],[770,-78,58]],m.rubber,1.6);
 } else {
  // Passive perforated draft screen, without fictitious active controls.
  for(const x of [535,665]) {
   s.box(root,[22,42,6],[x,157,42],m.black);
   s.box(root,[5,6,139],[x,163,114.5],m.metal);
  }
  for(const z of [48,184])s.box(root,[135,6,5],[600,163,z],blue);
  for(let x=545;x<=655;x+=10)
   line(root,[x,163,51],[x,163,181],.65,wire);
  for(let z=61;z<182;z+=10)
   line(root,[538,164.5,z],[662,164.5,z],.65,wire);
 }

 function digits(tex,value) {
  if(!tex)return;
  const c=tex.canvas.getContext('2d');
  if(tex.last===value)return;tex.last=value;
  c.fillStyle='#102329';c.fillRect(0,0,640,200);
  c.fillStyle='#adedd7';c.textAlign='right';c.textBaseline='middle';
  c.font='132px monospace';c.fillText(value,608,107,584);
  tex.texture.needsUpdate=true;
 }
 function update() {
  digits(refDisplay,state.refC.toFixed(2));
  digits(sampleDisplay,state.sampleC.toFixed(2));
  digits(timeDisplay,state.t.toFixed(1));
  [state.refC,state.sampleC].forEach((temp,i)=>{
   // Corresponds exactly to the texture's 20–90 °C ticks.
   const yPixel=754-(Math.max(20,Math.min(90,temp))-20)*9.5;
   markers[i].position.z=117+(400-yPixel)*85/800;
  });
  moving.heater.lamp.material=state.heater?red:dark;
  if(moving.fan)moving.fan.lamp.material=state.fan?green:dark;
  const dt=Math.max(0,state.t-lastT);lastT=state.t;
  if(moving.rotor) {
   if(state.fan)rotorAngle=(rotorAngle+dt*37)%(2*Math.PI);
   moving.rotor.rotation.z=rotorAngle;
  }
  // Full swept rotor envelope, not merely the current blade positions:
  // radial radius <=44, housing bore=49; axial half-width=2,
  // nearest front grille back surface=144.65, rotor front=156.
  if(moving.rotor)maxPenetration=Math.max(maxPenetration,
   Math.max(0,D.rotorR-D.fanBore),
   Math.max(0,144.65-(D.fanY-2)));
 }
 return {
  ...s,
  render(view){update();s.render(view);},
  audit(){
   return {
    max_recorded_penetration:maxPenetration,
    scope:'Moving fan swept envelope versus housing and front grille. '+
     'Buttons are stationary electrical controls; probe wells have radial clearance. '+
     'Fixed fasteners, cable terminations and bonded assemblies excluded.'
   };
  }
 };
}
