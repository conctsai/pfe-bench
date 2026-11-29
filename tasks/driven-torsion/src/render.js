import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,inputPlate} from './geometry.js';
import {instrumentReading} from './physics.js';
import {drawRecorder} from './recorder-display.js';
import {detectorPositions} from './sensor.js';
import {makeBinaryTrack,makeAperture} from './aperture-geometry.js';
import {makeHeadHousing} from './head-housing.js';
import {batchRigidMeshes} from './rigid-meshes.js';

export function makeRenderer(canvas,state,renderSize,readDisplay=()=>instrumentReading(state)) {
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage;
 const h=hardware(stage),L=layoutFor(state.variant),compact=state.variant==='module';
 const teal=stage.mat(compact?'#632f3e':'#22555c',.4,.38);
 const cream=stage.mat('#e7e2cc',.12,.57),brass=stage.mat('#c59b4d',.46,.43);
 const red=stage.mat('#ac3c32',.3,.43);
 const print=(text,size,p,color='#233b43')=>h.print(root,text,size,p,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1020,12,20],[600,278,-8],m.black);
 function enclosure(def) {
  h.housing(root,def.size,def.center,teal,8);
  const top=def.center[2]+def.size[2]/2;
  box(root,[def.size[0]-6,def.size[1]-6,1],[def.center[0],def.center[1],top+.5],cream);
  return top+1;
 }
 const baseTop=enclosure(L.base);
 if(L.controller)enclosure(L.controller);
 const [sx,sy,sz]=L.face.center,[sw,sh]=L.face.size;
 print('POHL  /  DRIVEN TORSION',[sw,11],[sx,sy+sh/2+17,sz+.25]);
 if(compact)print(L.label,[sw,8],[sx,181,sz+.25]);
 else h.print(root,L.label,[150,12],[sx,-156.3,26],'#e7e2cc','y');
 const network=inputPlate(state),networkPrint=texture(1024,340,c=>{
  const A=G.frontend.A,B=G.frontend.B;
  c.fillStyle='#e4dfcc';c.fillRect(0,0,1024,340);
  c.strokeStyle='#8b9591';c.lineWidth=8;c.strokeRect(4,4,1016,332);
  c.fillStyle='#233c44';c.textAlign='left';c.textBaseline='middle';c.font='bold 31px sans-serif';
  c.fillText('A / B',24,28);
  c.font='23px sans-serif';c.fillText('R / C',96,69);c.fillText('R / C',470,69);
  c.font='27px monospace';
  const row=(name,q,y)=>{
   c.fillText(name,24,y);
   c.fillText(`${(q.lowR/1000).toFixed(0)} kΩ / ${(q.lowC*1e6).toFixed(2)} μF`,96,y);
   c.fillText(`${(q.coupleR/1e6).toFixed(2)} MΩ / ${(q.coupleC*1e6).toFixed(2)} μF`,470,y);
  };
  row('A',A,111);row('B',B,153);
  c.font='24px sans-serif';
  
  c.fillText('REF SINE 0.500 Hz  •  0.500 Vpk  •  ',24,238);
  
 });
 panel(root,network.size,network.center,networkPrint,'y');
 box(root,[sw+8,sh+8,3],[sx,sy,sz+1.5],m.black);
 box(root,[sw+2,sh+2,1],[sx,sy,sz+3.5],m.metal);
 const screen=texture(1320,Math.round(1320*sh/sw),()=>{});
 const glass=panel(root,[sw,sh],[sx,sy,sz+4.1],screen);
 if(glass)glass.castShadow=false;
 const frequency=h.dialKnob(root,L.controls.frequency,20);
 const torque=h.dialKnob(root,L.controls.torque,18);
 const cursor=h.dialKnob(root,L.controls.cursor,14);
 for(const knob of [frequency,torque,cursor])batchRigidMeshes(stage,knob);
 stage.register('frequency',frequency,['turn']);stage.register('torque',torque,['turn']);
 stage.register('cursor',cursor,['turn']);
 const button=cylinder(root,9,4,L.controls.power,red);
 const holdMat=stage.mat('#9b7240',.25,.4),rangeMat=stage.mat('#376f87',.25,.4);
 const hold=cylinder(root,8,4,L.controls.hold,holdMat);
 const range=cylinder(root,8,4,L.controls.range,rangeMat);
 stage.register('power',button,['press']);stage.register('hold',hold,['press']);
 stage.register('range',range,['press']);
 const sourceMat=stage.mat('#3c6d75',.25,.4);
 const source=cylinder(root,7,4,L.controls.source,sourceMat,compact?'z':'y');
 stage.register('source',source,['press']);
 if(compact) {
  print('HEAD',[28,6],[914,-36,sz+.3]);print('REF',[28,6],[914,-45,sz+.3]);
 } else {
  h.print(root,'HEAD',[25,6],[910,-156.4,31],'#e7e2cc','y');
  h.print(root,'REF',[25,6],[910,-156.4,22],'#e7e2cc','y');
 }
 const lampMat=stage.mat('#354e38',.15,.2);
 cylinder(root,2.5,1,[L.controls.power[0]-14,L.controls.power[1],sz+1],lampMat);
 for(const [id,label,pitch] of [
  ['frequency','Hz',G.frequency.perTurn.toFixed(3)+' Hz / turn'],
  ['torque','mN m',G.torque.perTurn.toFixed(2)+' mN m / turn'],
  ['cursor','s',G.cursor.perTurn.toFixed(2)+' s / turn']]) {
  const p=L.controls[id];
  print(label,[90,8.5],[p[0],p[1]-31,sz+.3]);
 }
 for(const [id,label] of [['power','RUN'],['hold','HOLD / LIVE'],['range','V RANGE']])
  print(label,[78,8],[L.controls[id][0],L.controls[id][1]-19,sz+.3]);

 const [cx,cy,cz]=L.wheel.center,r=L.wheel.radius,th=L.wheel.thickness;
 const standHeight=cz-baseTop;
 for(const dx of [-r*.72,r*.72]) {
  box(root,[14,24,standHeight],[cx+dx,cy+39,baseTop+standHeight/2],teal);
  stage.bolt(root,[cx+dx,cy+39,cz+1],3);
 }
 box(root,[r*1.65,24,16],[cx,cy+39,cz],teal);
 cylinder(root,5,76,[cx,cy+12,cz],m.steel,'y');
 const frame=new THREE.Group();root.add(frame);frame.position.set(cx,cy,cz);frame.rotation.x=Math.PI/2;
 ring(frame,r+5,r+32,5,[0,0,-3],cream,'z');
 const rotor=new THREE.Group();rotor.name='torsion-rotor';frame.add(rotor);
 cylinder(rotor,r,th,[0,0,0],brass);
 for(const radius of [.30,.60,.94])ring(rotor,r*radius-.35,r*radius+.35,.1,[0,0,th/2+.12],m.metal,'z');
 cylinder(rotor,10,12,[0,0,5],m.steel);
 box(rotor,[2,r-16,.5],[0,(r-16)/2+9,th/2+.5],m.ink);
 box(rotor,[3,14,1],[0,r+1,th/2+1],red);
 for(let a=-30;a<=30;a+=2) {
  const angle=a*Math.PI/180,major=a%10===0;
  const tick=box(frame,[major?1.3:.7,major?8:4,.4],
   [(r+11)*Math.sin(angle),(r+11)*Math.cos(angle),.1],m.ink);
  tick.rotation.z=-angle;
 }
 const scale=texture(1024,1024,c=>{
  c.clearRect(0,0,1024,1024);c.fillStyle='#263c40';c.font='bold 38px sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  for(let a=-30;a<=30;a+=10) {
   const ang=a*Math.PI/180,rr=(r+26)/(r+42)*512;
   c.fillText(a===0?'0':`${a>0?'+':''}${a}`,512+rr*Math.sin(ang),512-rr*Math.cos(ang));
  }
 });
 const scalePanel=panel(frame,[2*(r+42),2*(r+42)],[0,0,-.2],scale);
 if(scalePanel){scalePanel.material.transparent=true;scalePanel.material.depthWrite=false;scalePanel.userData.ignoreRay=true;scalePanel.castShadow=false;}
 // A flat spiral joins the rotating hub to a fixed outboard anchor.
 function springGeometry(angle) {
  const p=[],ix=[],N=180;
  for(let i=0;i<=N;i++) {
   const t=i/N,rho=9+(r*.46-9)*t,a=6*Math.PI*t-angle*(1-t);
   for(const [dr,dz] of [[-.35,-1.4],[.35,-1.4],[.35,1.4],[-.35,1.4]])
    p.push((rho+dr)*Math.cos(a),(rho+dr)*Math.sin(a),10+dz);
   if(i<N)for(let k=0;k<4;k++) {
    const a0=4*i+k,b0=4*i+(k+1)%4;
    ix.push(a0,b0,b0+4,a0,b0+4,a0+4);
   }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(ix);geo.computeVertexNormals();
  return geo;
 }
 const spring=stage.mesh(frame,springGeometry(state.angleRad),m.steel);
 let springAngle=state.angleRad;
 const armLength=r+15-r*.46;
 box(frame,[armLength,5,3],[r*.46+armLength/2,0,10],m.metal);
 cylinder(frame,3,17,[r+15,0,2],m.steel);
 stage.bolt(frame,[r*.46,0,12],2.5);
 h.print(frame,'SPRING',[armLength-9,3.5],[r*.46+armLength/2,0,11.6]);
 const copper=stage.mat('#b87840',.55,.4);
 ring(frame,12,29,24,[0,0,-31],m.black,'z');
 for(let z=-41;z<=-21;z+=2)ring(frame,28.7,30,.9,[0,0,z],copper,'z');
 cylinder(frame,18,4,[0,0,-46],m.steel);
 for(const x of [-18,18])box(frame,[9,54,28],[x,0,-31],teal);
 // A true radial stop is mounted tangentially to the pointer at ±30 degrees.
 for(const sign of [-1,1]) {
  const a=sign*G.stopDeg*Math.PI/180;
  const x=(r+1)*Math.sin(a)+sign*4.5*Math.cos(a);
  const y=(r+1)*Math.cos(a)-sign*4.5*Math.sin(a);
  const stop=box(frame,[6,16,3],[x,y,th/2+2],m.rubber);stop.rotation.z=-a;
  stage.bolt(frame,[(r+8)*Math.sin(a)+sign*4.5*Math.cos(a),
   (r+8)*Math.cos(a)-sign*4.5*Math.sin(a),th/2+3.7],1.7);
 }
 print('TORSION OSCILLATOR',[235,10],[cx,cy+113,baseTop+.3]);
 // Two air gaps keep the fixed eddy-current poles off the moving brass disc.
 const brakeMat=compact?teal:red, gap=th/2+10;
 for(const z of [-gap,gap])box(frame,[38,46,9],[0,-r+6,z],brakeMat);
 box(frame,[40,12,th+29],[0,-r-14,0],brakeMat);
 box(frame,[28,9,1],[0,-r+23,gap+5],m.metal);
 h.print(frame,compact?'SEALED BRAKE':'EDDY BRAKE',[34,6],[0,-r+9,gap+4.6],'#f4e8d3');
 const pedestalHeight=cz-r-20-baseTop;
 cylinder(root,10,pedestalHeight,[cx,cy,baseTop+pedestalHeight/2],m.metal);
 cylinder(root,23,5,[cx,cy,baseTop+2.5],teal);
 // Binary radial bright/dark stripes, matching the finite-area signal law.
 const track=makeBinaryTrack(stage,rotor,r,th/2+.24);
 batchRigidMeshes(stage,track);
 const encX=-r+5,detectors=detectorPositions(r);
 for(const z of [-th/2-9,th/2+9])box(frame,[20,18,8],[encX,0,z],cream);
 const diodeA=stage.mat('#73bea6',.2,.32),diodeB=stage.mat('#9682c1',.2,.32);
 // Active faces are on the rotor-facing underside of the head, not behind
 // an opaque cover. A diffuse emitter illuminates the reflective track.
 for(const [channel,material] of [['A',diodeA],['B',diodeB]])
  makeAperture(stage,frame,r,channel,th/2+4.75,material);
 const illuminator=stage.mat('#96c7de',.1,.3);illuminator.emissive.set('#173c50');
 cylinder(frame,.8,.4,[encX,-4,th/2+4.70],illuminator);
 box(frame,[8,20,th+26],[-r-9,0,0],teal);
 cylinder(root,4,cz-baseTop,[cx-r-13,cy+24,(cz+baseTop)/2],m.metal);
 cylinder(frame,4,12,[-r-11,0,-20],m.metal);
 h.print(frame,'ENC',[17,4.5],[encX,-3,th/2+13.1]);
 const blue=stage.mat('#397ba0',.35,.35);
 cylinder(frame,2,1,[encX,4,th/2+13.4],blue);
 // Native enclosed-head specification: fixed opaque walls, with all optical
 // and mechanical parts still present and driven by the same physical state.
 const head=makeHeadHousing(stage,frame,r);
 let driveCable,encoderCable;
 if(!compact) {
  const port=(y,color)=>{
   const g=new THREE.Group();root.add(g);g.position.set(sx-152,y,78);g.rotation.y=-Math.PI/2;
   h.terminal(g,[0,0,0],color);return [sx-164,y,78];
  };
  const drivePort=port(-25,red),encPort=port(33,blue);
  driveCable=h.cable(root,[drivePort,[sx-210,-26,68],[cx+138,cy+115,46],
   [cx+90,cy+132,120],[cx+48,cy+112,cz-20],head.ports.drive],m.rubber,2.4);
  encoderCable=h.cable(root,[encPort,[sx-210,48,47],[cx+132,cy+145,43],
   [cx-70,cy+138,48],[cx-48,cy+126,cz-20],head.ports.encoder],blue,1.8);
 } else {
  driveCable=h.cable(root,[[cx+96,cy+85,baseTop+2],[cx+96,cy+115,baseTop+18],
   [cx+70,cy+125,cz-50],[cx+48,cy+112,cz-20],head.ports.drive],m.rubber,2.2);
  encoderCable=h.cable(root,[[cx-r-5,cy+85,baseTop+2],[cx-r-19,cy+115,baseTop+8],
   [cx-65,cy+128,cz-50],[cx-48,cy+112,cz-20],head.ports.encoder],blue,1.8);
 }
 driveCable.name='head-drive-cable';encoderCable.name='head-encoder-cable';
 const plate=texture(1024,380,c=>{
  const e=G.encoder;
  c.fillStyle='#e4dfcc';c.fillRect(0,0,1024,380);c.fillStyle='#233c44';
  c.textBaseline='middle';c.textAlign='left';c.font='bold 31px sans-serif';
  c.fillText('A / B',24,27);
  c.font='25px sans-serif';
  c.fillText(`PITCH ${e.pitchDeg.toFixed(3)}°  •  BRIGHT ${e.brightWidthDeg.toFixed(3)}°  •  UNIFORM SLITS`,24,69);
  c.font='24px monospace';
  c.fillText('CH   SLIT      I0 / I1 [µA]      V(I0)    V/dec',24,110);
  for(const [ch,width,y] of [['A',e.apertureA_Deg,151],['B',e.apertureB_Deg,192]]) {
   const q=e.receivers[ch];
   c.fillText(`${ch}   ${width.toFixed(3)}°   ${q.darkMicroamp.toFixed(3)} / ${q.brightMicroamp.toFixed(3)}    ${q.referenceV.toFixed(3)}    ${q.slopeVPerDecade.toFixed(6)}`,24,y);
  }
  c.font='24px sans-serif';
  
  
  
 });
 box(root,[L.plate.size[0]+4,L.plate.size[1]+4,1],[...L.plate.center.slice(0,2),L.plate.center[2]-.5],m.metal);
 panel(root,L.plate.size,[L.plate.center[0],L.plate.center[1],L.plate.center[2]+.12],plate);

 const clearances={};
 let last='',maxPenetration=0;
 function sync() {
  rotor.rotation.z=-state.angleRad;
  if(springAngle!==state.angleRad) {
   spring.geometry.dispose();spring.geometry=springGeometry(state.angleRad);springAngle=state.angleRad;
  }
  h.spin(frequency,-2*Math.PI*state.winding.frequency);
  h.spin(torque,-2*Math.PI*state.winding.torque);
  h.spin(cursor,-2*Math.PI*state.recorder.cursorSeconds/G.cursor.perTurn);
  lampMat.color.set(state.power?'#50cf91':'#354e38');
  lampMat.emissive.set(state.power?'#155e2c':'#000000');
  holdMat.color.set(state.recorder.held?'#edb65c':'#9b7240');
  sourceMat.color.set(state.sourceMode==='REF'?'#edb65c':'#3c6d75');
  const q=readDisplay(),samples=state.recorder.samples;
  const key=JSON.stringify([q,samples.length,samples.at(-1)?.timeSeconds]);
  if(screen&&key!==last) {
   drawRecorder(screen.canvas.getContext('2d'),q,samples);
   screen.texture.needsUpdate=true;last=key;
  }
  Object.assign(clearances,{
   knob_face_mm:Math.min(frequency.position.z,torque.position.z,cursor.position.z)-3.5-sz,
   button_face_mm:Math.min(button.position.z,hold.position.z,range.position.z)-2-sz,
   source_mount_mm:compact?source.position.z-2-sz:network.center[1]-(source.position.y+2),
   control_lateral_mm:Math.min(...[
    [frequency,20,torque,18],[torque,18,cursor,14],
    [frequency,20,button,9],[torque,18,hold,8],[cursor,14,range,8]
   ].map(([a,ra,b,rb])=>Math.hypot(a.position.x-b.position.x,a.position.y-b.position.y)-ra-rb)),
   disc_guard_radial_mm:5,
   disc_housing_front_mm:G.headHousing.front-G.headHousing.wall/2-th/2,
   disc_housing_back_mm:-G.headHousing.back-G.headHousing.wall/2-th/2,
   pointer_housing_radial_mm:G.headHousing.margin-G.headHousing.wall-9,
   disc_brake_axial_mm:gap-9/2-th/2,
   disc_encoder_axial_mm:(th/2+4.70)-.4/2-th/2,
   detector_gap_mm:(r-5-G.encoder.apertureRadialMM/2)*Math.PI/180*
    (G.encoder.separationDeg/G.encoder.periods-(G.encoder.apertureA_Deg+G.encoder.apertureB_Deg)/2),
   disc_spring_axial_mm:10-1.4-th/2,
   pointer_stop_tangential_mm:(r+1)*(G.stopDeg*Math.PI/180-Math.abs(state.angleRad))
  });
  for(const clearance of Object.values(clearances))maxPenetration=Math.max(maxPenetration,-clearance,0);
 }
 const baseRender=stage.render;let frameSerial=0,presented={step:null,view:null,frameSerial};sync();
 return {...stage,render(view){sync();baseRender(view);presented={step:state.action_index,view:structuredClone(view),frameSerial:++frameSerial};},
 readingPresentation:()=>structuredClone(presented),audit(){return {
  reference_read_access:structuredClone(state.referenceReadAudit??{frames:[]}),
  max_recorded_penetration:maxPenetration,
  clearances_mm:{...clearances},
  scope:'mm; knob/face envelopes, rotor/guard, brake and encoder air gaps, spring/disc, and the angular stop envelope. Intentional fixed mounts, shaft/bearing, terminals and enclosure joints excluded.',
  rotor_radius_mm:r,rotor_thickness_mm:th,encoder_periods:G.encoder.periods,
  adc_quantum_v:G.encoder.adcQuantumV
 };}};
}
