import {createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {T,cellToWorld} from './transit-geometry.js';
import {buildTransitOptics} from './transit-apparatus.js';
import {drawTransitScope} from './transit-scope.js';
import {transitMechanics} from './transit-mechanics.js';

export function makeTransitRenderer(canvas,state,renderSize=[2560,1440],read){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,ring,cylinder,texture,panel}=stage;
 const blue=stage.mat('#315a70',.45,.4),cream=stage.mat('#e7e8df',.08,.65);
 const displays=[],knobs={},buttons={},mounts={};
 const print=(t,size,p,color='#21424e')=>h.print(root,t,size,p,color);
 box(root,T.base.size,T.base.center,m.bench).name='transit.bench';
 for(const x of [58,1202])box(root,[16,915,14],[x,75,-35],m.black);
 for(const [name,body,title] of [['source',T.source,'GATED RF / PULSE GENERATOR'],['controller',T.controller,'BEAM TRANSLATION / CLOSED LOOP'],['receiver',T.receiver,'DIGITAL STORAGE OSCILLOSCOPE']]){
  const [x,y,z]=body.center,[w,depth,height]=body.size,top=z+height/2;
  h.housing(root,body.size,body.center,blue,9).name=name+'.body';
  box(root,[w-5,depth-5,1.2],[x,y,top+.2],cream).name=name+'.face';
  print(title,[w-24,9],[x,y+depth/2-13,top+1]);
 }
 print('ACOUSTIC TRANSIT / PULSED LIGHT DIFFRACTION',[470,15],[338,-359,1]);
 function display(spec,draw){
  const [w,ht]=spec.size,[x,y,z]=spec.center;
  box(root,[w+6,ht+6,3],[x,y,z+1],m.black);
  const tex=texture(1800,Math.round(1800*ht/w),()=>{}),face=panel(root,[w,ht],[x,y,z+2.6],tex);
  if(face){face.castShadow=false;displays.push({tex,draw});}
 }
 function bg(c,title){
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#112d36';c.fillRect(0,0,w,ht);c.fillStyle='#abc8cd';
  c.textAlign='left';c.textBaseline='middle';c.font=`600 ${ht*.068}px sans-serif`;c.fillText(title,w*.04,ht*.10);return [w,ht];
 }
 display(T.sourceFace,(c,d)=>{
  const [w,ht]=bg(c,'CW SYNTHESIZER → MIXER ← GATE');
  c.fillStyle='#b8f4de';c.font=`600 ${ht*.235}px monospace`;c.fillText('80.00 MHz',w*.04,ht*.32);
  c.fillStyle='#e7d89d';c.font=`600 ${ht*.132}px monospace`;c.fillText(`BURST ${d.widthUs.toFixed(2)} µs`,w*.04,ht*.555);
  c.font=`${ht*.104}px monospace`;c.fillText(`PEAK ${d.powerW.toFixed(2)} W  |  5.00 kHz`,w*.04,ht*.752);
  c.fillStyle='#a5c8d0';c.font=`${ht*.083}px sans-serif`;
  c.fillText(`LASER ${d.laser?'OPEN':'CLOSED'}  |  ${d.run?'TRAIN RUN':d.triggerReady?'SINGLE READY':'RETRIGGER BUSY'}`,w*.04,ht*.914);
 });
 display(T.positionFace,(c,d)=>{
  const [w,ht]=bg(c,'LINEAR ENCODER / TRANSDUCER → BEAM MIDPLANE');
  c.fillStyle='#baf2d9';c.font=`600 ${ht*.31}px monospace`;c.fillText('X  '+d.beamMm.toFixed(2)+' mm',w*.04,ht*.39);
  c.fillStyle='#e6d8ae';c.font=`${ht*.136}px monospace`;c.fillText(`SET ${d.beamSetMm.toFixed(2)} mm    ${d.moving?'MOVING':'IN POSITION'}`,w*.04,ht*.694);
  c.fillStyle='#a9c7cd';c.font=`${ht*.088}px sans-serif`;c.fillText('0.01 mm RES  |  TRAVEL 2–48 mm  |  MAX 8 mm/s',w*.04,ht*.907);
 });
 display(T.scopeFace,drawTransitScope);
 const labels={amplitude:['RF BURST POWER','0.10 W / rev'],width:['GATE WIDTH','0.25 µs / rev'],beam:['X DRIVE / SET','2.50 mm / rev'],
  cursorA:['CURSOR A','2.00 µs / rev'],cursorB:['CURSOR B','2.00 µs / rev'],timebase:['TIME / DIV','0.25 µs/div / rev']};
 for(const id of Object.keys(labels)){
  const p=T.controls[id],seat=T.knob.mount;
  mounts[id]=ring(root,seat.inner,seat.outer,seat.height,[p[0],p[1],p[2]+seat.z],m.metal,'z');mounts[id].name=id+'.annular-mount';
  const ticks=texture(512,512,c=>{c.clearRect(0,0,512,512);c.strokeStyle='#294a57';for(let i=0;i<40;i++){
   const a=i*Math.PI/20;c.lineWidth=i%4?1.5:3;c.beginPath();c.moveTo(256+203*Math.cos(a),256+203*Math.sin(a));c.lineTo(256+236*Math.cos(a),256+236*Math.sin(a));c.stroke();}});
  const face=panel(root,[76,76],[p[0],p[1],p[2]+seat.z],ticks);if(face){face.material.transparent=true;face.castShadow=false;face.userData.ignoreRay=true;}
  knobs[id]=h.dialKnob(root,p,T.knob.radius);stage.register(id,knobs[id],['turn']);
  print(labels[id][0],[id==='beam'?186:117,8.5],[p[0],p[1]+46,p[2]+seat.z]);
  print(labels[id][1],[id==='beam'?186:119,8.5],[p[0],p[1]-45,p[2]+seat.z]);
 }
 for(const id of ['laser','run','pulse']){
  const p=T.controls[id],seat=T.button.mount;
  mounts[id]=ring(root,seat.inner,seat.outer,seat.height,[p[0],p[1],p[2]+seat.z],m.metal,'z');mounts[id].name=id+'.annular-mount';
  buttons[id]=cylinder(root,T.button.radius,T.button.height,p,stage.mat('#466370',.4,.4));stage.register(id,buttons[id],['press']);
  print({laser:'LASER',run:'RUN / STOP',pulse:'SINGLE'}[id],[68,8],[p[0],p[1]-24,p[2]-3]);
 }
 print('SINGLE: RUN OFF / 200 µs REARM',[246,8],[243,-288,79]);
 print('CH2 FIXED ELECTRONIC SKEW: UNCALIBRATED',[390,8],[947,139,87]);
 const cal=T.calibration,plate=texture(1800,880,c=>{
  c.fillStyle='#e9e0be';c.fillRect(0,0,1800,880);c.fillStyle='#24404c';c.textAlign='center';c.textBaseline='middle';c.font='55px monospace';
  const lines=['PULSE TRANSIT / CALIBRATION',
   'X = 0 : PIEZO / CRYSTAL INTERFACE','X ENCODER: 0.01 mm   •   SCALE: mm',
   'BEAM 1/e² DIAMETER: 1.80 mm','CH1: 1.00 V/W   CH2: 1.50 V/mW',
   'PD RESPONSE τ = 0.080 µs','TIMEBASE: ±50 ppm  /  SAMPLE: 10 ns',
   'λ₀ = 632.8 nm   /   RF = 80.00 MHz'];
  lines.forEach((t,i)=>c.fillText(t,900,(i+.6)*880/lines.length,1740));
 });
 box(root,[cal.size[0]+3,cal.size[1]+3,2],[cal.center[0],cal.center[1],cal.center[2]-1],m.black);
 panel(root,cal.size,[cal.center[0],cal.center[1],cal.center[2]+.05],plate);
 // Physically separate balanced mixer and envelope pick-off, with RF, gate
 // and detector cables. Split long cable spans for conservative contact bounds.
 box(root,[62,50,28],[455,-61,25],m.metal).name='rf.balanced-mixer';
 print('MIXER',[51,8],[455,-50,39.1]);print('RF × GATE',[52,7],[455,-67,39.1]);
 box(root,[42,28,19],[487,22,23.5],blue).name='rf.envelope-detector';print('RF ENV',[36,6],[487,22,33.1],'#daeeee');
 const wire=(points,color=m.rubber,r=1.35)=>{for(let i=1;i<points.length;i++)h.cable(root,[points[i-1],points[i]],color,r).name='fixed.coax';};
 const rf=h.terminal(root,[376,-70,79],m.metal),gate=h.terminal(root,[376,-167,79],m.metal);
 print('CW',[30,6],[374,-49,80]);print('GATE',[33,6],[374,-190,80]);
 wire([rf,[415,-48,68],[430,-48,42]]);
 wire([gate,[413,-123,61],[445,-83,42]],stage.mat('#b19548',.3,.5));
 wire([[480,-58,41],[535,-20,171],[550,10,171],cellToWorld([-3,0,145])]);
 wire([[480,-44,41],[488,6,38]]);
 const ch1=h.terminal(root,[761,8,88],stage.mat('#ccad50',.3,.5));
 const ext=h.terminal(root,[851,8,88],m.metal);
 print('CH1',[44,6],[761,-5,87]);print('EXT',[44,6],[851,-5,87]);
 wire([[487,37,37],[487,52,174],[695,52,174],[706,8,109],ch1],stage.mat('#b6a055',.3,.5));
 wire([gate,[411,-195,100],[683,-195,105],[710,-49,106],ext],m.rubber,1.15);
 // Rear input bracket and detector flex connection remain outside the screen.
 box(root,[430,26,8],[947,442,82],blue).name='scope.rear-io-bracket';
 print('CH2 / PIN PD',[110,7],[798,442,86.1]);
 const optics=buildTransitOptics(stage,h);
 root.traverse(o=>{if(o.isMesh&&o.geometry.type==='PlaneGeometry'){
  o.material.polygonOffset=true;o.material.polygonOffsetFactor=-1;o.material.polygonOffsetUnits=-1;
 }});
 let last=null;
 function sync(){
  const d=read();optics.update(d,state.beamMm);
  for(const id of Object.keys(knobs))h.spin(knobs[id],-2*Math.PI*state.winding[id]);
  for(const id of Object.keys(buttons)){
   buttons[id].position.z=T.controls[id][2]-state.buttonTravel[id];
   const on=id==='pulse'?d.pulseAgeUs!==null&&d.pulseAgeUs<d.widthUs:d[id];
   buttons[id].material.color.set(on?'#68ad89':'#426072');
  }
  if(d!==last)for(const item of displays){item.draw(item.tex.canvas.getContext('2d'),d);item.tex.texture.needsUpdate=true;}
  last=d;
 }
 sync();const physicsReport=transitMechanics(stage,state,{knobs,buttons,mounts,...optics},read);
 const render=stage.render;
 return {...stage,render(view){sync();render(view);},physicsReport,audit:physicsReport};
}
