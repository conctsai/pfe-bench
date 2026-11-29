import {createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {P,PHASOR_FRONT} from './phasor-geometry.js';
import {paintScope} from './phasor-screen.js';

export const phasorScopeView=()=>({horizontal:0,vertical:4,zoom:2.05,target:[390,-117,249]});
export const phasorSourceView=()=>({horizontal:0,vertical:8,zoom:2.7,target:[975,-236,149]});
export const phasorCircuitView=()=>({horizontal:0,vertical:81,zoom:2.1,target:[969,240,53]});
export const phasorCalibrationView=()=>({horizontal:0,vertical:80,zoom:2.4,target:[420,31,419]});
export const phasorControlsView=()=>({horizontal:0,vertical:5,zoom:3,target:[650,-122,231]});

export function makePhasorRenderer(canvas,state,renderSize) {
 const s=createStage(canvas,{renderSize:renderSize??[1280,720]}),h=hardware(s);
 const {root,materials:m,box,cylinder,texture,panel}=s;
 const navy=s.mat('#263f52',.35,.45),enamel=s.mat('#dce1da',.15,.54);
 const red=s.mat('#bd453b',.2,.45),yellow=s.mat('#e6b844',.2,.5),cyan=s.mat('#409dc4',.2,.5);
 const green=s.mat('#477869',.25,.48),ink='#263e4b',knobs=[],buttons=[];
 const label=(text,w,d,pos,color=ink,axis='y')=>h.print(root,text,[w,d],pos,color,axis);
 const wire=(points,material=m.rubber,r=2)=>h.cable(root,points,material,r);
 function cabinet(x,y,z,w,depth,height,title) {
  for(const xx of [x-w/2+25,x+w/2-25])for(const yy of [y-depth/2+30,y+depth/2-30])
   cylinder(root,10,z-height/2,[xx,yy,(z-height/2)/2],m.rubber);
  box(root,[w,depth,height],[x,y,z],navy);
  const face=y-depth/2-1;
  box(root,[w-10,2,height-10],[x,face,z],enamel);
  for(const xx of [x-w/2+14,x+w/2-14])for(const zz of [z-height/2+14,z+height/2-14])
   s.bolt(root,[xx,face-1.3,zz],2,'y');
  label(title,w-45,11,[x,face-1.5,z+height/2-16]);
  return face-1;
 }
 function knob(id,title,caption,face,detented=false) {
  const [x,y,z]=P.controls[id];
  const collar=s.ring(root,6,25,2,[x,face-1,z],m.metal,'z');collar.geometry.rotateX(Math.PI/2);
  cylinder(root,5,11,[x,y+5,z],m.steel,'y');
  const k=s.knob(root,[x,y,z],P.knobRadius,'y');
  // A radial pointer rather than a diameter stripe, to disambiguate 180 degrees.
  const pointer=k.children.at(-1);pointer.position.x=11;pointer.scale.x=.42;
  s.register(id,k,['turn']);knobs.push({id,k,face,detented});
  const count=detented?7:40;
  for(let i=0;i<count;i++) {
   const a=detented?3*Math.PI/4-i*Math.PI/4:2*Math.PI*i/count;
   const tick=box(root,[.8,.3,detented?5:(i%5?2:5)],
    [x+30*Math.cos(a),face-.6,z+30*Math.sin(a)],m.ink);
   tick.rotation.y=Math.PI/2-a;
  }
  label(title,116,9,[x,face-.7,z+39]);
  label(caption,124,7,[x,face-.7,z-37]);
 }
 function button(id,caption,face,material) {
  const [x,y,z]=P.controls[id];cylinder(root,12,3,[x,face-1,z],m.metal,'y');
  const cap=cylinder(root,9,7,[x,y,z],material,'y');s.register(id,cap,['press']);
  buttons.push({id,cap,face});label(caption,85,8,[x,face-.5,z-18]);
 }
 function bnc(x,y,z,title,color) {
  cylinder(root,10,7,[x,y,z],m.metal,'y');cylinder(root,6.5,11,[x,y-6,z],color,'y');
  label(title,125,10,[x,y+5,z+25],color===yellow?'#87671d':color===cyan?'#215f77':ink);
  return [x,y-14,z];
 }
 box(root,[1230,790,24],[610,25,-12],m.bench);
 box(root,[1230,9,28],[610,-366,-14],m.black);
 const scopeFace=cabinet(420,26,230,640,274,370,'DIGITAL OSCILLOSCOPE  •  2 CHANNEL  •  DC INPUTS');
 const q=P.screen;
 box(root,[q.width+12,5,q.height+12],[q.x,q.y+3,q.z],m.black);
 const screen=texture(2175,1275,()=>{});
 const screenPanel=panel(root,[q.width,q.height],[q.x,q.y,q.z],screen,'y');
 if(screenPanel)screenPanel.castShadow=false;
 knob('ch1','CH1  VOLTS / DIV','45° / step',scopeFace,true);
 knob('ch2','CH2  VOLTS / DIV','45° / step',scopeFace,true);
 knob('timebase','TIME / DIV','45° / step',scopeFace,true);
 button('run','RUN / STOP',scopeFace,green);
 label('1 MΩ  •  COMMON SHIELDS = G',348,8,[363,scopeFace-.5,47]);
 const ch1=bnc(209,-119,83,'CH1  A–G',yellow),ch2=bnc(435,-119,83,'CH2  B–G',cyan);

 // The calibration sticker is real equipment information, never DUT properties.
 box(root,[530,160,1],[420,31,416],m.white);
 const cal=texture(2120,640,(c,cv)=>{
  c.fillStyle='#eeeedd';c.fillRect(0,0,cv.width,cv.height);c.fillStyle=ink;
  c.textAlign='left';c.textBaseline='middle';
  const line=(t,y,size=57)=>{c.font=size+'px monospace';c.fillText(t,50,y);};
  line('AUDIO CALIBRATION  •  Rin1 = Rin2 = 1.000 MΩ',68,62);
  line('CH   Gain (V/V)     −3 dB (Hz)    Delay (ns)',185);
  line(' 1    1.00000        1000000          0',284,68);
  line(' 2    0.99960         950000         40',385,68);
  line('Single-pole response • DC coupled • 14-bit ADC',493,53);
  line('Positive lag = CH2 later than CH1 • 10 MSa/s max',580,50);
 });
 panel(root,[528,158],[420,31,417.2],cal);

 const sourceFace=cabinet(975,-115,143,360,238,226,'SINE GENERATOR  •  AUDIO');
 box(root,[300,4,56],[975,sourceFace-2,201],m.black);
 const sourceScreen=texture(1450,250,()=>{});
 panel(root,[292,50],[975,sourceFace-4.2,201],sourceScreen,'y');
 label('OPEN-CIRCUIT RMS  •  Rs = 50.00 Ω',318,10,[975,sourceFace-.5,164]);
 knob('frequency','FREQUENCY','100 Hz/rev  ·  100–2000 Hz',sourceFace);
 knob('amplitude','AMPLITUDE','0.500 V/rev  ·  0.100–5.000 V',sourceFace);
 button('output','OUTPUT',sourceFace,red);
 const generator=bnc(834,sourceFace-6,68,'OUT / G',red);
 // A genuinely different circuit: no bridge arms, null detector or adjustable standard.
 h.housing(root,[384,330,44],[969,247,28],navy,8);
 box(root,[374,320,2],[969,247,51],enamel);
 label('GROUNDED SERIES IMPEDANCE FIXTURE',338,11,[969,393,52.3],ink,'z');
 label('A → COIL → B → Rref → G',300,11,[969,370,52.3],ink,'z');
 const node={};
 for(const [id,color] of [['A',yellow],['B',cyan],['G',m.black]]) {
  node[id]=h.terminal(root,P.nodes[id],color);
  const [x,y,z]=P.nodes[id];label(id,25,12,[x-19,y+19,z+.2],ink,'z');
 }
 const groundLeft=h.terminal(root,[832,112,53],m.black);
 wire([groundLeft,[966,112,65],node.G],m.rubber,2.6);
 label('G  •  COMMON GROUND / ALL SHIELDS',306,10,[969,96,52.3],ink,'z');
 label('CH1: A–G     CH2: B–G',235,11,[934,212,52.3],ink,'z');
 label('DC COUPLING  •  1 MΩ INPUTS',220,9,[923,187,52.3],ink,'z');

 h.housing(root,[186,84,40],[962,296,78],navy,5);
 box(root,[176,74,2],[962,296,99],m.black);
 label('UNKNOWN COIL',136,12,[962,316,100.3],'#e7eadd','z');
 label('TERMINALS A–B',125,11,[962,291,100.3],'#e7eadd','z');
 const coilA=h.terminal(root,[880,296,101],red),coilB=h.terminal(root,[1044,296,101],m.black);
 wire([node.A,[855,296,103],coilA],yellow);
 wire([coilB,[1071,296,102],node.B],cyan);

 for(const x of [1060,1140])for(const y of [158,240])cylinder(root,3,7,[x,y,55.5],m.steel);
 box(root,[100,100,18],[1100,199,68],green);
 box(root,[96,96,1],[1100,199,78],m.white);
 const refB=h.terminal(root,[1100,244,79],cyan),refG=h.terminal(root,[1100,154,79],m.black);
 label('Rref  •  CAL',85,9,[1100,220,79],ink,'z');
 label('330.00 Ω',91,13,[1100,200,79],ink,'z');
 label('±0.02%  •  nonind.',91,7,[1100,183,79],ink,'z');
 wire([node.B,[1100,272,82],refB],cyan);
 wire([refG,[1100,136,85],node.G]);

 // Each BNC has a real coax jacket ending in separate tip and shield leads.
 // The three shield leads terminate on the SAME exposed ground bus. Crossings
 // are insulated, at different heights; no floating or shorted differential probe.
 const split1=[809,350,70],split2=[986,139,75],splitG=[1145,356,82];
 wire([ch1,[209,-290,54],[757,-303,42],[765,323,67],split1],m.rubber,3);
 wire([split1,[820,326,83],node.A],yellow);
 wire([split1,[798,256,66],[805,151,67],groundLeft],m.rubber,1.7);
 wire([ch2,[435,-265,57],[776,-274,49],[784,167,66],split2],m.rubber,3);
 wire([split2,[1024,145,85],[1033,259,123],node.B],cyan);
 wire([split2,[1030,120,76],node.G],m.rubber,1.7);
 wire([generator,[824,-332,53],[1190,-337,47],[1199,345,73],splitG],m.rubber,3);
 wire([splitG,[1027,344,117],[858,336,97],node.A],red);
 wire([splitG,[1167,239,72],[1154,120,79],node.G],m.rubber,1.7);
 for(const p of [split1,split2,splitG])cylinder(root,5,11,p,m.black,'x');

 let lastFrame=null,lastRun=null,lastSource='',maxPenetration=0;
 function sync() {
  for(const {id,k,detented} of knobs)
   h.spin(k,(detented?3*Math.PI/4:0)-2*Math.PI*state.winding[id]);
  for(const {id,cap} of buttons)cap.position.y=P.controls[id][1]+((id==='run'?state.running:state.output)?.8:0);
  if(lastFrame!==state.scope||lastRun!==state.running) {
   lastFrame=state.scope;lastRun=state.running;
   if(screen) {paintScope(screen.canvas.getContext('2d'),screen.canvas,state);screen.texture.needsUpdate=true;}
  }
  const signature=JSON.stringify([state.frequencyHz,state.amplitudeV,state.output]);
  if(signature!==lastSource&&sourceScreen) {
   lastSource=signature;
   const c=sourceScreen.canvas.getContext('2d'),cv=sourceScreen.canvas;
   c.fillStyle='#132d2e';c.fillRect(0,0,cv.width,cv.height);
   c.fillStyle='#bdebd2';c.textAlign='left';c.textBaseline='middle';c.font='100px monospace';
   c.fillText(state.frequencyHz.toFixed(0)+' Hz',32,83);
   c.textAlign='right';c.font='91px monospace';c.fillText(state.amplitudeV.toFixed(3)+' Vrms',cv.width-32,83);
   c.textAlign='center';c.font='57px sans-serif';c.fillStyle=state.output?'#bdebd2':'#f4bd8d';
   c.fillText('SINE  •  OUTPUT '+(state.output?'ON':'OFF')+'  •  HI-Z RATING',cv.width/2,194);
   sourceScreen.texture.needsUpdate=true;
  }
 }
 function audit() {
  const r=P.knobEnvelope,clearances=[];
  // Front/back clearance uses the actual cap positions; radial checks use their
  // complete swept envelopes, valid at every continuous shaft angle and stop.
  for(const {id,k,face} of knobs)clearances.push(face-(k.position.y+3.5));
  for(let i=0;i<knobs.length;i++)for(let j=i+1;j<knobs.length;j++) {
   const a=knobs[i].k.position,b=knobs[j].k.position;
   if(Math.abs(a.y-b.y)<10)clearances.push(Math.hypot(a.x-b.x,a.z-b.z)-2*r);
  }
  for(const {cap,face} of buttons)clearances.push(face-(cap.position.y+3.5));
  // Screen bezel, enclosure edges, source LCD and adjacent press/connector caps.
  clearances.push(650-r-(q.x+q.width/2+6),740-650-r,415-335-r,
   201-28-(113+r),900-r-795,1155-1035-r,
   159-77-r-12,Math.hypot(1035-1108,113-57)-r-12,
   Math.hypot(900-834,113-68)-r-10);
  const minimum=Math.min(...clearances);
  maxPenetration=Math.max(maxPenetration,Math.max(0,-minimum));
  return {max_recorded_penetration:maxPenetration,min_clearance_mm:minimum,
   scope:'mm; captive rotary swept envelopes and 0.8 mm latching button travel versus panels, screen/LCD bezels, cabinet edges and adjacent controls. Fixed shafts, mounts and terminal/cable joints excluded.'};
 }
 sync();audit();
 return {...s,render(view=PHASOR_FRONT){sync();audit();s.render(view);},audit};
}
