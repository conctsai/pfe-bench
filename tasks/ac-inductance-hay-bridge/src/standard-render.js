import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {S,STANDARD_FRONT} from './standard-geometry.js';
import {rotorForMH} from './standard-physics.js';

export const standardMeterView=()=>({horizontal:0,vertical:83,zoom:2.65,target:[237,153,102]});
export const standardSourceView=()=>({horizontal:0,vertical:83,zoom:2.9,target:[239,-168,100]});
export const standardDialView=()=>({horizontal:0,vertical:83,zoom:2.45,target:[1000,210,76]});
export const standardRatioView=()=>({horizontal:0,vertical:83,zoom:2.1,target:[831,-181,70]});
export const standardBoxView=()=>({horizontal:0,vertical:83,zoom:3.5,target:[1045,-16,74]});
export const standardBridgeView=()=>({horizontal:0,vertical:83,zoom:1.03,target:[875,14,51]});
export const standardCalibrationView=()=>({horizontal:0,vertical:83,zoom:3.4,target:[802,-196,53]});

export function makeStandardRenderer(canvas,state,renderSize) {
 const s=createStage(canvas,{renderSize:renderSize??[1280,720]}),h=hardware(s);
 const {root,materials:m,box,cylinder,texture,panel}=s;
 const navy=s.mat('#274956',.35,.45),enamel=s.mat('#e4e5d8',.1,.62);
 const copper=s.mat('#946343',.45,.42),green=s.mat('#3c7563',.2,.5);
 const red=s.mat('#b64238',.15,.5),yellow=s.mat('#cb9a37',.3,.45),blue=s.mat('#337d9e',.2,.45);
 const ink='#233e49',displays=[],knobs=[];
 const label=(text,w,d,pos,color=ink)=>h.print(root,text,[w,d],pos,color);
 const wire=(points,material=m.rubber,r=2)=>h.cable(root,points,material,r);
 function display(x,y,z,w,d,draw) {
  box(root,[w+6,d+6,3],[x,y,z-2],m.black);
  const tex=texture(1400,Math.round(1400*d/w),()=>{}),p=panel(root,[w,d],[x,y,z],tex);
  if(p)p.castShadow=false;
  displays.push({tex,draw});
 }
 function blank(c,cv,color) {
  c.fillStyle=color;c.fillRect(0,0,cv.width,cv.height);
  c.textAlign='center';c.textBaseline='middle';
 }
 function counter(c,cv,text) {
  blank(c,cv,'#f3eed9');
  const shade=c.createLinearGradient(0,0,0,cv.height);
  shade.addColorStop(0,'#919483');shade.addColorStop(.27,'#fffbe8');
  shade.addColorStop(.75,'#f1edd9');shade.addColorStop(1,'#929687');
  c.fillStyle=shade;c.fillRect(0,0,cv.width,cv.height);
  c.fillStyle=ink;c.font=`600 ${cv.height*.68}px monospace`;
  c.fillText(text,cv.width/2,cv.height*.52,cv.width*.95);
 }
 function port(pos,mat,name,dy=16) {
  const end=h.terminal(root,pos,mat);label(name,28,10,[pos[0],pos[1]+dy,pos[2]+.2]);return end;
 }
 function knob(id,caption,range,face,bounds) {
  const [x,y,z]=S.controls[id];
  s.ring(root,6,27,2,[x,y,face+2],m.metal,'z');
  cylinder(root,5,10,[x,y,z-4],m.steel);
  const k=h.dialKnob(root,[x,y,z],S.knobRadius);s.register(id,k,['turn']);
  knobs.push({id,k,face,bounds});
  for(let i=0;i<50;i++) {
   const a=2*Math.PI*i/50,major=i%5===0;
   const tick=box(root,[major?.7:.4,major?4:2,.2],[x+31*Math.sin(a),y+31*Math.cos(a),face+.25],m.ink);
   tick.rotation.z=-a;
  }
  if(id==='rotor') {
   label('Ls ROTOR',98,9,[x-117,y+15,face+.3]);
   label('18° / rev',98,9,[x-117,y-4,face+.3]);
   label('0–180°',98,9,[x+117,y+15,face+.3]);
   label('10-turn worm',100,8,[x+117,y-4,face+.3]);
  } else {
   label(caption,190,7.5,[x,y-(id==='box'?31:37),face+.3]);
   label(range,190,6.5,[x,y-(id==='box'?39:49),face+.3]);
  }
 }

 box(root,[1360,820,24],[665,0,-12],m.bench);
 box(root,[1360,10,27],[665,-405,-13],m.black);
 h.housing(root,[350,620,90],[240,7,51],navy,9);
 box(root,[340,610,2],[240,7,97],enamel);
 label('PHASE-SENSITIVE NULL DETECTOR',307,12,[239,293,98.3]);
 label('B − C  ·  DIFFERENTIAL INPUT 1.000 MΩ',298,9,[235,271,98.3]);
 for(const [channel,y] of [['X',208],['Y',109]]) {
  display(233,y,102,267,68,(c,cv)=>{
   const v=channel==='X'?state.xMV:state.yMV,over=channel==='X'?state.xOverload:state.yOverload;
   blank(c,cv,'#153334');c.fillStyle='#c6eed7';
   c.textAlign='left';c.font=`${cv.height*.26}px sans-serif`;
   c.fillText(channel,cv.width*.045,cv.height*.30);
   c.textAlign='right';c.font=`600 ${cv.height*.51}px monospace`;
   c.fillText(over?'OL':(v<0?'−':'+')+Math.abs(v).toFixed(2),cv.width*.825,cv.height*.33);
   c.font=`${cv.height*.22}px sans-serif`;c.fillText('mV',cv.width*.97,cv.height*.36);
   // A calibrated moving bar, driven by the SAME rounded native X/Y reading.
   const left=cv.width*.09,right=cv.width*.91,mid=(left+right)/2,yy=cv.height*.73;
   c.strokeStyle='#628e82';c.lineWidth=3;c.beginPath();c.moveTo(left,yy);c.lineTo(right,yy);c.stroke();
   c.font=`${cv.height*.125}px sans-serif`;c.textAlign='center';
   for(const t of [-1000,-500,0,500,1000]) {
    const x=mid+(right-left)/2*t/1000;c.beginPath();c.moveTo(x,yy-9);c.lineTo(x,yy+9);c.stroke();
    c.fillText(String(t),x,cv.height*.93);
   }
   const x=mid+(right-left)/2*v/S.meterLimitMV;
   c.fillStyle='#f1c463';c.fillRect(x-5,yy-19,10,29);
  });
 }
 label('X IN-PHASE  ·  Y QUADRATURE  ·  RMS',300,9,[235,56,98.3]);
 label('±1000 mV  ·  0.01 mV RES  ·  τ = 0.18 s',300,9,[235,36,98.3]);
 box(root,[300,1,.3],[240,9,98.3],m.metal);
 label('REGULATED SINE SOURCE  ·  A–D',282,12,[237,-23,98.3]);
 label('1.000 V RMS  ·  400–1000 Hz',276,10,[236,-45,98.3]);
 display(249,-105,102,222,55,(c,cv)=>{
  blank(c,cv,'#153334');c.fillStyle='#c6eed7';c.font=`600 ${cv.height*.51}px monospace`;
  c.fillText(state.frequencyHz.toFixed(0)+' Hz',cv.width/2,cv.height*.31);
  c.font=`${cv.height*.23}px sans-serif`;c.fillStyle=state.power?'#bdebd2':'#f4bb83';
  c.fillText('OUTPUT '+(state.power?'ON':'OFF'),cv.width/2,cv.height*.79);
 });
 knob('frequency','FREQUENCY  ·  100 Hz / rev','400–1000 Hz  ·  1 Hz steps',98,[65,415,-303,317]);
 const [px,py,pz]=S.controls.power;cylinder(root,12,3,[px,py,100],m.metal);
 const power=cylinder(root,9,7,[px,py,pz],m.black);s.register('power',power,['press']);
 label('OUTPUT',76,9,[px,py-27,98.3]);
 const lamp=s.mat('#324739',.1,.5);cylinder(root,3,2,[px+26,py,100],lamp);
 const detB=port([398,232,99],yellow,'B'),detC=port([398,82,99],blue,'C');
 const srcA=port([398,-89,99],red,'A'),srcD=port([398,-269,99],m.black,'D');

 h.housing(root,[790,684,40],[890,15,27],navy,8);
 box(root,[780,674,2],[890,15,49],enamel);
 label('STANDARD-INDUCTOR COMPARISON BRIDGE',590,13,[890,-315,50.3]);
 const node={};
 for(const [id,color,dy] of [['A',red,18],['B',yellow,17],['C',blue,17],['D',m.black,-16],['E',m.black,17]])
  node[id]=port(S.nodes[id],color,id,dy);

 // Opaque legacy-family specimen, upper arm A--B. No geometry encodes Lx or Rx.
 h.housing(root,[210,102,46],[615,184,78],navy,6);
 box(root,[200,92,2],[615,184,102],m.black);
 label('UNKNOWN COIL',167,13,[615,199,103.3],'#e6eada');
 label('SEALED  ·  A–B',148,11,[615,177,103.3],'#e6eada');
 const ux=h.terminal(root,[615,222,104],red),ub=h.terminal(root,[615,145,104],yellow);
 wire([node.A,[615,311,73],ux],red);wire([ub,[615,90,83],node.B],yellow);

 // The two resistive ratio arms are deliberately UNEQUAL and at the bottom.
 for(const [x,y,id,value,topNode] of [[615,-157,'P',S.pOhm,'B'],[1045,-205,'Q',S.qOhm,'C']]) {
  box(root,[111,118,18],[x,y,60],green);box(root,[105,112,1],[x,y,69.5],m.white);
  label(id+'  ·  '+topNode+'–D',87,10,[x,y+24,70.3]);
  label(value.toFixed(2)+' Ω',98,12,[x,y,70.3]);
  label('CAL ±0.02%  ·  nonind.',99,7,[x,y-22,70.3]);
  const up=h.terminal(root,[x,y+52,71],m.black),dn=h.terminal(root,[x,y-52,71],m.black);
  wire([node[topNode],[x,y+91,70],up]);
  wire([dn,[x,-290,66],node.D]);
 }

 // Two-winding air-core variometer with a 10-turn worm, real angular pointer,
 // nonlinear mH graduations and a calibrated encoder/counter. This is NOT a capacitor.
 h.housing(root,[340,280,22],[1000,210,61],copper,9);
 box(root,[330,270,2],[1000,210,73],m.white);
 label('AIR-CORE INDUCTANCE STANDARD',293,10,[1000,337,74.3]);
 display(1000,313,77,216,24,(c,cv)=>counter(c,cv,'Ls  '+state.standardLmH.toFixed(3)+' mH'));
 const dial=S.dial;
 cylinder(root,70,2,[dial.x,dial.y,75],m.white);
 s.ring(root,69,73,6,[dial.x,dial.y,78],m.metal,'z');
 const scale=texture(1024,1024,(c,cv)=>{
  c.clearRect(0,0,cv.width,cv.height);c.fillStyle='#eee9d7';
  c.beginPath();c.arc(512,512,512,0,2*Math.PI);c.fill();
  const cx=512,cy=512,r=dial.radius*1024/138;
  c.strokeStyle=ink;c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
  for(let L=2;L<=25;L+=.5) {
   const a=Math.PI-rotorForMH(L)*Math.PI/180,major=Number.isInteger(L);
   c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(cx+r*Math.cos(a),cy-r*Math.sin(a));
   c.lineTo(cx+(r-(major?25:12))*Math.cos(a),cy-(r-(major?25:12))*Math.sin(a));c.stroke();
  }
  c.font='43px sans-serif';
  for(const L of [2,3,5,8,12,16,20,23,25]) {
   const a=Math.PI-rotorForMH(L)*Math.PI/180;
   c.fillText(String(L),cx+345*Math.cos(a),cy-345*Math.sin(a));
  }
  c.font='55px sans-serif';c.fillText('Ls / mH',cx,cy+87);
  c.font='34px sans-serif';c.fillText('CALIBRATED  ·  400–1000 Hz',cx,cy+387);
 });
 const dialPrint=panel(root,[138,138],[dial.x,dial.y,dial.z],scale);
 if(dialPrint) {dialPrint.material.transparent=true;dialPrint.material.depthWrite=false;dialPrint.castShadow=false;dialPrint.userData.ignoreRay=true;}
 const needle=new THREE.Group();needle.position.set(dial.x,dial.y,78.4);root.add(needle);
 box(needle,[dial.needleLength,1.25,.5],[dial.needleLength/2,0,0],red);
 cylinder(root,3,3,[dial.x,dial.y,78.3],m.black);
 display(1000,188,77,106,14,(c,cv)=>counter(c,cv,'θ '+state.rotorDeg.toFixed(2)+'°'));
 knob('rotor','Ls ROTOR  ·  18° / rev','0–180°  ·  10-turn captive worm',74,[830,1170,70,350]);
 const lsA=port([849,282,75],red,'A'),lsE=port([1151,282,75],m.black,'E');
 wire([node.A,[822,307,81],lsA],red);
 wire([lsE,[1220,280,92],[1222,170,75],node.E]);

 h.housing(root,[260,150,22],[1045,-17,61],navy,7);
 box(root,[250,140,2],[1045,-17,73],m.white);
 label('SERIES RESISTANCE BOX  ·  Rb',224,10,[1045,42,74.3]);
 display(1045,17,77,139,23,(c,cv)=>counter(c,cv,state.boxOhm.toFixed(2)+' Ω'));
 knob('box','Rb  ·  5 Ω / rev','0.00–35.00 Ω  ·  CAL ±0.01 Ω',74,[915,1175,-92,58]);
 const rbE=port([1158,19,75],m.black,'E'),rbC=port([932,19,75],blue,'C');
 wire([node.E,[1200,33,82],rbE]);wire([rbC,[903,-63,83],node.C],blue);

 // Calibration data only. Worked balance equations belong to the human guide.
 box(root,[230,138,1],[800,-196,51],m.white);
 const card=texture(1380,828,(c,cv)=>{
  blank(c,cv,'#efefdf');c.fillStyle=ink;c.textAlign='left';
  const line=(t,y,size=53)=>{c.font=size+'px monospace';c.fillText(t,35,y);};
  line('STANDARD CALIBRATION',70,61);
  line('A–E : Ls + winding loss',186,49);
  line('rs = 3.600 Ω  ±0.010 Ω',290,59);
  line('Ls  2.000–25.000 mH',405,56);
  line('encoder 0.01° / 0.001 mH',505,46);
  line('20°C  ·  400–1000 Hz',623,54);
  line('E–C : Rb    B–C : detector',742,45);
 });
 panel(root,[228,136],[800,-196,52.2],card);

 wire([detB,[477,236,113],[498,54,79],node.B],yellow,2.2);
 wire([detC,[455,95,117],[756,65,78],[811,-65,74],[939,-95,72],node.C],blue,2.2);
 wire([srcA,[441,-58,155],[442,333,130],[756,347,95],node.A],red,2.2);
 wire([srcD,[469,-300,95],[740,-300,70],node.D],m.rubber,2.2);

 let previous='',maxPenetration=0;
 function sync() {
  for(const {id,k} of knobs)h.spin(k,-2*Math.PI*state.winding[id]);
  needle.rotation.z=Math.PI-state.winding.rotor*S.rotorPitch*Math.PI/180;
  power.position.z=pz-(state.power?.8:0);
  lamp.color.set(state.power?'#71d99e':'#324739');lamp.emissive.set(state.power?'#1b5730':'#000000');
  const signature=JSON.stringify([state.power,state.frequencyHz,state.rotorDeg,state.standardLmH,
   state.boxOhm,state.xMV,state.yMV,state.xOverload,state.yOverload]);
  if(signature===previous)return;previous=signature;
  for(const {tex,draw} of displays)if(tex) {draw(tex.canvas.getContext('2d'),tex.canvas);tex.texture.needsUpdate=true;}
 }
 function audit() {
  const r=S.knobEnvelope,clearances=[];
  for(const {k,face,bounds} of knobs) {
   const p=k.position;clearances.push(p.z-3.5-face,p.x-bounds[0]-r,bounds[1]-p.x-r,
    p.y-bounds[2]-r,bounds[3]-p.y-r);
  }
  for(let i=0;i<knobs.length;i++)for(let j=i+1;j<knobs.length;j++) {
   const a=knobs[i].k.position,b=knobs[j].k.position;
   clearances.push(Math.hypot(a.x-b.x,a.y-b.y)-2*r);
  }
  // Needle sweeps ONLY the calibrated upper semicircle, never the counter below.
  clearances.push(needle.position.z-.25-dial.z,69-dial.needleLength-.7,
   dial.y-73-(S.controls.rotor[1]+r), // dial bezel versus rotor grip
   313-15-(dial.y+73), // actual Ls counter bezel versus the circular dial rim
   69-Math.hypot((106+6)/2,dial.y-188+(14+6)/2), // angular encoder bezel stays inside rim
   17-14-(-42+r),-105-30-(-203+r),
   power.position.z-3.5-98,Math.hypot(280-px,-203-py)-r-9);
  const minimum=Math.min(...clearances);
  maxPenetration=Math.max(maxPenetration,Math.max(0,-minimum));
  return {max_recorded_penetration:maxPenetration,min_clearance_mm:minimum,
   rotor_travel_deg:state.winding.rotor*S.rotorPitch,
   scope:'mm; actual captive rotary swept envelopes and 0.8 mm output-cap travel versus faces, module edges, counters, adjacent controls; angular pointer versus dial/rim. Fixed shaft bearings, terminals and wire joints excluded.'};
 }
 sync();audit();
 return {...s,render(view=STANDARD_FRONT){sync();audit();s.render(view);},audit};
}
