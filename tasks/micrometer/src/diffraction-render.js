import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,mechanicalAudit} from './diffraction-geometry.js';
export {FRONT,detectorView,controlsView,specimenView,opticsView} from './diffraction-geometry.js';
const signed=(x,n=4)=>(x<0?'−':'+')+Math.abs(x).toFixed(n);

export function makeDiffractionRenderer(canvas,s,renderSize,read){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,panel,texture,register}=stage;
 const navy=stage.mat('#244559',.5,.4),cream=stage.mat('#e5e4d7',.04,.75);
 const cyan=stage.mat('#358f9d',.35,.4),amber=stage.mat('#be8e38',.35,.4);
 const glass=stage.mat('#8ebccc',.12,.18);glass.transparent=true;glass.opacity=.22;glass.depthWrite=false;
 const displays=[],knobs={};
 const print=(text,size,pos,color='#243943',axis='z',parent=root)=>h.print(parent,text,size,pos,color,axis);
 box(root,[1120,750,28],[510,-48,-14],m.bench);
 box(root,[1100,14,28],[510,320,-6],m.black);
 for(let x=40;x<=1030;x+=50)for(const y of [210,260])stage.bolt(root,[x,y,.6],1.9);
 box(root,[740,44,18],[620,G.axisY,22],navy).name='longitudinal-rail';
 for(const x of [560,790,975])box(root,[62,90,13],[x,G.axisY,6.5],m.black);
 for(const y of [G.axisY-17,G.axisY+17])box(root,[734,3,3],[620,y,32],m.steel);
 print('OPTICAL AXIS  →',[172,10],[701,140,1]);
 function base(x,w=64,d=92){box(root,[w,d,12],[x,G.axisY,6],m.black);for(const dx of [-w/2+9,w/2-9])for(const dy of [-d/2+9,d/2-9])stage.bolt(root,[x+dx,G.axisY+dy,12.8],2.2);}
 function screen(parent,size,pos,w,hgt,draw,axis='z'){
  const tex=texture(w,hgt,()=>{});const face=panel(parent,size,pos,tex,axis);
  if(face){face.castShadow=false;face.userData.ignoreRay=true;displays.push({tex,draw});}
 }
 function enclosure(x,y,w,d,top=40){
  h.housing(root,[w,d,top-8],[x,y,(top+8)/2],navy,6);
  box(root,[w-4,d-4,1],[x,y,top+.5],cream);
 }
 // Expanded, collimated He-Ne source; elliptical Gaussian cross section.
 base(130,210,116);
 cylinder(root,8,124,[70,G.axisY,74],m.metal);
 cylinder(root,8,85,[207.5,G.axisY,54.5],m.metal);
 cylinder(root,19,136,[101,G.axisY,G.axisZ],navy,'x');
 // The expanded beam needs a genuine wide clear port. A small decorative
// aperture would clip the Gaussian and contradict the propagated field.
 const adapter=new THREE.CylinderGeometry(G.sourceClearRadiusMm+4,19,16,96);
 adapter.rotateZ(-Math.PI/2);stage.mesh(root,adapter,navy,[177,G.axisY,G.axisZ]);
 ring(root,G.sourceClearRadiusMm,G.sourceClearRadiusMm+4,45,[207.5,G.axisY,G.axisZ],m.black,'x');
 ring(root,G.sourceClearRadiusMm,G.sourceClearRadiusMm+4,2,[G.sourceExitX,G.axisY,G.axisZ],m.metal,'x');
 cylinder(root,G.sourceClearRadiusMm,.6,[G.sourceExitX-.7,G.axisY,G.axisZ],glass,'x').name='source-window';
 print('He–Ne  /  ANAMORPHIC EXPANDER',[181,10],[135,29,15]);
 enclosure(130,-151,164,174);
 screen(root,[151,63],[130,-105,41.15],768,320,c=>{
  c.fillStyle='#e5e4d7';c.fillRect(0,0,768,320);c.fillStyle='#213c48';c.textAlign='center';
  c.font='bold 42px sans-serif';c.fillText('He–Ne  •  CLASS 2',384,51);
  c.font='bold 48px monospace';c.fillText('λ 632.8 nm',384,117);
  c.font='30px sans-serif';c.fillText('1.00 mW   •   collimated',384,169);
  c.fillText('1/e² radii: 16 × 3 mm',384,220);c.fillText('wavefront |R| > 50 km',384,272);
 });
 const laserButton=cylinder(root,12,5,G.controls.laser,cyan);register('laser',laserButton,['press']);
 print('LASER ON / OFF',[120,10],[130,-179,41.2]);
 print('AVOID DIRECT EYE EXPOSURE',[147,8],[130,-214,41.2],'#8c3e2c');
 const lamp=cylinder(root,4,1,[180,-152,42],m.rubber);
 // Clamped wire on a transverse servo slide. No automatic centring action.
 base(G.wireX,64,192);
 for(const y of [-78,78])box(root,[48,18,22],[G.wireX,G.axisY+y,23],m.black);
 box(root,[48,190,8],[G.wireX,G.axisY,38],m.steel);
 const wireMount=new THREE.Group();wireMount.name='wire-carriage';root.add(wireMount);
 box(wireMount,[46,154,10],[G.wireX,G.axisY,47],navy);
 for(const y of [-62,62]){
  cylinder(wireMount,5,64,[G.wireX,G.axisY+y,84],m.metal);
  box(wireMount,[10,7,2*G.wireFrameHalfHeight],[G.wireX,G.axisY+y,G.axisZ],m.black);
 }
 for(const z of [-1,1])box(wireMount,[10,144,7],[G.wireX,G.axisY,G.axisZ+z*G.wireFrameHalfHeight],m.black);
 const wireMat=stage.mat(s.instrument.material==='copper'?'#b87b4e':'#d4dce0',.85,.3);
 cylinder(wireMount,s.specimenMesh.radius,s.specimenMesh.length,[G.wireX,G.axisY,G.axisZ],wireMat,'z');
 for(const sign of [-1,1]){
  const end=s.specimenMesh.length/2;
  ring(wireMount,s.specimenMesh.radius+.06,5,5,[G.wireX,G.axisY,G.axisZ+sign*(end-1)],m.metal,'z');
  box(wireMount,[10,10,G.wireFrameHalfHeight-end-1],[G.wireX,G.axisY,G.axisZ+sign*(end+(G.wireFrameHalfHeight-end+1)/2)],m.metal);
 }
 print('WIRE  /  CLAMPED',[109,9],[321,-26,13]);
 // Thin Fourier lens: principal plane is the engraved X=400 mm datum.
 base(G.lensX,62,154);cylinder(root,9,58,[G.lensX,G.axisY,61],m.metal);
 ring(root,G.lensRadiusMm,G.lensRadiusMm+6,G.lensThicknessMm,[G.lensX,G.axisY,G.axisZ],navy,'x');
 cylinder(root,G.lensRadiusMm,2,[G.lensX,G.axisY,G.axisZ],glass,'x').name='fourier-lens';
 for(const y of [-1,1])stage.bolt(root,[G.lensX-5,G.axisY+y*63,G.axisZ],2.3,'x');
 print('FOURIER LENS',[113,9],[419,189,1]);
 print('f = 500.00 ± 0.10 mm  @ 632.8 nm',[219,10],[527,209,1]);
 // Detector carriage, optical surface precisely X = lensX + measured L.
 const detector=new THREE.Group();detector.name='detector-carriage';root.add(detector);
 box(detector,[48,94,12],[0,G.axisY,38],navy);
 cylinder(detector,8,86,[0,G.axisY,87],m.metal);
 for(const z of [-21,21])box(detector,[14,66,18],[7,G.axisY,G.axisZ+z],m.black);
 for(const y of [-25,25])box(detector,[14,16,24],[7,G.axisY+y,G.axisZ],m.black);
 box(detector,[1,34,24],[13.5,G.axisY,G.axisZ],m.rubber);
 box(detector,[.02,G.pixels*G.pixelMm,G.pixelHeightMm],[.01,G.axisY,G.axisZ],m.ink).name='photosurface';
 print('CMOS + ND4',[51,7],[0,G.axisY,G.axisZ+21],'#d0e3e8','x',detector);
 print('2.50 µm / pixel',[52,6],[0,G.axisY,G.axisZ-21],'#d0e3e8','x',detector);
 box(root,[40,64,22],[1010,G.axisY,11],m.black);
 box(root,[22,64,22],[1010,G.axisY,33],navy);
 const drive=cylinder(root,3,140,[940,G.axisY-29,33],m.steel,'x');
 for(let x=877;x<=1002;x+=5)ring(root,3,3.5,.8,[x,G.axisY-29,33],m.black,'x');
 print('MOTORISED FOCAL-PLANE RAIL',[252,10],[865,170,1]);
 for(let L=470;L<=530;L+=2){
  box(root,[.3,L%10?4:8,.12],[G.lensX+L,G.axisY+28,33],m.ink);
  if(L%10===0)print(String(L),[17,5],[G.lensX+L,G.axisY+36,33]);
 }
 // Remote position controls, labelled with travel and screw/encoder pitch.
 enclosure(290,-151,142,174);enclosure(405,-151,86,174);
 for(const [id,x,w,title,pitch] of [['focus',290,128,'LENS → SENSOR',G.focusPitch],['wire',405,76,'WIRE y',G.wirePitch]]){
  screen(root,[w,55],[x,-106,41.15],768,330,c=>{
   c.fillStyle='#d4e4d1';c.fillRect(0,0,768,330);c.fillStyle='#213c32';c.textAlign='center';
   c.font='bold 42px sans-serif';c.fillText(title,384,55);
   c.font='bold 65px monospace';c.fillText((id==='focus'?s.focus.toFixed(3):signed(s.wireOffset,3))+' mm',384,147);
   c.font='35px monospace';c.fillText('SET '+(id==='focus'?s.focusTarget.toFixed(3):signed(s.wireTarget,3)),384,215);
   c.font='32px sans-serif';c.fillText(pitch.toFixed(2)+' mm / rev',384,288);
  });
  knobs[id]=h.dialKnob(root,G.controls[id],14);register(id,knobs[id],['turn']);
  print(id==='focus'?'FOCUS':'TRANSVERSE',[w-5,10],[x,-181,41.2]);
  print(id==='focus'?'470 – 530 mm':'−8 … +8 mm',[w-5,8],[x,-213,41.2]);
 }
 // Live calibrated camera monitor. The plot and cursor DROs use read(), exactly
// the same sampled detector signal available to the reference operator.
 h.housing(root,[398,244,74],[G.monitor[0],G.monitor[1],52],navy,8);
 box(root,[392,238,2],[G.monitor[0],G.monitor[1],90],m.black);
 screen(root,G.monitorSize,[G.monitor[0],G.monitor[1],91.1],2048,1240,c=>drawMonitor(c,read()));
 enclosure(741,-356,448,72);
 for(const [id,color] of [['cursorA',cyan],['cursorB',amber]]){
  const p=G.controls[id];knobs[id]=h.dialKnob(root,p,13);
  cylinder(knobs[id],9,.4,[0,0,4.9],color);
  box(knobs[id],[7,.8,.18],[3.5,0,5.2],m.ink);register(id,knobs[id],['turn']);
  print(id==='cursorA'?'CURSOR A':'CURSOR B',[104,9],[p[0],-380,41.2]);
  print('0.050 mm / rev',[112,8],[p[0],-331,41.2]);
 }
 for(const [id,label] of [['span','SPAN'],['gain','GAIN']]){
  const p=G.controls[id],button=cylinder(root,9,5,p,id==='span'?cyan:amber);register(id,button,['press']);
  print(label,[63,9],[p[0],-380,41.2]);
 }
 // Signal cable follows the *actual* carriage, not its commanded position.
 let signalCable=null,lastCableX=null;
 h.cable(root,[[212,-188,25],[240,-260,14],[445,-282,12],[456,-230,58]],m.rubber,2);
 h.cable(root,[[130,-64,25],[83,-34,40],[32,28,113],[34,G.axisY,G.axisZ]],m.rubber,1.6);
 const rayMaterial=new THREE.LineBasicMaterial({color:'#ff3b24',transparent:true,opacity:0});
 const rays=new THREE.LineSegments(new THREE.BufferGeometry(),rayMaterial);rays.userData.ignoreRay=true;root.add(rays);
 function update(){
  wireMount.position.y=s.wireOffset;detector.position.x=G.lensX+s.focus;
  drive.rotation.x=(s.focus-G.focusMin)/G.focusPitch*2*Math.PI;
  for(const [id,k] of Object.entries(knobs))h.spin(k,-2*Math.PI*s.winding[id]);
  lamp.material=s.flux>.1?cyan:m.rubber;
  if(lastCableX!==detector.position.x){
   if(signalCable){root.remove(signalCable);signalCable.geometry.dispose();}
   const x=detector.position.x;
   signalCable=h.cable(root,[[x+15,G.axisY,145],[x+40,40,84],[x+24,-25,26],[865,-58,16],[852,-159,65]],m.rubber,1.6);
   lastCableX=x;
  }
  const positions=[];
  for(const y of [-24,-12,12,24]){
   positions.push(G.sourceExitX,G.axisY+y,G.axisZ,G.lensX,G.axisY+y,G.axisZ);
   positions.push(G.lensX,G.axisY+y,G.axisZ,G.lensX+s.focus,G.axisY+y*(1-s.focus/G.focalMm),G.axisZ);
  }
  rays.geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));rayMaterial.opacity=.24*s.flux;
  for(const {tex,draw} of displays){draw(tex.canvas.getContext('2d'));tex.texture.needsUpdate=true;}
 }
 return {...stage,render(view){update();stage.render(view);},audit:()=>mechanicalAudit(s)};
}

export function drawMonitor(c,r){
 const w=2048,h=1240,px=146,pw=1838,stripY=233,stripH=132,gy=442,gh=427;
 c.fillStyle='#0c1a28';c.fillRect(0,0,w,h);c.textAlign='left';c.textBaseline='alphabetic';
 c.fillStyle='#e0edf4';c.font='bold 43px sans-serif';c.fillText('FOCAL-PLANE CAMERA',40,59);
 c.font='28px monospace';c.textAlign='right';c.fillText('LIVE  t = '+r.frameTime.toFixed(3)+' s',2006,55);
 c.textAlign='left';c.fillStyle='#acc5d6';c.font='31px sans-serif';
 c.fillText('λ 632.8 nm     f 500.00 mm     CMOS: 2.50 µm / pixel     ND4     1.00 ms',40,119);
 c.fillStyle='#d9e7db';c.font='34px monospace';
 c.fillText('L '+r.focusMm.toFixed(3)+' mm    WIRE y '+signed(r.wireMm,3)+' mm    GAIN ×'+r.gain,40,184);
 const toX=x=>px+pw*(x+r.spanMm)/(2*r.spanMm);
 const level=v=>Math.max(0,Math.min(1,Math.log(Math.max(16,v)/16)/Math.log(65535/16)));
 const toY=v=>gy+gh*(1-level(v));
 c.fillStyle='#02070b';c.fillRect(px,stripY,pw,stripH);c.fillRect(px,gy,pw,gh);
 for(let i=0;i<r.profile.length;i++){
  const p=r.profile[i],b=level(p.adu),x=toX(p.x),next=toX(p.x+r.plotStepMm);
  c.fillStyle=`rgb(${Math.round(255*b)},${Math.round(145*b*b*b)},${Math.round(94*b*b*b)})`;
  c.fillRect(x,stripY,Math.max(1,next-x+.3),stripH);
 }
 c.fillStyle='#aac3d4';c.font='25px sans-serif';c.fillText('LINE IMAGE  ·  logarithmic brightness',px,216);
 c.fillText('RAW ADU  ·  log axis  ·  dark 16  ·  16-bit saturation 65535',px,418);
 c.lineWidth=1.4;c.font='24px monospace';
 for(const v of [16,64,256,1024,4096,16384,65535]){
  const y=toY(v);c.strokeStyle='#293f51';c.beginPath();c.moveTo(px,y);c.lineTo(px+pw,y);c.stroke();
  c.fillStyle='#a5becf';c.textAlign='right';c.fillText(String(v),px-14,y+8);
 }
 for(let k=0;k<=8;k++){
  const x=-r.spanMm+k*r.spanMm/4,u=toX(x);
  c.strokeStyle='#293f51';c.beginPath();c.moveTo(u,gy);c.lineTo(u,gy+gh+13);c.stroke();
  c.fillStyle='#d2e0e9';c.textAlign='center';c.font='27px monospace';c.fillText(signed(x,3),u,gy+gh+47);
 }
 c.strokeStyle='#f17f63';c.lineWidth=2.3;c.beginPath();
 r.profile.forEach((p,i)=>{if(i===0)c.moveTo(toX(p.x),toY(p.adu));else c.lineTo(toX(p.x),toY(p.adu));});c.stroke();
 for(const [id,color] of [['A','#64e2ef'],['B','#ffcd69']]){
  const x=toX(r[id].x);if(x<px||x>px+pw)continue;
  c.strokeStyle=color;c.lineWidth=2.5;c.beginPath();c.moveTo(x,stripY-6);c.lineTo(x,gy+gh);c.stroke();
  c.fillStyle=color;c.textAlign='center';c.font='bold 32px sans-serif';c.fillText(id,x,stripY+36);
 }
 c.fillStyle='#b9d0de';c.textAlign='center';c.font='28px sans-serif';
 c.fillText('DETECTOR y / mm      plot step '+(r.plotStepMm*1000).toFixed(2)+' µm',1080,965);
 for(const [id,x,color] of [['A',43,'#64e2ef'],['B',1065,'#ffcd69']]){
  c.fillStyle=color;c.textAlign='left';c.font='bold 44px monospace';c.fillText(id+' '+signed(r[id].x)+' mm',x,1047);
  c.font='34px monospace';c.fillText(r[id].adu+' ADU'+(Math.abs(r[id].x)>r.spanMm?'   OUTSIDE VIEW':''),x+55,1104);
 }
 c.textAlign='left';c.fillStyle='#dce6ed';c.font='32px monospace';c.fillText('B−A '+signed(r.B.x-r.A.x)+' mm',42,1190);
 c.textAlign='right';c.font='29px sans-serif';c.fillStyle=r.power?'#dcb883':'#9dafbd';
 c.fillText(r.power?'CENTRE MAY SATURATE  •  electronic cursors':'LASER OFF  •  camera dark level',2008,1190);
}
