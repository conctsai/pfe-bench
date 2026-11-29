import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {STATIC_SITE, attachmentClearances} from './local-field.js';
import {drawMicrocell} from './local-field-render.js';
import {makeDispersionPanel} from './dispersion-panel.js';

const D = {
 bench: {size:[1000,420,20], pos:[600,35,0]},
 magnet: {x:365,y:25,z:175,gap:[348,382]},
 detector: {x:630,y:0,z:120,w:220,d:180,h:200},
 radio: {x:880,y:0,z:120,w:240,d:180,h:200},
 faceY:-91,
 controls: {
  field:{x:570,y:-100,z:47,r:17},
  frequency:{x:880,y:-100,z:76,r:27},
  power:{x:630,y:-95,z:47,r:9}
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
 text('CW  /  MAGNETIC RESONANCE',[300,12],[600,-183,-3],
  '#dce6e8');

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
 text('ELECTROMAGNET',[156,13],[365,-25.6,276],'#e9eff2');
 text('B',[13,12],[334.5,-21.5,175]);

 // Sample, RF solenoid and Hall probe all fit between the pole tips.
 if (state.trimAttachment) {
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
  s.ring(root,4.7,8.1,2,[365,25,z],cream,'z');
 s.box(root,[2,9,22],[377,25,175],m.black);
 s.box(root,[2,4,47],[377,25,209.5],cream);
 h.cable(root,[
  [377,25,233],[377,25,244],[377,110,244],
  [475,130,235],...(state.variant==='dispersion'?[[565,126,321],[590,45,315]]:[[560,126,226],[600,45,226]])
 ],m.rubber,1.2);
 h.cable(root,[
  [372.3,25,159],[374,7,150],[365,-25,126],
  [410,-65,106],[485,-66,125],[495,110,236],
  ...(state.variant==='dispersion'?[[740,120,323],[830,42,315]]:[[740,120,237],[830,42,226]])
 ],copper,.8);
 h.cable(root,[
  [372.3,25,189],[374,8,195],[365,-28,220],
  [415,-66,233],[490,-60,242],[510,115,246],
  ...(state.variant==='dispersion'?[[770,125,324],[930,42,315]]:[[770,125,244],[930,42,226]])
 ],m.rubber,.8);

 if (state.variant==='dispersion') return makeDispersionPanel(s,h,state,ledOn,ledOff);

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
 text(state.variant==='dispersion'?'PHASE DETECTOR  ·  D':'PHASE DETECTOR  ·  A',
  [192,12],[630,-91.7,204],'#ffffff');
 text(state.variant==='dispersion'?'DISPERSION':'ABSORPTION',
  [120,9],[630,-92,186]);
 text('RF OSCILLATOR',[196,15],[880,-91.7,204]);
 text(`CW   •   B₁ ${G.driveUT} µT`,[150,10],[880,-91.7,185]);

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
 display(158,28,630,111,c=>digital(c,state.signalMV,'mV',2,true));
 text('HALL Bx',[59,10],[686,-91.7,89]);
 display(74,22,686,64,c=>digital(c,state.fieldT,'T',4));
 display(183,39,880,155,c=>digital(c,state.frequencyMHz,'MHz',3));
 text('CALIBRATED HALL',[88,8],[684,-91.7,39]);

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
 const fieldKnob=dial('field'), frequencyKnob=dial('frequency');
 text('DC FIELD',[54,9],[570,-91.7,76]);
 text(`${G.fieldMin.toFixed(2)}–${G.fieldMax.toFixed(2)} T`,
  [59,8],[570,-91.7,23]);
 text('FREQUENCY',[108,11],[880,-91.7,117]);
 text(`${G.frequencyMin}–${G.frequencyMax} MHz`,
  [114,10],[880,-91.7,35]);
 text(`${G.frequencyPitch} MHz / rev`,[114,9],[880,-91.7,22]);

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
 dialScale(D.controls.field,G.fieldPitch,'T');
 // Frequency scale calibration is printed beneath its dial.
 for(let j=0;j<50;j++) {
  const a=j*Math.PI/25,r=34;
  const tick=s.box(root,[j%10===0?1.3:.65,.45,j%10===0?4:2],
   [880+r*Math.sin(a),-91.7,76+r*Math.cos(a)],m.ink);
  tick.rotation.y=a;
 }
 s.ring(root,9.5,12,2,[630,-92,47],m.metal,'z')
  .geometry.rotateX(Math.PI/2);
 const power=s.cylinder(root,9,8,[630,-95,47],m.black,'y');
 s.register('power',power,['press']);
 text('RF',[27,9],[630,-91.7,74]);
 const led=s.cylinder(root,3,1,[650,-91.6,47],ledOff,'y');
 text('I / O',[28,7],[630,-99.1,47],'#eaf0ed');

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
  const controls=Object.entries(D.controls);
  let penetration=0;
  for(const [id,p] of controls) {
   if(id!=='power')
    penetration=Math.max(penetration,p.y+3.5-D.faceY);
  }
  for(let i=0;i<controls.length;i++) for(let j=i+1;j<controls.length;j++) {
   const a=controls[i][1],b=controls[j][1];
   penetration=Math.max(penetration,
    a.r+b.r+1.2-Math.hypot(a.x-b.x,a.z-b.z));
  }
  if(state.trimAttachment)
   penetration=Math.max(penetration,...Object.values(attachmentClearances(STATIC_SITE)).map(x=>-x));
  maxPenetration=Math.max(maxPenetration,penetration,0);
 }
 function render(view=FRONT) {
  // Positive turns are clockwise when viewed from the front.
  h.spin(fieldKnob,-2*Math.PI*state.winding.field);
  h.spin(frequencyKnob,-2*Math.PI*state.winding.frequency);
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
   scope:'mm; rotating controls and optional trim/microcell versus RF, Hall and poles. Bonded supports and fixed cable endpoints excluded.'
  })
 };
}
