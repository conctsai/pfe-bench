import {createStage,THREE,project,cameraFor} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,NATIVE_PANELS,PUPIL_UI,mechanicalAudit,wrap} from './design-geometry.js';
import {rad,sourceGain} from './design-physics.js';
export {FRONT,monitorView,calibrationView,headView,railView} from './design-geometry.js';

export function makeRotatingRenderer(canvas,s,renderSize,readDisplay) {
 // Keep the shared default for interactive previews; the recorder's
 // [2560,1440] override is passed through unchanged.
 const st=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,panel,texture,register}=st,h=hardware(st);
 const navy=st.mat('#304f61',.55,.38),cream=st.mat('#eee8d6',.05,.68);
 const gold=st.mat('#d4b16b',.65,.3),teal=st.mat('#477e85',.5,.34);
 const glass=st.mat('#9abcca',.1,.15);glass.transparent=true;glass.opacity=.3;glass.depthWrite=false;
 const film=st.mat('#3b5260',.15,.3);film.transparent=true;film.opacity=.65;
 const label=(text,size,pos,color='#243c48',axis='z')=>h.print(root,text,size,pos,color,axis);
 box(root,G.bench,[0,0,-12],m.bench);
 for(let x=-450;x<=450;x+=50)for(let y=-250;y<=250;y+=50)
  cylinder(root,1.6,.12,[x,y,.12],m.ink);
 box(root,G.rail.size,G.rail.center,navy);
 for(const x of [-390,230])for(const y of [61,139])st.bolt(root,[x,y,40.6],3);
 for(const y of [56,144])box(root,[638,3,2],[-80,y,41],m.metal);
 function pedestal(x,width,height=99,depth=36){
  box(root,[width,depth,height],[x,100,40+height/2],m.black);
  box(root,[width+18,70,5],[x,100,42.5],m.black);
  for(const dx of [-1,1])for(const dy of [-1,1])st.bolt(root,[x+dx*(width/2+3),100+dy*27,45.6],2.3);
 }
 pedestal(G.sourceX,38,119,38);
 box(root,[80,62,52],[G.sourceX,100,G.axisZ],navy);
 cylinder(root,11,9,[G.sourceFace-4.5,G.axisY+G.beamU,G.axisZ-G.beamV],m.black,'x');
 const sourceFace=cylinder(root,G.beamRadius,.2,[G.sourceFace+.11,G.axisY+G.beamU,G.axisZ-G.beamV],st.mat('#341d1c'),'x');
 label('635 nm / FILTERED',[67,7],[G.sourceX,68.9,192],'#e4eff1','y');
 const thermistor=cylinder(root,2.2,4,[G.sourceFace-4,85,203],m.black,'x');thermistor.name='Head-thermistor';
 h.cable(root,[[G.sourceFace-2,85,203],[G.sourceFace-2,80,215],[G.sourceX-42,64,215],
  [G.sourceX-42,62,48],[G.sourceX,67,44.5]],m.rubber,.8);
 label('UNKNOWN POLARIZATION',[72,5],[G.sourceX,68.9,178],'#e4eff1','y');

 // Captive direct-drive spindle: rotor and its glass turn inside a fixed bore.
 pedestal(G.retarderX,36,G.axisZ-G.bearingOuter-40,36);
 ring(root,G.bearingBore,G.bearingOuter,2*G.bearingHalfDepth,[G.retarderX,100,G.axisZ],navy,'x');
 ring(root,43,46,.6,[G.retarderX+6.8,100,G.axisZ],m.metal,'x');
 const rotor=new THREE.Group();rotor.name='Q-rotor';rotor.position.set(G.retarderX,100,G.axisZ);root.add(rotor);
 ring(rotor,G.retarderRadius,G.rotorRadius,2*G.rotorHalfDepth,[0,0,0],m.black,'x');
 // Opposed, optically contacted quartz wedges: parallel outer faces and
 // orthogonal crystal axes. The interface geometry gives the certified map.
 const crystalAxes=new THREE.Group();crystalAxes.rotation.x=rad(s.calibration.plateZero);rotor.add(crystalAxes);
 const offset=s.calibration.retardance*G.wavelengthMM/(720*G.quartzDn),slope=G.fieldGradient*G.wavelengthMM/(720*G.quartzDn);
 for(const side of [0,1]){
  const geometry=new THREE.CylinderGeometry(G.retarderRadius,G.retarderRadius,1,96);geometry.rotateZ(Math.PI/2);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const face=p.getX(i)>0,interfaceX=offset+slope*p.getY(i);
   p.setX(i,side?(face?G.crystalThickness/2:interfaceX):(face?interfaceX:-G.crystalThickness/2));
  }
  geometry.computeVertexNormals();const crystal=st.mesh(crystalAxes,geometry,glass);
  crystal.name=side?'Q-wedge-2':'Q-wedge-1';
 }
 const dfilm=st.mat('#718d99',.05,.3);dfilm.transparent=true;
 dfilm.opacity=1-(G.diattenuator.parallel+G.diattenuator.perpendicular)/2;dfilm.depthWrite=false;
 const layer=cylinder(rotor,G.retarderRadius,G.diattenuator.thickness,[G.diattenuator.offsetX,0,0],dfilm,'x');
 layer.name='D-incident-layer';
 const dAxis=new THREE.Group();dAxis.name='D-pass-axis';
 dAxis.rotation.x=rad(s.calibration.plateZero-s.calibration.diattenuator.axisOffset);rotor.add(dAxis);
 const cyan=st.mat('#86cbd0',.3,.5);
 for(const sign of [-1,1])box(dAxis,[.2,3,.9],[6.18,sign*29,0],cyan);
 for(const sign of [-1,1])ring(rotor,G.retarderRadius,G.retarderRadius+.8,.6,[sign*1.05,0,0],m.metal,'x');
 box(rotor,[.2,4,.7],[6.15,31.3,0],cream);
 const fast=new THREE.Group();fast.name='Q-fast-axis';fast.rotation.x=rad(s.calibration.plateZero);rotor.add(fast);
 for(const sign of [-1,1])box(fast,[.2,6,1.5],[6.17,sign*25.7,0],gold);
 // A directed +xi marker is necessary: the phase gradient is not invariant
 // under a 180-degree reversal of this reference axis.
 const arrowGeometry=new THREE.BufferGeometry();
 arrowGeometry.setAttribute('position',new THREE.Float32BufferAttribute([6.29,29.5,0,6.29,26.7,1.9,6.29,26.7,-1.9],3));
 arrowGeometry.computeVertexNormals();st.mesh(fast,arrowGeometry,gold).name='Q-xi-positive';
 const scale=texture(1200,1200,c=>{
  c.clearRect(0,0,1200,1200);c.strokeStyle='#e3eced';c.fillStyle='#e3eced';c.textAlign='center';c.textBaseline='middle';
  for(let d=0;d<360;d++){
   const a=rad(d),r0=d%10===0?485:d%5===0?512:529,r1=563;
   c.lineWidth=d%10===0?3:1.2;c.beginPath();c.moveTo(600+r0*Math.cos(a),600+r0*Math.sin(a));c.lineTo(600+r1*Math.cos(a),600+r1*Math.sin(a));c.stroke();
   if(d%30===0){c.font='35px sans-serif';c.fillText(String(d),600+468*Math.cos(a),600+468*Math.sin(a));}
  }
 });
 const scaleFace=panel(root,[92,92],[G.retarderX+7.18,100,G.axisZ],scale,'x');
 if(scaleFace){scaleFace.material.transparent=true;scaleFace.material.alphaTest=.01;scaleFace.userData.ignoreRay=true;}
 label('Q  /  CAPTIVE ROTOR',[86,7],[G.retarderX,49.8,29],'#e6edf1','y');
 h.cable(root,[[G.retarderX-4,144,182],[-220,170,111],[-210,167,49],[-100,-45,8],[30,-85,16]],m.rubber,1.7);

 // A is keyed and screwed down, not another rotation stage.
 pedestal(G.analyzerX,40,107,38);
 ring(root,G.analyzerRadius,38,16,[G.analyzerX,100,G.axisZ],teal,'x');
 cylinder(root,G.analyzerRadius,1.2,[G.analyzerX,100,G.axisZ],film,'x');
 const axis=new THREE.Group();axis.name='A-keyed-axis';axis.position.set(G.analyzerX+8.2,100,G.axisZ);axis.rotation.x=-rad(s.calibration.analyzerAxis);root.add(axis);
 for(const sign of [-1,1])box(axis,[.2,7,1.2],[0,sign*25,0],gold);
 box(root,[18,12,8],[G.analyzerX,100,226],teal);
 for(const dy of [-27,27])for(const dz of [-27,27])st.bolt(root,[G.analyzerX+8.6,100+dy,G.axisZ+dz],2.1,'x');
 label('A  /  KEYED + BOLTED',[96,7],[G.analyzerX,49.8,29],'#e6edf1','y');

 // 4f unit relay images Q: Q--f--L1--2f--L2--f--CCD.
 // Uniform A lies inside the relay and commutes with scalar paraxial imaging.
 for(const x of [G.lens1X,G.lens2X]){
  pedestal(x,24,120,26);
  ring(root,G.lensRadius,25,8,[x,100,G.axisZ],m.black,'x');
  ring(root,24,26,3,[x-4.5,100,G.axisZ],m.metal,'x');
  cylinder(root,G.lensRadius,2,[x,100,G.axisZ],glass,'x');
 }
 for(const [start,end]of [[G.lens1X+5,G.analyzerX-G.analyzerHalfDepth-1],[G.analyzerX+G.analyzerHalfDepth+1,G.lens2X-5]])
  ring(root,19,23,end-start,[(start+end)/2,100,G.axisZ],m.black,'x');
 label('Q IMAGE / M=-1',[100,7],[G.lens2X,49.8,29],'#e6edf1','y');
 pedestal(185,32,114,36);
 box(root,[50,62,62],[185,100,G.axisZ],navy);
 ring(root,11,16,8,[156,100,G.axisZ],m.black,'x');
 const pupil=texture(G.pixels,G.pixels,()=>{});
 panel(root,[G.sensorWidth,G.sensorWidth],[G.sensorX-.15,100,G.axisZ],pupil,'x');
 label('CCD / LOG 14 bit',[50,7],[185,68.8,192],'#e4eff1','y');
 label('PUPIL CAMERA',[63,6],[185,49.8,29],'#e6edf1','y');
 h.cable(root,[[209,100,168],[251,83,109],[271,0,22],[282,-73,18]],m.rubber,2);

 // Calibration contains optic/detector properties only, never source Stokes.
 box(root,[250,6,142],[-270,-184,76],cream);
 box(root,[260,26,4],[-270,-181,2],m.black);
 const cal=s.calibration,cardPanel=NATIVE_PANELS.calibration,lcdPanel=NATIVE_PANELS.monitor;
 const card=texture(...cardPanel.texture,c=>{
  c.fillStyle='#f2eddc';c.fillRect(0,0,1700,960);c.fillStyle='#253947';
  c.font='600 41px sans-serif';c.fillText('ROTATING RETARDER / FIELD CALIBRATION',54,67);
  c.font='32px monospace';
  const rows=[`Q reference zero ${cal.plateZero.toFixed(2)}°   δ(0) ${cal.retardance.toFixed(2)}°`,
   `Q dδ/dξ +${cal.field.gradient.toFixed(2)}°/mm; ξ along Q reference arrow`, 
   `A fixed β ${cal.analyzerAxis.toFixed(2)}°   ER ${cal.extinction}:1   635 nm`,
   `D before Q: intensity T|| ${cal.diattenuator.parallel.toFixed(3)}  Tperp ${cal.diattenuator.perpendicular.toFixed(3)}`,
   `D axis +${cal.diattenuator.axisOffset.toFixed(2)}° from Q ref; Δphase ${cal.diattenuator.phase.toFixed(2)}°`,
   'Q reference slow phase +δ(ξ); basis (+Y, −Z)',
   `Q → CCD: M ${cal.pupil.magnification}; (u,v)=(+Y,-Z); ${cal.pupil.width.toFixed(3)} mm/${cal.pupil.cells}`,
   `Beam at Q: center u ${cal.beam.u.toFixed(3)}, v ${cal.beam.v.toFixed(3)} mm`,
   `Gaussian beam: w ${cal.beam.waist.toFixed(3)} mm, cutoff ${cal.beam.radius.toFixed(3)} mm`,
   'ξ+ at Q zero points +Y; θ is CW from +X',
   `LOG1P ADC: zero ${cal.detector.bias} DN; scale ${cal.detector.slope} DN`,
   `Eref ${cal.detector.referenceEnergyNJ.toFixed(3)} nJ/cell; well ${cal.detector.wellNJ.toFixed(1)} nJ`,
   `Source d ln(flux)/dTh ${cal.source.coefficient.toFixed(4)} K^-1`,
   `Th: frame-mean head °C; reference ${cal.source.referenceTemperature.toFixed(1)}°C`, 
   'Global shutter 2–40 ms; readout 5 ms',
   'Encoder latch: CLOSE; travel = edge counts',
   'Spindle 2–1800°/s; encoder step 0.01°'];
  rows.forEach((t,j)=>c.fillText(t,54,127+j*44));
 });
 panel(root,cardPanel.size,cardPanel.position,card,'y');
 for(const dx of [-118,118])for(const dz of [-66,66])st.bolt(root,[-270+dx,-187.4,76+dz],1.6,'y');

 // Physical camera controller; no fit / Stokes / automatic scan button.
 box(root,[380,138,148],[175,-142,83],navy);
 box(root,[376,2,144],[175,-211,83],cream);
 for(const x of [3,347])for(const z of [18,148])st.bolt(root,[x,-212.2,z],1.8,'y');
 for(const x of [7,343])for(const y of [-198,-91])cylinder(root,6,9,[x,y,4.5],m.rubber);
 box(root,[352,3,94],[175,-212,106],m.black);
 const screen=texture(...lcdPanel.texture,()=>{});
 panel(root,lcdPanel.size,lcdPanel.position,screen,'y');
 const knobs={};
 for(const [id,x,name,pitch]of [['jog',18,'JOG / HOLD','10° / turn'],['speed',70,'MOTOR RATE','100°/s / turn'],['exposure',122,'EXPOSURE','5 ms / turn']]){
  cylinder(root,3,7,[x,-214.5,28],m.metal,'y');
  const k=st.knob(root,[x,-219,28],8.2,'y');knobs[id]=k;register(id,k,['turn']);
  label(name,[48,6],[x,-212.2,47],undefined,'y');label(pitch,[47,6],[x,-212.2,14],undefined,'y');
 }
 const buttons={};
 for(const [id,x,title]of [['power',183,'LAMP'],['motor',232,'SPINDLE'],['record',281,'ONE FRAME'],['clear',330,'LOG']]){
  const g=new THREE.Group();g.position.set(x,-215,28);root.add(g);
  box(g,[40,6,18],[0,0,0],m.black);register(id,g,['press']);
  buttons[id]=texture(320,128,()=>{});panel(g,[37,15],[0,-3.15,0],buttons[id],'y');
  label(title,[45,6],[x,-212.2,47],undefined,'y');
 }
 let lastFrame=-1;
 function drawPupil(){
  if(!pupil||lastFrame===(s.frame?.id??0))return;
  lastFrame=s.frame?.id??0;
  const c=pupil.canvas.getContext('2d'),image=c.createImageData(G.pixels,G.pixels);
  for(let k=0;k<G.pixels**2;k++){
   // Fixed response, not auto-contrast: a brighter physical frame is brighter.
   const value=Math.round(255*Math.pow((s.frame?.pixels[k]??0)/G.adcMax,1/2.2));
   image.data[4*k]=value;image.data[4*k+1]=value;image.data[4*k+2]=value;image.data[4*k+3]=255;
  }
  c.putImageData(image,0,0);pupil.texture.needsUpdate=true;
 }
 function drawScreen(){
  if(!screen)return;
  const c=screen.canvas.getContext('2d'),r=readDisplay(),f=r.frame;
  c.fillStyle='#13292c';c.fillRect(0,0,2176,544);
  c.textAlign='left';c.textBaseline='alphabetic';c.fillStyle='#d7ecd6';
  c.font='27px sans-serif';c.fillText('PUPIL / TOUCH',27,34);
  const pb=PUPIL_UI.peak;c.fillStyle=s.probe?'#243d40':'#315e46';c.fillRect(pb.x,pb.y,pb.w,pb.h);
  c.strokeStyle='#aec7bb';c.strokeRect(pb.x,pb.y,pb.w,pb.h);c.fillStyle='#e4f1d8';c.font='26px sans-serif';c.fillText('PEAK',pb.x+29,pb.y+30);
  if(pupil){c.imageSmoothingEnabled=false;c.drawImage(pupil.canvas,42,70,412,412);}
  c.strokeStyle='#829e99';c.lineWidth=2;c.strokeRect(41,69,414,414);
  c.font='24px sans-serif';c.fillText('+u →',76,60);c.fillText('+v ↓',461,110);
  c.fillStyle='#d7ecd6';c.font='26px monospace';
  c.fillText(f?`u ${f.u.toFixed(3)}  v ${f.v.toFixed(3)} mm`:'CCD u / v',30,507);
  c.font='22px sans-serif';c.fillText('CCD u:+Y v:−Z · 14 bit DN',30,536);
  c.strokeStyle='#b8d6d6';c.lineWidth=2;c.beginPath();c.moveTo(238,276);c.lineTo(258,276);c.moveTo(248,266);c.lineTo(248,286);c.stroke();
  if(f){
   const px=42+(f.u/G.sensorWidth+.5)*412,py=70+(f.v/G.sensorWidth+.5)*412;
   c.strokeStyle='#ffd178';c.lineWidth=2;c.strokeRect(px-5,py-5,10,10);
  }
  c.font='47px monospace';c.fillStyle=f?.overload?'#ff9570':'#e2f7cf';
  c.fillText(f?`CLOSE θ ${f.endAngle.toFixed(2)}°  ${f.mode} ${f.code} DN`:'WAIT FOR A CCD FRAME',553,57);
  c.fillStyle='#b6d2cf';c.font='32px monospace';
  c.fillText(f?`Th ${f.temperature.toFixed(1)}°C`:'Th —',1540,54);
  c.font='29px monospace';c.fillText(f?`FRAME #${f.id}`:'NO FRAME',1840,54);
  c.font='32px monospace';
  c.fillText(f?`FRAME EXP ${(f.exposure*1000).toFixed(1)} ms   TRAVEL ${f.travel.toFixed(2)}°   ω open/close ${f.rateOpen.toFixed(1)} / ${f.rateClose.toFixed(1)} °/s`:'GLOBAL SHUTTER  /  ENCODER LATCH AT CLOSE',553,103);
  c.font='28px monospace';
  c.fillText(`LIVE ENC ${r.encoder.toFixed(2)}°  ω ${r.omega.toFixed(2)}°/s   SET RATE ${r.speed.toFixed(1)}°/s  EXP ${(r.exposure*1000).toFixed(1)}ms  JOG ${r.jog.toFixed(2)}°`,553,146);
  const x=650,y=202,w=868,ht=235;
  c.strokeStyle='#3b565b';c.lineWidth=2;c.font='23px sans-serif';
  for(let j=0;j<=4;j++){
   const yy=y+ht-j*ht/4;c.beginPath();c.moveTo(x,yy);c.lineTo(x+w,yy);c.stroke();
   c.fillText(String(j*4000),x-70,yy+8);
  }
  for(let j=0;j<=4;j++){
   const xx=x+j*w/4;c.beginPath();c.moveTo(xx,y);c.lineTo(xx,y+ht);c.stroke();c.fillText(String(j*90),xx-15,y+ht+30);
  }
  c.fillText('CELL / DN',553,186);c.fillText('CLOSE θ / 0–360°',914,492);
  const records=[...r.records].sort((a,b)=>a.endAngle-b.endAngle);
  const point=p=>[x+p.endAngle/360*w,y+ht-Math.max(0,Math.min(16000,p.code))/16000*ht];
  c.save();c.beginPath();c.rect(x,y,w,ht);c.clip();c.strokeStyle='#78d6de';c.lineWidth=3;c.beginPath();
  records.forEach((p,j)=>{const [xx,yy]=point(p);j?c.lineTo(xx,yy):c.moveTo(xx,yy);});c.stroke();
  for(const p of records){const [xx,yy]=point(p);c.fillStyle='#80e1e6';c.beginPath();c.arc(xx,yy,5,0,2*Math.PI);c.fill();}
  if(f){const [xx,yy]=point(f);c.strokeStyle='#f4e1a5';c.lineWidth=3;c.beginPath();c.moveTo(xx-9,yy);c.lineTo(xx+9,yy);c.moveTo(xx,yy-9);c.lineTo(xx,yy+9);c.stroke();}
  c.restore();c.fillStyle='#d7ecd6';c.font='28px sans-serif';c.fillText('STORED CLOSE θ / deg    CELL DN',1570,193);
  c.font='33px monospace';
  r.records.slice(-6).forEach((p,j)=>c.fillText(`${p.endAngle.toFixed(2).padStart(7)}   ${String(p.code).padStart(7)}`,1590,245+j*43));
  c.font='27px sans-serif';c.fillStyle=f?.overload?'#ff9570':'#b6d2cf';
  c.fillText(f?.overload?`WELL SATURATION · ${f.saturated} pixels clipped`:`LOG ${r.records.length} · ${r.running?'RUN':'HOLD'} · LAMP ${r.power?'ON':'OFF'} · LOGARITHMIC RAW DN`,553,530);
  screen.texture.needsUpdate=true;
 }
 function buttonText(t,value,on){
  if(!t)return;const c=t.canvas.getContext('2d');
  c.fillStyle=on?'#315e46':'#183334';c.fillRect(0,0,320,128);
  c.fillStyle='#e0eccd';c.font='54px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(value,160,66,309);t.texture.needsUpdate=true;
 }
 function update(){
  rotor.rotation.x=-rad(s.angle);
  h.spin(knobs.jog,-s.winding.jog*2*Math.PI);
  h.spin(knobs.speed,-s.winding.speed*2*Math.PI);
  h.spin(knobs.exposure,-s.winding.exposure*2*Math.PI);
  sourceFace.material.color.set(s.power?'#d94a35':'#341d1c');
  if(s.power)sourceFace.material.color.multiplyScalar(sourceGain(s.temperature));
  buttonText(buttons.power,s.power?'ON':'OFF',s.power);
  buttonText(buttons.motor,s.running?'RUN':'HOLD',s.running);
  buttonText(buttons.record,'STORE',false);buttonText(buttons.clear,'CLEAR',false);
  drawPupil();drawScreen();
 }
 let currentView=null;
 function uiWorld(x,y){
  return [lcdPanel.position[0]+(x/2176-.5)*lcdPanel.size[0],lcdPanel.position[1],lcdPanel.position[2]+(.5-y/544)*lcdPanel.size[1]];
 }
 function hit(x,y,action=null){
  const raw=st.hit(x,y);
  if(raw&&currentView&&cameraFor(currentView).position.y<lcdPanel.position[1]&&Math.abs(raw.point[1]-lcdPanel.position[1])<.4){
   const u=((raw.point[0]-lcdPanel.position[0])/lcdPanel.size[0]+.5)*2176;
   const v=(.5-(raw.point[2]-lcdPanel.position[2])/lcdPanel.size[1])*544,p=PUPIL_UI,b=p.peak;
   let id=null;
   if(u>=b.x&&u<b.x+b.w&&v>=b.y&&v<b.y+b.h)id='peak';
   else if(u>=p.x&&u<p.x+p.size&&v>=p.y&&v<p.y+p.size)
    id=`probe:${Math.floor((u-p.x)/p.size*G.pixels)}:${Math.floor((v-p.y)/p.size*G.pixels)}`;
   if(id&&(!action||action==='press'))return {id,point:raw.point};
  }
  return st.hit(x,y,action);
 }
 function controlPoint(id,view){
  const match=/^probe:(\d+):(\d+)$/.exec(id),p=PUPIL_UI;
  let point=null;
  if(id==='peak')point=uiWorld(p.peak.x+p.peak.w/2,p.peak.y+p.peak.h/2);
  else if(match){const i=Number(match[1]),j=Number(match[2]);if(i>=G.pixels||j>=G.pixels)return null;
   point=uiWorld(p.x+(i+.5)/G.pixels*p.size,p.y+(j+.5)/G.pixels*p.size);}
  if(point){const a=project(view,point);return a.x>=0&&a.x<=1&&a.y>=0&&a.y<=1&&hit(a.x,a.y)?.id===id?a:null;}
  return st.controlPoint(id,view);
 }
 return {...st,hit,controlPoint,audit:()=>mechanicalAudit(s),render(view){currentView=view;update();st.render(view);}};
}
