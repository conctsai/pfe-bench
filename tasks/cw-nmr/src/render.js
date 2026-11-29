import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT, RECEIVER_CABLE, HALL_CABLE, RF_CABLE} from './geometry.js';
import {STATIC_SITE, attachmentClearances} from './local-field.js';
import {drawMicrocell} from './local-field-render.js';
import {BRIDGE, stageClearances} from './bridge.js';

const D = {
 bench: {size:[1000,420,20], pos:[600,35,0]},
 magnet: {x:365,y:25,z:175,gap:[348,382]},
 detector: {x:630,y:0,z:120,w:220,d:180,h:200},
 radio: {x:880,y:0,z:120,w:240,d:180,h:200},
 faceY:-91,
 controls: {
  field:{x:566,y:-100,z:47,r:17},
  frequency:{x:880,y:-100,z:76,r:27},
  power:{x:611,y:-95,z:44,r:7},
  tune:{x:965,y:-100,z:76,r:17},
  phase:{x:706,y:-100,z:46,r:15}, input:{x:649,y:-95,z:44,r:8}
 }
};

export function meterView() {
 return {horizontal:0,vertical:7,zoom:2.65,target:[729,-91.6,124]};
}
export function magnetView() {
 return {horizontal:0,vertical:14,zoom:3.7,target:[365,25,160]};
}
export function radioView() {
 return {horizontal:0,vertical:8,zoom:4.1,target:[880,-75,128]};
}
export function carriageView() {
 return {horizontal:0,vertical:10,zoom:5,target:[400,-64.2,108]};
}
export function makeRenderer(canvas,state,renderSize) {
 const s=createStage(canvas,{renderSize});
 const h=hardware(s), root=s.root, m=s.materials;
 const copper=s.mat('#bc7544',.78,.3);
 const enamel=s.mat('#405467',.65,.32);
 const cream=s.mat('#e9e5d7',.15,.6);
 const detectorColor=s.mat(
  state.variant==='dispersion'?'#614c79':'#276c73',.4,.4);
 const glass=s.mat('#b8e0e2',.05,.15);
 glass.transparent=true; glass.opacity=.3; glass.depthWrite=false;
 const sample=s.mat('#dcb56e',.08,.4);
 const darkDisplay=s.mat('#0d2029',.1,.38);
 const red=s.mat('#b44935',.35,.4);
 const ledOn=s.mat('#63ecae',.05,.3);
 ledOn.emissive=new THREE.Color('#21794f');
 ledOn.emissiveIntensity=.8;
 const ledOff=s.mat('#193a31',.05,.6);
 const text=(t,size,pos,color='#27343d',axis='y')=>
  h.print(root,t,size,pos,color,axis);

 s.box(root,D.bench.size,D.bench.pos,m.bench);
 s.box(root,[1000,8,34],[600,-178.8,-7],m.black);

 // Closed magnetic return path. Pole tips leave a real 34 mm air gap.
 for(const x of [263,467]) {
  s.box(root,[66,126,15],[x,25,22.5],m.black);
  for(const y of [-22,72]) s.bolt(root,[x,y,30.6],3);
  s.box(root,[44,100,200],[x,25,160],enamel);
 }
 for(const z of [45,275])
  s.box(root,[248,100,30],[365,25,z],enamel);
 for(const x of [303,427])
  s.cylinder(root,30,36,[x,25,175],m.steel,'x');
 for(const x of [334.5,395.5])
  s.cylinder(root,46,27,[x,25,175],m.metal,'x');

 // Separated annular winding turns around the pole stems.
 for(const x of [287,319,411,443])
  s.ring(root,30.4,43,2,[x,25,175],m.black,'x');
 for(let j=0;j<10;j++) {
  s.ring(root,30.6,40,2,[290+j*2.8,25,175],copper,'x');
  s.ring(root,30.6,40,2,[414+j*2.8,25,175],copper,'x');
 }
 text('B',[13,12],[334.5,-21.5,175]);

 // Sample, RF solenoid and Hall probe all fit between the pole tips.
 let carriage = null;
 if (state.hardened) {
  const moving = new THREE.Group();
  root.add(moving);
  const onCarriage = fn => {
   const before = root.children.length;
   fn();
   for (const object of root.children.slice(before)) moving.attach(object);
  };
  onCarriage(() => {
   s.ring(root,.3,.6,60,[365,25,200],glass,'z');
   const ref=BRIDGE.referenceOffsetMM;
   s.ring(root,.3,.6,60,[365+ref[0],25+ref[1],200],glass,'z');
   s.box(root,[.2,.2,.2],[365,25,175],sample);
   const edge=2*BRIDGE.referenceHalfEdgeMM;
   s.box(root,[edge,edge,edge],[365+ref[0],25+ref[1],175+ref[2]],s.mat('#73bfd4',.05,.3));
   const magnet=BRIDGE.referenceMagnetMM;
   s.mesh(root,new THREE.SphereGeometry(BRIDGE.referenceCaseRadiusMM,40,24),
    s.mat('#898d91',.6,.36),[365+magnet[0],25+magnet[1],175+magnet[2]]);
   s.cylinder(root,.15,5,[365+magnet[0],25+magnet[1],229.5],cream,'z');
   for(const [x,y] of [[365,25],[365+ref[0],25+ref[1]]])
    s.cylinder(root,.75,2,[x,y,231],m.rubber);
   s.box(root,[3,6,1],[365.75,27,232.5],cream);
   s.box(root,[14,12,3],[365,25,133],cream);
   s.cylinder(root,.8,35,[365,25,152],cream);
   s.box(root,[3,2.5,.5],[365.75,25.4,169.75],cream);
   // Split cross-members leave the two guide shafts inside open sliding bores.
   for(const dx of BRIDGE.guideXMM)
    s.ring(root,BRIDGE.sleeveInnerMM,BRIDGE.sleeveOuterMM,BRIDGE.sleeveHeightMM,
     [365+dx,25+BRIDGE.guideYMM,133],m.metal,'z');
   s.box(root,[18,1,3],[365,-61.5,133],m.steel);
   s.box(root,[18,1,3],[365,-68.5,133],m.steel);
   s.box(root,[3,80,3],[365,-21,133],m.steel);
   s.box(root,[3,1,3],[365,-69.5,133],m.steel);
   carriage=s.cylinder(root,6,8,[365,-74,133],m.black,'y');
   s.register('carriage',carriage,['pick']);
   s.box(root,[24,1,1],[381,-80,133],m.steel);
   s.box(root,[1,1,10],[393,-80,128],m.steel);
   s.box(root,[44,.5,12],[396,-81,124],cream);
   text('H2O 42.57748',[42,4],[396,-81.4,126],'#27343d');
   text('MHz/T',[30,4],[396,-81.4,121],'#27343d');
  });
  carriage.userData.movingAssembly=moving;
  s.box(root,[28,18,4],[365,-65,12],m.metal);
  for(const dx of BRIDGE.guideXMM) {
   s.cylinder(root,BRIDGE.guideRadiusMM,125,[365+dx,-65,76.5],m.steel);
   for(const dz of [BRIDGE.lowStopZMM,BRIDGE.highStopZMM])
    s.ring(root,BRIDGE.guideRadiusMM,3.5,2,[365+dx,-65,175+dz],m.black,'z');
  }
  // The fixed sphere is never translated with either active cell.
  s.mesh(root,new THREE.SphereGeometry(1.8,40,24),s.mat('#786752',.15,.5),[365,20.8,175]);
  s.cylinder(root,.35,9.2,[371.4,20.8,175],cream,'x');
  s.box(root,[46,2,102],[400,-63,95],m.black);
  text('Z mm',[30,8],[400,-64.1,149],'#edf3f4');
  for(let j=0;j<=50;j++) {
   const z=133-j;
   s.box(root,[j%10===0?8:4,.4,.5],[382,-64.2,z],cream);
   if(j%10===0) text(String(-j),[15,6],[400,-64.2,z],'#edf3f4');
  }
  // Opposite inclined pole inserts generate a curl-free cross-gradient.
  for(const sign of [-1,1]) {
   const shape=new THREE.Shape();
   shape.moveTo(-10,-20);shape.lineTo(10,-20);shape.lineTo(10,20);shape.closePath();
   const geo=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});
   geo.rotateY(Math.PI/2);
   s.mesh(root,geo,s.mat('#a6b399',.25,.4),[365+sign*16,25,175]);
  }
 } else if (state.trimAttachment) {
  // Same RF/pole/probe assembly, but only the marked microcell is active.
  s.cylinder(root,3,87.8,[365,25,103.9],cream);
  s.box(root,[14,14,2],[365,25,146.8],cream);
  drawMicrocell(s,h,STATIC_SITE,147.8,215,glass,sample);
 } else {
  s.cylinder(root,2.7,49,[365,25,173.5],sample);
  s.ring(root,3.2,4,67,[365,25,181.5],glass,'z');
  s.cylinder(root,4,.7,[365,25,148.15],glass);
  s.cylinder(root,4.5,7,[365,25,218.5],m.rubber);
 }
 for(let j=0;j<11;j++)
  s.ring(root,6.2,7.3,1,[365,25,159+j*3],copper,'z');
 for(const z of [155,192])
  s.ring(root,state.hardened&&z===192?BRIDGE.upperCollarInnerMM:4.7,8.1,2,[365,25,z],cream,'z');
 s.box(root,[2,9,22],[377,25,175],m.black);
 s.box(root,[2,4,47],[377,25,209.5],cream);
 h.cable(root,HALL_CABLE.points,m.rubber,HALL_CABLE.radius);
 h.cable(root,RECEIVER_CABLE.points,copper,RECEIVER_CABLE.radius);
 h.cable(root,RF_CABLE.points,m.rubber,RF_CABLE.radius);

 function enclosure(d,color) {
  for(const x of [d.x-d.w/2+20,d.x+d.w/2-20])
   for(const y of [-64,64])
    s.cylinder(root,10,10,[x,y,15],m.rubber);
  s.box(root,[d.w,d.d,d.h],[d.x,d.y,d.z],color);
  s.box(root,[d.w-4,1,d.h-4],[d.x,-90.5,d.z],cream);
  for(const x of [d.x-d.w/2+10,d.x+d.w/2-10])
   for(const z of [30,210]) s.bolt(root,[x,-91.7,z],2.4,'y');
  // Top vent slots and carrying handle; neither is a control.
  for(let i=0;i<11;i++)
   s.box(root,[3,35,.5],[d.x-35+i*7,50,220.25],m.ink);
  for(const x of [d.x-42,d.x+42])
   s.box(root,[8,12,17],[x,-10,228.5],m.black);
  s.box(root,[92,12,8],[d.x,-10,241],m.black);
 }
 enclosure(D.detector,detectorColor);
 enclosure(D.radio,enamel);
 s.box(root,[210,1,22],[630,-91.1,204],detectorColor);
 text('PHASE DETECTOR',
  [192,12],[630,-91.7,204],'#ffffff');
 if(!state.hardened) text(state.variant==='dispersion'?'DISPERSION':'ABSORPTION',
  [120,9],[630,-92,186]);
 else text('CAL 10.00 mV',[118,8],[630,-91.7,188]);
 text('RF OSCILLATOR',[196,15],[880,-91.7,204]);
 if(!state.hardened) text(`CW   •   B₁ ${G.driveUT} µT`,[204,10],[880,-91.7,185]);

 // Texture-backed instrument windows, updated from measured state only.
 const displays=[];
 function display(w,hh,x,z,draw) {
  s.box(root,[w+6,3,hh+6],[x,-92.5,z],m.black);
  s.box(root,[w,1,hh],[x,-94.5,z],darkDisplay);
  const tex=s.texture(1024,Math.round(1024*hh/w),()=>{});
  const panel=s.panel(root,[w,hh],[x,-95.1,z],tex,'y');
  if(panel) panel.castShadow=false;
  if(tex) displays.push({tex,draw});
 }
 function base(c,color='#10232c') {
  c.fillStyle=color; c.fillRect(0,0,c.canvas.width,c.canvas.height);
 }
 function digital(c,value,unit,decimals,signed=false) {
  base(c);
  const W=c.canvas.width,H=c.canvas.height;
  const str=(signed&&value>=0?'+':'')+value.toFixed(decimals);
  c.fillStyle='#b7f8d7'; c.textBaseline='middle';
  c.textAlign='right'; c.font=`500 ${H*.65}px monospace`;
  c.fillText(str,W*.77,H*.51,W*.73);
  c.font=`${H*.31}px sans-serif`;
  c.fillText(unit,W*.96,H*.57,W*.17);
 }
 display(180,43,630,159,c=>{
  base(c,'#f4f0de');
  const W=c.canvas.width,H=c.canvas.height;
  const left=W*.08,right=W*.92,zero=W*.5,y=H*.56;
  c.strokeStyle='#243943'; c.fillStyle='#243943'; c.lineWidth=2;
  c.beginPath(); c.moveTo(left,y); c.lineTo(right,y); c.stroke();
  c.font=`${H*.18}px sans-serif`; c.textAlign='center';
  for(let v=-100;v<=100;v+=10) {
   const x=left+(v+100)/200*(right-left),major=v%50===0;
   c.beginPath(); c.moveTo(x,y);
   c.lineTo(x,y-(major?H*.2:H*.11)); c.stroke();
   if(major) c.fillText(String(v),x,H*.27);
  }
  c.font=`${H*.16}px sans-serif`; c.fillText('mV',zero,H*.92);
  const v=Math.max(-100,Math.min(100,state.signalMV));
  const x=left+(v+100)/200*(right-left);
  c.strokeStyle='#b13e32'; c.lineWidth=4;
  c.beginPath(); c.moveTo(x,H*.36); c.lineTo(x,H*.74); c.stroke();
 });
 display(158,28,630,state.hardened?114:111,c=>digital(c,state.signalMV,'mV',2,true));
 text('HALL Bx',[59,state.hardened?6:8],[state.hardened?583:686,-91.7,state.hardened?91:89]);
 display(state.hardened?88:74,state.hardened?17:20,state.hardened?583:686,state.hardened?77:64,c=>digital(c,state.fieldT,'T',4));
 display(state.hardened?130:183,39,state.hardened?855:880,155,c=>digital(c,state.frequencyMHz,'MHz',3));
 if (!state.hardened) text('CALIBRATED HALL',[88,8],[684,-91.7,39]);

 function dial(id) {
  const p=D.controls[id];
  const shaftEnd=p.y+3.5;
  s.cylinder(root,4,D.faceY-shaftEnd,
   [p.x,(D.faceY+shaftEnd)/2,p.z],m.steel,'y');
  const knob=s.knob(root,[p.x,p.y,p.z],p.r,'y');
  // Base knob pointer is symmetric; replace it with a single index.
  const mark=knob.children.at(-1);
  mark.scale.x=.38; mark.position.x=p.r*.55;
  s.register(id,knob,['turn']);
  return knob;
 }
 if(state.hardened) {
  display(130,17,855,185,c=>digital(c,state.dcCurrentA,'A',4));
  text('DC I',[30,7],[776,-91.7,185]);
  s.box(root,[56,22,34],[330,-83,112],enamel);
  s.box(root,[4,4,89],[330,-75,65.5],m.steel);
  s.box(root,[22,18,4],[330,-75,12],m.metal);
 }
 const fieldKnob=dial('field'), frequencyKnob=dial('frequency');
 const tuneKnob=state.hardened?dial('tune'):null;
 const phaseKnob=state.hardened?dial('phase'):null;
 if(state.hardened) {
  text('TUNE',[48,8],[965,-91.7,103]);
  text(`${G.frequencyPitch} MHz/rev`,[54,6],[965,-91.7,46]);
  display(54,18,960,132,c=>digital(c,state.tuneMHz,'MHz',3));
  display(54,18,960,163,c=>digital(c,state.rfCurrentMA,'mA',2));
  const selector=s.cylinder(root,8,8,[649,-95,44],m.black,'y');s.register('input',selector,['press']);
  text('INPUT',[30,7],[649,-91.7,61]);
  display(42,13,655,77,c=>{
   base(c); c.fillStyle='#b7f8d7';c.textAlign='center';c.textBaseline='middle';
   c.font=`${c.canvas.height*.62}px monospace`;
   c.fillText(state.input,c.canvas.width/2,c.canvas.height/2,c.canvas.width*.9);
  });
  display(42,14,706,77,c=>digital(c,state.phaseDeg,'deg',1,true));
  text('PHASE',[38,6],[706,-91.7,91]);
  text('90 deg/rev',[49,6],[706,-91.7,26]);
  display(52,17,330,112,c=>digital(c,state.stageMM,'mm',1,true));
  text('STAGE',[40,7],[330,-94.2,125],'#edf3f4');
 }
 if (!state.hardened) {
  text('DC FIELD',[54,8],[566,-91.7,70]);
  text(`${G.fieldMin.toFixed(2)}–${G.fieldMax.toFixed(2)} T`,
   [59,7],[566,-91.7,23]);
 }
 text('FREQUENCY',[108,11],[state.hardened?855:880,-91.7,117]);
 text(`${G.frequencyMin}–${G.frequencyMax} MHz`,
  [114,10],[880,-91.7,35]);
 text(`${G.frequencyPitch} MHz / rev`,[114,state.hardened?7:9],[880,-91.7,state.hardened?26:22]);

 // Native tuning graduations, in fractions of one mechanical revolution.
 function dialScale(p,pitch,unit) {
  const r=p.r+7;
  for(let j=0;j<40;j++) {
   const a=j*Math.PI/20;
   const tick=s.box(root,[j%10===0?1.2:.65,.45,j%10===0?4:2],
    [p.x+r*Math.sin(a),-91.7,p.z+r*Math.cos(a)],m.ink);
   tick.rotation.y=a;
  }
  text(`${pitch} ${unit}/rev`,[76,7],
   [p.x+((p.r>20)?76:0),-91.8,p.z+(p.r>20?0:42)]);
 }
 if (!state.hardened) dialScale(D.controls.field,G.fieldPitch,'T');
 else text('DC',[32,6],[566,-91.7,26]);
 // Frequency scale calibration is printed beneath its dial.
 for(let j=0;j<50;j++) {
  const a=j*Math.PI/25,r=34;
  const tick=s.box(root,[j%10===0?1.3:.65,.45,j%10===0?4:2],
   [880+r*Math.sin(a),-91.7,76+r*Math.cos(a)],m.ink);
  tick.rotation.y=a;
 }
 s.ring(root,7.5,10,2,[611,-92,44],m.metal,'z')
  .geometry.rotateX(Math.PI/2);
 const power=s.cylinder(root,7,8,[611,-95,44],m.black,'y');
 s.register('power',power,['press']);
 text('RF',[20,7],[611,-91.7,61]);
 const led=s.cylinder(root,2,1,[625,-91.6,44],ledOff,'y');
 text('I/O',[18,6],[611,-99.1,44],'#eaf0ed');

 // Top sockets end exactly at the cable attachment heights.
 for(const x of [600,830,930]) {
  const y=x===600?45:42;
  s.cylinder(root,5,4,[x,y,222],m.metal);
  s.cylinder(root,2,2,[x,y,225],x===600?m.black:red);
 }

 let maxPenetration=0;
 function recordClearances() {
  // Full rotational envelopes versus faceplate and adjacent control envelopes.
  // Shafts and button seating are intentional fixed endpoint contacts.
  const controls=Object.entries(D.controls).filter(([id])=>state.hardened||!['tune','phase','input'].includes(id));
  let penetration=0;
  for(const [id,p] of controls) {
   if(!['power','input'].includes(id))
    penetration=Math.max(penetration,p.y+3.5-D.faceY);
  }
  for(let i=0;i<controls.length;i++) for(let j=i+1;j<controls.length;j++) {
   const a=controls[i][1],b=controls[j][1];
   penetration=Math.max(penetration,
    a.r+b.r+1.2-Math.hypot(a.x-b.x,a.z-b.z));
  }
  if(state.trimAttachment)
   penetration=Math.max(penetration,...Object.values(attachmentClearances(STATIC_SITE)).map(x=>-x));
  if(state.hardened)
   penetration=Math.max(penetration,...Object.values(stageClearances(state.stageMM)).map(x=>-x));
  maxPenetration=Math.max(maxPenetration,penetration,0);
 }
 function render(view=FRONT) {
  // Positive turns are clockwise when viewed from the front.
  h.spin(fieldKnob,-2*Math.PI*state.winding.field);
  h.spin(frequencyKnob,-2*Math.PI*state.winding.frequency);
  if(tuneKnob) h.spin(tuneKnob,-2*Math.PI*((state.tuneMHz-3)/G.frequencyPitch));
  if(phaseKnob) h.spin(phaseKnob,-2*Math.PI*state.phaseDeg/BRIDGE.phasePitchDeg);
  if(carriage) carriage.userData.movingAssembly.position.z=state.stageMM;
  led.material=state.power?ledOn:ledOff;
  for(const {tex,draw} of displays) {
   draw(tex.canvas.getContext('2d'));
   tex.texture.needsUpdate=true;
  }
  recordClearances();
  s.render(view);
 }
 recordClearances();
 return {
  ...s,render,
  audit:()=>({
   max_recorded_penetration:maxPenetration,
   ...(state.trimAttachment?{attachment_clearances_mm:attachmentClearances(STATIC_SITE)}:{}),
   ...(state.hardened?{stage_clearances_mm:stageClearances(state.stageMM)}:{}),
   scope:'mm; full control rotation and full carriage travel versus RF, fixed sphere and its lateral stem, guide bores/stops, ruler, housing, Hall and yokes. Bonded joints and fixed cable endpoints excluded.'
  })
 };
}
