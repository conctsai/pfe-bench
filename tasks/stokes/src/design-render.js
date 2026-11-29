import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,mechanicalAudit,wrap} from './design-geometry.js';
import {rad} from './design-physics.js';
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
 cylinder(root,11,9,[G.sourceFace-4.5,100,G.axisZ],m.black,'x');
 const sourceFace=cylinder(root,G.beamRadius,.2,[G.sourceFace+.11,100,G.axisZ],st.mat('#341d1c'),'x');
 label('635 nm  /  COLLIMATED',[67,7],[G.sourceX,68.9,192],'#e4eff1','y');
 label('UNKNOWN POLARIZATION',[72,5],[G.sourceX,68.9,178],'#e4eff1','y');

 // Captive direct-drive spindle: rotor and its glass turn inside a fixed bore.
 pedestal(G.retarderX,36,G.axisZ-G.bearingOuter-40,36);
 ring(root,G.bearingBore,G.bearingOuter,2*G.bearingHalfDepth,[G.retarderX,100,G.axisZ],navy,'x');
 ring(root,43,46,.6,[G.retarderX+6.8,100,G.axisZ],m.metal,'x');
 const rotor=new THREE.Group();rotor.name='Q-rotor';rotor.position.set(G.retarderX,100,G.axisZ);root.add(rotor);
 ring(rotor,G.retarderRadius,G.rotorRadius,2*G.rotorHalfDepth,[0,0,0],m.black,'x');
 cylinder(rotor,G.retarderRadius,1.4,[0,0,0],glass,'x');
 for(const sign of [-1,1])ring(rotor,G.retarderRadius,G.retarderRadius+.8,.6,[sign*1.05,0,0],m.metal,'x');
 box(rotor,[.2,4,.7],[6.15,31.3,0],cream);
 const fast=new THREE.Group();fast.name='Q-fast-axis';fast.rotation.x=rad(s.calibration.plateZero);rotor.add(fast);
 for(const sign of [-1,1])box(fast,[.2,6,1.5],[6.17,sign*25.7,0],gold);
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

 // 4f, unit-magnification pupil relay: A--f--L1--2f--L2--f--CCD.
 for(const x of [G.lens1X,G.lens2X]){
  pedestal(x,24,120,26);
  ring(root,G.lensRadius,25,8,[x,100,G.axisZ],m.black,'x');
  ring(root,24,26,3,[x-4.5,100,G.axisZ],m.metal,'x');
  cylinder(root,G.lensRadius,2,[x,100,G.axisZ],glass,'x');
 }
 ring(root,19,23,110,[40,100,G.axisZ],m.black,'x');
 label('1:1 PUPIL RELAY',[110,7],[40,49.8,29],'#e6edf1','y');
 pedestal(185,32,114,36);
 box(root,[50,62,62],[185,100,G.axisZ],navy);
 ring(root,11,16,8,[156,100,G.axisZ],m.black,'x');
 const pupil=texture(G.pixels,G.pixels,()=>{});
 panel(root,[G.sensorWidth,G.sensorWidth],[G.sensorX-.15,100,G.axisZ],pupil,'x');
 label('CCD  /  14 bit',[50,7],[185,68.8,192],'#e4eff1','y');
 label('PUPIL CAMERA',[63,6],[185,49.8,29],'#e6edf1','y');
 h.cable(root,[[209,100,168],[251,83,109],[271,0,22],[282,-73,18]],m.rubber,2);

 // Calibration contains optic/detector properties only, never source Stokes.
 box(root,[250,6,106],[-270,-184,57],cream);
 box(root,[260,26,4],[-270,-181,2],m.black);
 const cal=s.calibration;
 const card=texture(1500,612,c=>{
  c.fillStyle='#f2eddc';c.fillRect(0,0,1500,612);c.fillStyle='#253947';
  c.font='600 43px sans-serif';c.fillText('ROTATING QWP / CALIBRATION',54,67);
  c.font='39px monospace';
  const rows=[`Q zero ${cal.plateZero.toFixed(2)}°    δ ${cal.retardance.toFixed(2)}°`,
   `A fixed β ${cal.analyzerAxis.toFixed(2)}°   ER ${cal.extinction}:1`,
   'Slow eigenaxis phase: +δ     635 nm',
   'CCD: 14 bit; 4.0e7 ADU/mJ; bias 32',
   'θ: CW from +X; zero = Q fast // +Y',
   'Basis (+Y, −Z);  s3 = 2 Im(E0* E1)/S0'];
  rows.forEach((t,j)=>c.fillText(t,54,154+j*77));
 });
 panel(root,[248,104],G.certificate,card,'y');
 for(const dx of [-116,116])for(const dz of [-45,45])st.bolt(root,[-270+dx,-187.4,57+dz],1.6,'y');

 // Physical camera controller; no fit / Stokes / automatic scan button.
 box(root,[380,138,148],[175,-142,83],navy);
 box(root,[376,2,144],[175,-211,83],cream);
 for(const x of [3,347])for(const z of [18,148])st.bolt(root,[x,-212.2,z],1.8,'y');
 for(const x of [7,343])for(const y of [-198,-91])cylinder(root,6,9,[x,y,4.5],m.rubber);
 box(root,[352,3,94],[175,-212,106],m.black);
 const screen=texture(2176,544,()=>{});
 panel(root,[344,86],[175,-213.7,106],screen,'y');
 const knobs={};
 for(const [id,x,name,pitch]of [['jog',18,'JOG / HOLD','10° / turn'],['speed',70,'MOTOR RATE','2°/s / turn'],['exposure',122,'EXPOSURE','5 ms / turn']]){
  cylinder(root,3,7,[x,-214.5,28],m.metal,'y');
  const k=st.knob(root,[x,-219,28],8.2,'y');knobs[id]=k;register(id,k,['turn']);
  label(name,[47,4.5],[x,-212.2,47],undefined,'y');label(pitch,[46,3.4],[x,-212.2,12],undefined,'y');
 }
 const buttons={};
 for(const [id,x,title]of [['power',183,'LAMP'],['motor',232,'SPINDLE'],['record',281,'ONE FRAME'],['clear',330,'LOG']]){
  const g=new THREE.Group();g.position.set(x,-215,28);root.add(g);
  box(g,[40,6,18],[0,0,0],m.black);register(id,g,['press']);
  buttons[id]=texture(320,128,()=>{});panel(g,[37,15],[0,-3.15,0],buttons[id],'y');
  label(title,[45,4.5],[x,-212.2,47],undefined,'y');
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
  c.font='27px sans-serif';c.fillText('PUPIL CCD  ·  14 BIT  ·  635 nm',27,34);
  if(pupil){c.imageSmoothingEnabled=false;c.drawImage(pupil.canvas,42,70,412,412);}
  c.strokeStyle='#829e99';c.lineWidth=2;c.strokeRect(41,69,414,414);
  c.font='24px sans-serif';c.fillText('+Y →',355,60);c.fillText('−Z ↓',461,110);
  c.fillText('FIXED SCALE   0 — 16383 ADU',30,521);
  c.font='47px monospace';
  c.fillStyle=f?.overload?'#ff9570':'#e2f7cf';
  c.fillText(f?`θ̄ ${f.angle.toFixed(2)}°    Σ ${f.power.toFixed(4)} mW`:'WAIT FOR A CCD FRAME',553,58);
  c.fillStyle='#b6d2cf';c.font='25px monospace';
  c.fillText(`ENC ${r.encoder.toFixed(2)}°  ω ${r.omega.toFixed(2)}°/s  RATE ${r.speed.toFixed(1)}  JOG ${r.jog.toFixed(2)}°  EXP ${(r.exposure*1000).toFixed(1)}ms  Δθ ${f?f.smear.toFixed(3):'—'}°`,553,105);
  const x=614,y=155,w=929,ht=286;
  c.strokeStyle='#3b565b';c.lineWidth=2;c.font='23px sans-serif';
  for(let j=0;j<=4;j++){
   const yy=y+ht-j*ht/4;c.beginPath();c.moveTo(x,yy);c.lineTo(x+w,yy);c.stroke();
   c.fillText(String(j),x-32,yy+8);
  }
  for(let j=0;j<=4;j++){
   const xx=x+j*w/4;c.beginPath();c.moveTo(xx,y);c.lineTo(xx,y+ht);c.stroke();c.fillText(String(j*45),xx-15,y+ht+30);
  }
  c.fillText('Σ / mW',553,140);c.fillText('OBSERVED θ mod 180°',914,492);
  const records=[...r.records].sort((a,b)=>(a.angle%180)-(b.angle%180));
  const point=p=>[x+(p.angle%180)/180*w,y+ht-Math.max(0,Math.min(4,p.power))/4*ht];
  c.save();c.beginPath();c.rect(x,y,w,ht);c.clip();
  c.strokeStyle='#78d6de';c.lineWidth=3;c.beginPath();
  records.forEach((p,j)=>{const [xx,yy]=point(p);j?c.lineTo(xx,yy):c.moveTo(xx,yy);});c.stroke();
  for(const p of records){const [xx,yy]=point(p);c.fillStyle='#80e1e6';c.beginPath();c.arc(xx,yy,5,0,2*Math.PI);c.fill();}
  if(f){const [xx,yy]=point(f);c.strokeStyle='#f4e1a5';c.lineWidth=3;c.beginPath();c.moveTo(xx-9,yy);c.lineTo(xx+9,yy);c.moveTo(xx,yy-9);c.lineTo(xx,yy+9);c.stroke();}
  c.restore();
  c.fillStyle='#d7ecd6';c.font='28px sans-serif';c.fillText('STORED  θ̄ / deg     Σ / mW',1610,153);
  c.font='31px monospace';
  r.records.slice(-6).forEach((p,j)=>c.fillText(`${p.angle.toFixed(2).padStart(7)}   ${p.power.toFixed(4).padStart(7)}`,1626,211+j*48));
  c.font='27px sans-serif';c.fillStyle=f?.overload?'#ff9570':'#b6d2cf';
  c.fillText(f?.overload?`ADC SATURATION  ·  ${f.saturated} pixels clipped`:`LOG ${r.records.length}  ·  ${r.running?'RUN':'HOLD'}  ·  LAMP ${r.power?'ON':'OFF'}  ·  Σ RAW / mW  ·  bias corrected`,553,530);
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
  buttonText(buttons.power,s.power?'ON':'OFF',s.power);
  buttonText(buttons.motor,s.running?'RUN':'HOLD',s.running);
  buttonText(buttons.record,'STORE',false);buttonText(buttons.clear,'CLEAR',false);
  drawPupil();drawScreen();
 }
 return {...st,audit:()=>mechanicalAudit(s),render(view){update();st.render(view);}};
}
