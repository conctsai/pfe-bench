import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,AXES,mechanicalAudit} from './senarmont-geometry.js';
import {rad} from './senarmont-physics.js';
export {FRONT,meterView,calibrationView,railView,compensatorView,sampleView} from './senarmont-geometry.js';

export function makeSenarmontRenderer(canvas,s,renderSize,readDisplay){
 const st=createStage(canvas,{renderSize}),h=hardware(st);
 const {root,materials:m,box,cylinder,ring,panel,texture,register}=st;
 const navy=st.mat('#304f64',.5,.4),cream=st.mat('#eee8d9',.02,.72),gold=st.mat('#c9a65f',.65,.3),teal=st.mat('#4c8080',.5,.34);
 const glass=st.mat('#aac4d2',.1,.2);glass.transparent=true;glass.opacity=.26;glass.depthWrite=false;
 const film=st.mat('#344b60',.1,.32);film.transparent=true;film.opacity=.62;
 const label=(text,size,pos,color='#253a45',axis='z')=>h.print(root,text,size,pos,color,axis);
 box(root,G.bench,[0,0,-12],m.bench);
 for(let x=-500;x<=500;x+=50)for(let y=-275;y<=275;y+=50)cylinder(root,1.4,.15,[x,y,.12],m.ink);
 box(root,G.rail.size,G.rail.center,navy);
 for(const y of [39,141])box(root,[825,2,2],[-40,y,41],m.metal);
 for(const x of [-444,364])for(const y of [49,131])st.bolt(root,[x,y,40.6],2.8);
 label('NORMAL INCIDENCE  /  635 nm',[330,10],[-60,35.7,28],'#e2ecee','y');
 function pedestal(x,bottom){
  box(root,[64,68,8],[x,G.axisY,44],m.black);
  cylinder(root,7,bottom-48,[x,G.axisY,(bottom+48)/2],m.steel);
  for(const dx of [-25,25])for(const dy of [-25,25])st.bolt(root,[x+dx,G.axisY+dy,48.6],2.1);
 }
 pedestal(G.sourceX,160);
 box(root,[82,65,50],[G.sourceX,G.axisY,G.axisZ],navy);
 cylinder(root,11,7,[G.sourceFace-3.5,G.axisY,G.axisZ],m.black,'x');
 const source=cylinder(root,G.beamRadius,.2,[G.sourceFace+.11,G.axisY,G.axisZ],st.mat('#341b17'),'x');
 label('635 nm',[61,9],[G.sourceX,57.3,193],'#e4ecee','y');
 label('COLLIMATED',[70,6],[G.sourceX,57.3,178],'#e4ecee','y');
 const rotors={};
 for(const [id,x,material,name]of [['P',G.polarizerX,m.metal,'P / LINEAR'],['Q',G.compensatorX,gold,'Qc / STANDARD'],['A',G.analyzerX,teal,'A / ANALYSER']]){
  pedestal(x,G.axisZ-G.bearingRadius);
  ring(root,G.bearingBore,G.bearingRadius,2*G.bearingHalfDepth,[x,G.axisY,G.axisZ],navy,'x');
  const rotor=new THREE.Group();rotor.name='sen-'+id+'-rotor';rotor.position.set(x,G.axisY,G.axisZ);root.add(rotor);rotors[id]=rotor;
  ring(rotor,G.clearRadius,G.rotorRadius,2*G.rotorHalfDepth,[0,0,0],material,'x');
  cylinder(rotor,G.clearRadius,1.4,[0,0,0],id==='Q'?glass:film,'x');
  box(rotor,[.2,3.2,1.2],[G.rotorHalfDepth+.15,30.2,0],cream);
  const axis=new THREE.Group();axis.name='sen-'+id+'-axis';axis.rotation.x=rad(s.calibration.zeros[id]);rotor.add(axis);
  for(const sign of [-1,1])box(axis,[.2,5,1.25],[G.rotorHalfDepth+.18,sign*26.2,0],id==='Q'?m.ink:gold);
  const scale=texture(1200,1200,c=>{
   c.clearRect(0,0,1200,1200);c.strokeStyle='#e8efed';c.fillStyle='#e8efed';c.textAlign='center';c.textBaseline='middle';
   for(let d=0;d<360;d++){
    const a=rad(d),lo=d%10===0?503:d%5===0?530:551;
    c.lineWidth=d%10===0?3:1.3;c.beginPath();c.moveTo(600+lo*Math.cos(a),600+lo*Math.sin(a));c.lineTo(600+577*Math.cos(a),600+577*Math.sin(a));c.stroke();
    if(d%30===0){c.font='34px sans-serif';c.fillText(String(d),600+467*Math.cos(a),600+467*Math.sin(a));}
   }
  });
  const face=panel(root,[86,86],[x+G.bearingHalfDepth+.2,G.axisY,G.axisZ],scale,'x');
  if(face){face.material.transparent=true;face.material.alphaTest=.01;face.userData.ignoreRay=true;}
  box(root,[60,22,25],[x,G.axisY-38,97],navy);
  label(name,[86,7],[x,55.7,57],'#e3eeee','y');
  label('ENC 0.01 deg',[62,5],[x,G.axisY-49.1,97],'#e4eeee','y');
  h.cable(root,[[x,G.axisY-48,88],[x-8,0,52],[x+12,-56,10],[x+20,-128,17]],m.rubber,1.4);
 }
 // X is keyed at 45 degrees. Only its transverse, anti-rotation carriage moves.
 box(root,[78,132,8],[G.sampleX,135,44],m.black);
 for(const dx of [-25,25])box(root,[5,108,7],[G.sampleX+dx,135,51.5],m.metal);
 for(const y of [77.5,192.5]){
  box(root,[74,7,15],[G.sampleX,y,55.5],navy);
  st.bolt(root,[G.sampleX-31,y,63.6],2);st.bolt(root,[G.sampleX+31,y,63.6],2);
 }
 cylinder(root,2.6,114,[G.sampleX,135,52],m.steel,'y');
 const screw=st.knob(root,[G.sampleX,69,52],6,'y');screw.name='sen-X-leadscrew';
 const carriage=new THREE.Group();carriage.name='sen-X-carriage';carriage.position.set(G.sampleX,G.axisY,0);root.add(carriage);
 // The two dovetail shoes support a bridge at the guide's top surface.
 box(carriage,[66,18,8],[0,0,59],teal);
 cylinder(carriage,7,G.axisZ-G.sampleRadius-63,[0,0,(G.axisZ-G.sampleRadius+63)/2],m.steel);
 ring(carriage,G.clearRadius,G.sampleRadius,2*G.sampleHalfDepth,[0,0,G.axisZ],teal,'x');
 cylinder(carriage,G.clearRadius,1.4,[0,0,G.axisZ],glass,'x');
 const sampleAxis=new THREE.Group();sampleAxis.name='sen-X-axis';sampleAxis.position.z=G.axisZ;sampleAxis.rotation.x=-rad(G.sampleFast);carriage.add(sampleAxis);
 for(const sign of [-1,1])box(sampleAxis,[.2,7,1.8],[G.sampleHalfDepth+.2,sign*27,0],gold);
 h.print(carriage,'X / KEYED',[58,7],[0,-9.2,59],'#e7eeee','y');
 label('X TRAVEL / mm',[92,7],[G.sampleX,69,41.2]);
 label('0 IN',[34,6],[G.sampleX+52,90,42]);label('90 OUT',[40,6],[G.sampleX+52,180,42]);
 for(let d=0;d<=90;d+=5)box(root,[d%30===0?9:4,.6,.2],[G.sampleX+34,90+d,48.2],cream);
 pedestal(326,158);
 box(root,[43,65,54],[325.5,G.axisY,G.axisZ],m.black);
 cylinder(root,13,.4,[G.sensorX+.2,G.axisY,G.axisZ],m.rubber,'x');
 const spot=cylinder(root,G.beamRadius,.08,[G.sensorX-.05,G.axisY,G.axisZ],st.mat('#271915'),'x');
 label('Si / mW',[47,8],[325.5,57.3,191],'#dde9e9','y');
 h.cable(root,[[339,67,168],[372,23,72],[352,-67,15],[360,-135,26]],m.rubber,1.8);

 box(root,[260,6,140],[-318,-184,82],cream);box(root,[268,36,8],[-318,-180,4],m.black);
 box(root,[18,12,8],[-318,-180,10],m.black);
 const certificate=texture(1300,700,c=>{
  c.fillStyle='#eee8d9';c.fillRect(0,0,1300,700);c.textAlign='left';c.fillStyle='#253e4b';
  c.font='bold 49px sans-serif';c.fillText('CALIBRATION  /  635 nm',45,64);
  const cal=s.calibration,z=v=>(v>=0?'+':'')+v.toFixed(2)+' deg';
  const rows=[`Qc retardance: ${cal.compensatorRetardance.toFixed(2)} deg  (slow - fast)`,
   `P zero: ${z(cal.zeros.P)}    Q fast zero: ${z(cal.zeros.Q)}`,
   `A transmission zero: ${z(cal.zeros.A)}`,
   'X: keyed FAST +45.00 deg; normal 0.00 deg',
   `Extinction P ${cal.extinction.P}:1 / A ${cal.extinction.A}:1`,
   'Angle basis (+Y, -Z); clockwise from +X',
   'Azimuth = encoder minus calibrated zero',
   'Encoder 0.01 deg; X travel 0.01 mm',
   'P / Q / A jog: 10 deg/turn; X: 5 mm/turn'];
  c.font='35px sans-serif';rows.forEach((t,j)=>c.fillText(t,45,133+j*64,1210));
 });
 panel(root,[256,138],G.certificate,certificate,'y');
 for(const x of [-439,-197])for(const z of [18,146])st.bolt(root,[x,-187.5,z],1.5,'y');

 // A real controller, not an answer panel: raw meters, independent jogs,
 // a bounded X demand, and manual one-reading STORE. No null/solve action.
 box(root,[500,126,158],G.console,navy);box(root,[496,2,154],[150,G.faceY,89],cream);
 for(const x of [-88,388])for(const z of [18,160])st.bolt(root,[x,G.faceY-1.2,z],1.8,'y');
 for(const x of [-78,378])for(const y of [-245,-152])cylinder(root,6,10,[x,y,5],m.rubber);
 box(root,[472,3,91],[150,G.faceY-1,115],m.black);
 const screen=texture(2320,435,()=>{});panel(root,[464,87],[150,G.faceY-2.7,115],screen,'y');
 label('SENARMONT  /  INDEPENDENT ROTATION STAGES',[430,5],[150,G.faceY-1.2,164],undefined,'y');
 const knobs={};
 for(const [id,x,title,pitch]of [['P',-50,'P ANGLE','10 deg / turn'],['Q',28,'Q FAST AXIS','10 deg / turn'],['A',106,'A ANGLE','10 deg / turn'],['X',184,'X TRANSLATE','5 mm / turn']]){
  cylinder(root,3,8,[x,G.faceY-3,39],m.metal,'y');
  const k=st.knob(root,[x,G.faceY-8,39],10,'y');k.name='sen-'+id+'-jog';register(id,k,['turn']);knobs[id]=k;
  label(title,[69,5.5],[x,G.faceY-1.2,61],undefined,'y');label(pitch,[68,4.5],[x,G.faceY-1.2,17],undefined,'y');
 }
 const buttons={};
 for(const [id,x,z,title]of [['power',278,47,'LAMP'],['range',344,47,'RANGE'],['record',278,23,'STORE'],['clear',344,23,'CLEAR']]){
  const b=new THREE.Group();b.position.set(x,G.faceY-5,z);root.add(b);box(b,[57,6,18],[0,0,0],m.black);register(id,b,['press']);
  buttons[id]=texture(342,108,()=>{});panel(b,[55,16],[0,-3.15,0],buttons[id],'y');
  if(z>30)label(title,[58,4.7],[x,G.faceY-1.2,62],undefined,'y');
 }
 function drawScreen(){
  if(!screen)return;const c=screen.canvas.getContext('2d'),r=readDisplay();
  c.fillStyle='#112b30';c.fillRect(0,0,2320,435);c.fillStyle='#c9e1de';c.textAlign='left';c.textBaseline='alphabetic';
  c.font='30px sans-serif';c.fillText('PHOTODIODE  /  mW',30,36);
  c.fillStyle=r.overload?'#ff9b79':'#e8f4d1';c.font='101px monospace';
  const digits=Math.max(0,Math.round(-Math.log10(r.quantum)));
  c.fillText(r.overload?'OVER':r.power.toFixed(digits),30,139);
  c.fillStyle='#c9e1de';c.font='28px monospace';
  c.fillText(`FS ${r.range.toFixed(2)} mW   STEP ${r.quantum.toFixed(digits)}`,30,182);
  const position=r.slide<.03?'IN':r.slide>89.97?'OUT':'TRAVEL';
  c.font='33px monospace';c.fillText(`X ${r.slide.toFixed(2)} mm  [${position}]`,30,229);
  c.font='27px monospace';c.fillText(`X SET ${r.slideDemand.toFixed(2)} mm   LAMP ${r.lamp?'ON':'OFF'}`,30,269);
  for(let j=0;j<3;j++){
   const id=AXES[j],x=865+475*j;
   c.fillStyle='#bdd6d5';c.font='31px sans-serif';c.fillText(id+' ENCODER / deg',x,36);
   c.fillStyle=id==='Q'?'#f4d190':'#dcf0d2';c.font='65px monospace';c.fillText(r.encoders[id].toFixed(2)+'°',x,120);
   c.fillStyle='#c0d8d7';c.font='28px monospace';c.fillText('SET '+r.demands[id].toFixed(2)+'°',x,169);
   c.fillText('ω '+r.velocities[id].toFixed(2)+'°/s',x,213);
  }
  c.font='28px sans-serif';c.fillStyle=r.moving?'#f3d59c':'#aee3c8';
  c.fillText(`${r.moving?'SLEW':'SETTLED'}     t = ${r.time.toFixed(2)} s     LOG ${s.records.length}`,865,269);
  c.strokeStyle='#6d9797';c.lineWidth=2;c.beginPath();c.moveTo(30,291);c.lineTo(2285,291);c.stroke();
  c.fillStyle='#b6d4d2';c.font='25px monospace';
  c.fillText('STORE #        P /deg      Q /deg      A /deg      X /mm           I /mW       TIME /s',30,321);
  c.fillStyle='#deeddb';c.font='30px monospace';
  s.records.slice(-2).forEach((v,j)=>{
   const line=String(v.id).padStart(4)+'        '+AXES.map(id=>v.encoders[id].toFixed(2).padStart(8)).join('    ')
    +'    '+v.slide.toFixed(2).padStart(7)+'     '+(v.overload?'OVER':v.power.toFixed(6)).padStart(10)+'     '+v.time.toFixed(2).padStart(8);
   c.fillText(line,30,363+j*48,2250);
  });
  screen.texture.needsUpdate=true;
 }
 function buttonText(t,text,on=false){
  if(!t)return;const c=t.canvas.getContext('2d');c.fillStyle=on?'#315f47':'#19383e';c.fillRect(0,0,342,108);
  c.fillStyle='#e2eed6';c.font='48px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,171,55,330);t.texture.needsUpdate=true;
 }
 function update(){
  for(const id of AXES)rotors[id].rotation.x=-rad(s.axes[id].position);
  carriage.position.y=G.axisY+s.slide.position;
  h.spin(screw,-s.slide.position/G.slidePitch*2*Math.PI);
  for(const id of [...AXES,'X'])h.spin(knobs[id],-s.winding[id]*2*Math.PI);
  source.material.color.set(s.power?'#dc4a32':'#341b17');
  const light=Math.max(0,Math.min(1,s.sensorFlux/1.9));spot.material.color.setRGB(.09+.79*light,.045+.12*light,.035+.04*light);
  buttonText(buttons.power,s.power?'ON':'OFF',s.power);buttonText(buttons.range,s.range+' mW');
  buttonText(buttons.record,'STORE');buttonText(buttons.clear,'CLEAR');drawScreen();
 }
 return {...st,audit:()=>mechanicalAudit(s),render(view){update();st.render(view);}};
}
