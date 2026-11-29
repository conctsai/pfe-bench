import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor} from './geometry.js';

const pose=(target,zoom,vertical=72,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export function tachView(state) {const p=layoutFor(state.variant).tach;return pose([p.center[0],p.center[1]+8,p.top+6],4.1,78);}
export function timerView(state) {const p=layoutFor(state.variant).timer;return pose([p.center[0],p.center[1]+5,p.top+6],3.9,78);}
export function rotorView(state) {const p=layoutFor(state.variant).pivot;return pose([p[0],p[1],p[2]-24],3.2,26,65);}
export function forceView(state) {const p=layoutFor(state.variant).pivot;return pose([p[0]+55,p[1],p[2]],3.3,65,15);}
export function gateView(state) {const p=layoutFor(state.variant).pivot;return pose([p[0]+60,p[1],p[2]-132],7.2,38,38);}
export function leverView(state) {
 const p=layoutFor(state.variant).pivot,a=state.motion.yawRad,b=state.motion.tiltRad;
 const x=90*Math.cos(b)+2*Math.sin(b),z=90*Math.sin(b)-2*Math.cos(b);
 return pose([p[0]+x*Math.cos(a)+20*Math.sin(a),p[1]+x*Math.sin(a)-20*Math.cos(a),p[2]+z],6.4,78,a*180/Math.PI);
}

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel,mesh}=stage;
 const h=hardware(stage),l=layoutFor(state.variant),mod=state.variant==='module';
 const body=stage.mat(l.bodyColor,.45,.42),cream=stage.mat('#eee9d9',.05,.63);
 const brass=stage.mat(l.rotorColor,.75,.27),red=stage.mat('#b73432',.35,.38);
 const cyan=stage.mat('#23699b',.45,.32),amber=stage.mat('#cf8b27',.35,.36);
 const green=stage.mat('#3a9472',.15,.43);
 const displays=[],knobs={},buttons={};
 const label=(text,size,pos,color='#263d47',parent=root)=>h.print(parent,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1040,12,24],[575,329,-1],m.black);
 function enclosure(p,title) {
  h.housing(root,p.size,p.center,body,9);
  box(root,[p.size[0]-5,p.size[1]-5,1],[p.center[0],p.center[1],p.top-.5],cream);
  if(title) void 0;
 }
 if(mod) {
  enclosure({...l.base,top:101},'GP-M   /   INTEGRATED GYROSCOPE');
  for(const x of [310,890]) box(root,[8,160,13],[x,-15,104],body);
  void 0;
  void 0;
 } else {
  enclosure({...l.base,top:l.base.center[2]+l.base.size[2]/2+1},'GP-1   /   OPEN GIMBAL');
  enclosure(l.tach,'SPIN DRIVE / TACHOMETER');
  enclosure(l.timer,'OPTICAL PRECESSION TIMER');
 }
 function control(id,pos,kind,text,color) {
  cylinder(root,kind==='knob'?22:14,3,[pos[0],pos[1],pos[2]+3.5],m.metal);
  if(kind==='knob') {
   const k=h.dialKnob(root,[pos[0],pos[1],pos[2]+10],20);
   stage.register(id,k,['turn']);knobs[id]=k;
  } else {
   const mat=stage.mat(color,.22,.42);
   const b=cylinder(root,11,5,[pos[0],pos[1],pos[2]+8],mat);
   stage.register(id,b,['press']);buttons[id]=mat;
  }
  void 0;
 }
 const [tx,ty]=l.tach.center,[rx,ry]=l.timer.center;
 const tc=ty-(mod?48:45),rc=ry-(mod?61:72);
 control('motor',[tx-72,tc,l.tach.top],'button','MOTOR','#357e68');
 control('reverse',[tx-21,tc,l.tach.top],'button','+H / -H','#346293');
 control('speed',[tx+57,tc,l.tach.top],'knob','SPEED / rpm');
 control('lever',[rx-82,rc,l.timer.top],'knob','LEVER / mm');
 control('clamp',[rx-23,rc,l.timer.top],'button','CLAMP','#c6882d');
 control('timer',[rx+32,rc,l.timer.top],'button','ARM / RESET','#357e68');
 control('cycles',[rx+84,rc,l.timer.top],'button','N  1 / 2 / 4','#346293');

 function display(pos,w,height,draw) {
  box(root,[w+6,height+6,3],[pos[0],pos[1],pos[2]+3],m.black);
  const tex=texture(1024,Math.round(1024*height/w),()=>{});
  const p=panel(root,[w,height],[pos[0],pos[1],pos[2]+4.6],tex);
  if(p) {p.castShadow=false;displays.push({tex,draw,key:null});}
 }
 function lcd(c,title) {
  const w=c.canvas.width,hgt=c.canvas.height;
  c.fillStyle='#0b2229';c.fillRect(0,0,w,hgt);
  c.strokeStyle='#537474';c.lineWidth=3;c.strokeRect(3,3,w-6,hgt-6);
  c.textAlign='left';c.textBaseline='middle';c.fillStyle='#89b9c2';
  c.font=`600 ${hgt*.13}px sans-serif`;
  return {w,h:hgt};
 }
 display([tx,ty+22,l.tach.top],mod?190:204,56,(c,r)=>{
  const {w,h:hgt}=lcd(c,'OPTICAL TACH  /  1 REFLECTIVE MARK');
  c.fillStyle='#b5efdd';c.font=`600 ${hgt*.5}px monospace`;c.textAlign='right';
  c.fillText(String(r.rpm).padStart(4,' '),w*.73,hgt*.5);
  c.font=`${hgt*.18}px sans-serif`;c.fillText('rpm',w*.95,hgt*.57);
  c.textAlign='left';c.fillStyle='#b2c9bf';c.font=`${hgt*.12}px monospace`;
  
 });
 display([rx,ry+(mod?37:44),l.timer.top],mod?214:220,mod?55:61,(c,r)=>{
  const {w,h:hgt}=lcd(c,'PRECESSION  /  FULL-TURN OPTICAL GATE');
  c.fillStyle=r.timer.status==='held'?'#b9f0d6':'#dae4b9';
  c.font=`600 ${hgt*.47}px monospace`;c.textAlign='right';
  const digits=['idle','armed'].includes(r.timer.status)?'---.--':r.timer.seconds.toFixed(2);
  c.fillText(digits,w*.83,hgt*.51);c.font=`${hgt*.19}px sans-serif`;c.fillText('s',w*.96,hgt*.55);
  c.font=`${hgt*.12}px monospace`;c.textAlign='left';
  c.fillText('N='+r.timer.turns,w*.035,hgt*.87);
 });

 const baseTop=l.base.center[2]+l.base.size[2]/2+1;
 const plaque=mod?[445,130,baseTop+.1]:[565,-81,baseTop+.1];
 const pt=texture(1200,210,c=>{
  c.fillStyle='#e9e0c5';c.fillRect(0,0,1200,210);c.strokeStyle='#796e55';c.lineWidth=5;c.strokeRect(3,3,1194,204);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#263e46';
  c.font='bold 38px sans-serif';c.fillText(`m = ${l.massG.toFixed(2)} g    g = 9.80665 m/s²`,600,64);
  c.font='31px sans-serif';
 });
 panel(root,mod?[248,44]:[310,49],plaque,pt);

 // Fixed bearing pedestal, full azimuth scale and one-window optical encoder.
 const mm=G.mechanics,[px,py,pz]=l.pivot,R=l.rotorRadius;
 const deckZ=pz-mm.deckDrop,encZ=pz-132,post=R+mm.postOffset;
 const colBottom=baseTop+4,colTop=encZ-7;
 ring(root,mm.yawBoreRadius,21,colTop-colBottom,[px,py,(colTop+colBottom)/2],body,'z');
 for(const z of [colBottom+2.5,colTop-2.5])
  ring(root,mm.yawBoreRadius,24,5,[px,py,z],m.metal,'z');
 ring(root,mm.azimuthInner,mm.azimuthOuter,2,[px,py,deckZ+4],m.metal,'z');
 for(let i=0;i<4;i++) {
  const a=Math.PI/4+i*Math.PI/2,x=px+mm.scalePostRadius*Math.cos(a),y=py+mm.scalePostRadius*Math.sin(a);
  cylinder(root,3,deckZ+3-baseTop,[x,y,(deckZ+3+baseTop)/2],m.steel);
  stage.bolt(root,[x,y,baseTop+1],4);
 }
 const scaleTex=texture(1024,1024,c=>{
  const s=512/mm.azimuthOuter;c.clearRect(0,0,1024,1024);
  c.fillStyle='#e7e4d5';c.beginPath();c.arc(512,512,512,0,Math.PI*2);
  c.arc(512,512,mm.azimuthInner*s,0,Math.PI*2,true);c.fill();
  c.strokeStyle='#233b47';c.fillStyle='#233b47';c.textAlign='center';c.textBaseline='middle';c.font='bold 18px sans-serif';
  for(let d=0;d<360;d+=2) {
   const a=d*Math.PI/180,major=d%10===0,inner=(major?169:173)*s,outer=176*s;
   c.lineWidth=major?2:1;c.beginPath();c.moveTo(512+inner*Math.cos(a),512-inner*Math.sin(a));
   c.lineTo(512+outer*Math.cos(a),512-outer*Math.sin(a));c.stroke();
   if(d%30===0)c.fillText(String(d),512+164*s*Math.cos(a),512-164*s*Math.sin(a));
  }
 });
 const azPrint=panel(root,[2*mm.azimuthOuter,2*mm.azimuthOuter],[px,py,deckZ+5.05],scaleTex);
 if(azPrint){azPrint.userData.ignoreRay=true;azPrint.material.transparent=true;azPrint.material.depthWrite=false;azPrint.castShadow=false;}

 const yawFrame=new THREE.Group();yawFrame.position.set(px,py,pz);root.add(yawFrame);
 const pitchFrame=new THREE.Group();yawFrame.add(pitchFrame);
 const rotor=new THREE.Group();pitchFrame.add(rotor);
 cylinder(yawFrame,mm.yawShaftRadius,deckZ-4-colBottom,[0,0,(deckZ-4+colBottom)/2-pz],m.steel);
 box(yawFrame,[26,2*post+mm.postDepth,mm.deckThickness],[0,0,-mm.deckDrop],body);
 for(const sign of [-1,1]) {
  box(yawFrame,[mm.postWidth,mm.postDepth,mm.deckDrop-10],[0,sign*post,-(mm.deckDrop+10)/2],body);
  const journal=ring(yawFrame,4.3,12,mm.postDepth,[0,sign*post,0],m.metal,'z');journal.rotation.x=Math.PI/2;
  cylinder(pitchFrame,4,40,[0,sign*(R+30),0],m.steel,'y');
 }
 cylinder(yawFrame,12,5,[0,0,-mm.deckDrop+5.5],m.metal);
 box(yawFrame,[160,2,1],[83,0,-mm.deckDrop+8],red);
 const pointer=mesh(yawFrame,new THREE.ConeGeometry(3,6,3),red,[163,0,-mm.deckDrop+8]);
 pointer.rotation.z=-Math.PI/2;pointer.scale.z=.16;

 const discShape=new THREE.Shape();discShape.absarc(0,0,mm.encoderRadius,0,Math.PI*2,false);
 const bore=new THREE.Path();bore.absarc(0,0,mm.encoderInner,0,Math.PI*2,true);discShape.holes.push(bore);
 const slot=new THREE.Path();slot.moveTo(56,-1.5);slot.lineTo(56,1.5);slot.lineTo(64,1.5);slot.lineTo(64,-1.5);slot.closePath();discShape.holes.push(slot);
 const dg=new THREE.ExtrudeGeometry(discShape,{depth:mm.encoderThickness,bevelEnabled:false,curveSegments:96});dg.translate(0,0,-mm.encoderThickness/2);
 mesh(yawFrame,dg,m.black,[0,0,-132]);
 ring(yawFrame,10,20,4,[0,0,-132],m.metal,'z');
 for(const dz of [-9,9]) box(root,[20,16,8],[px+60,py,encZ+dz],m.black);
 box(root,[6,16,26],[px+80,py,encZ],body);
 cylinder(root,5,encZ-13-baseTop,[px+80,py,(encZ-13+baseTop)/2],m.metal);
 const gateLamp=stage.mat('#254e31',.05,.35);
 cylinder(root,2.2,.6,[px+60,py,encZ+13.3],gateLamp);
 void 0;
 const beam=cylinder(root,.6,10,[px+60,py,encZ],red);beam.userData.ignoreRay=true;

 ring(pitchFrame,R+mm.ringGap,R+mm.ringGap+mm.ringWidth,mm.ringDepth,[0,0,0],mod?m.black:body,'x');
 cylinder(pitchFrame,mm.shaftRadius,2*mm.shaftHalfLength,[0,0,0],m.steel,'x');
 for(const sign of [-1,1]) {
  ring(pitchFrame,mm.shaftBore,mm.bearingRadius,mm.bearingWidth,[sign*mm.bearingX,0,0],m.metal,'x');
  box(pitchFrame,[5,8,R+3],[sign*25,0,(R+21)/2],m.metal);
  box(pitchFrame,[25,8,5],[sign*12.5,0,R+8],m.metal);
  cylinder(pitchFrame,mm.stopRadius,4,[sign*(mm.railStopInner+2),0,0],m.black,'x');
 }
 ring(rotor,R*.29,R,mm.rotorWidth,[0,0,0],brass,'x');
 ring(rotor,mm.rotorBore,R*.29,mm.rotorWidth,[0,0,0],m.metal,'x');
 const trim=read.trimGeometry();
 const trimCollar=ring(pitchFrame,mm.shaftBore,trim.outerRadiusMm,trim.lengthMm,[trim.xMm,0,0],brass,'x');
 trimCollar.name='fixed-trim-collar';
 const rotorTex=texture(1024,1024,c=>{
  c.clearRect(0,0,1024,1024);
  for(let i=0;i<(mod?6:8);i++) {
   const a=i*Math.PI*2/(mod?6:8);c.save();c.translate(512,512);c.rotate(a);
   c.fillStyle=mod?'#253b4b':'#76613d';c.fillRect(-16,-450,32,265);c.restore();
  }
  c.strokeStyle=mod?'#dde7ec':'#d9bf76';c.lineWidth=6;c.beginPath();c.arc(512,512,474,0,Math.PI*2);c.stroke();
  c.fillStyle='#f4f3dc';c.fillRect(-17+512,512-R*.78/R*512-23,34,46);
  c.fillStyle='#233d47';c.textAlign='center';c.font='bold 31px sans-serif';
 });
 for(const sign of [-1,1]) {
  const face=panel(rotor,[2*R,2*R],[sign*(mm.rotorWidth/2+.03),0,0],rotorTex,'x');
  if(face){face.material.transparent=true;face.material.depthWrite=false;face.userData.ignoreRay=true;face.castShadow=false;}
 }
 const tachX=mm.rotorWidth/2+mm.tachGap+4,tachZ=R*.78;
 box(pitchFrame,[8,10,8],[tachX,0,tachZ],m.black);
 box(pitchFrame,[4,4,R+8-tachZ],[tachX+2,0,(R+8+tachZ)/2],m.black);
 const tachLamp=stage.mat('#235c4c',.05,.4);
 cylinder(pitchFrame,1.4,.6,[tachX,0,tachZ+4.3],tachLamp);
 void 0;
 h.cable(pitchFrame,[[tachX+4,0,tachZ],[29,0,R+17],[0,0,R+17],[0,-(R+17)/Math.sqrt(2),(R+17)/Math.sqrt(2)],[0,-R-17,0]],m.rubber,1);

 // Real ±8 degree pitch stops: equal-radius cylindrical pegs and a moving tongue.
 const stopY=-post-13,stopAngle=G.tiltLimitDeg*Math.PI/180+2*Math.asin(mm.pitchStopPinRadius/mm.pitchStopRadius);
 box(yawFrame,[16,2,24],[23,stopY-4,0],m.black);
 box(yawFrame,[28,12,3],[12,stopY,-13],m.black);
 box(pitchFrame,[24,2,2],[12,stopY,0],amber);
 cylinder(pitchFrame,mm.pitchStopPinRadius,4,[mm.pitchStopRadius,stopY,0],amber,'y');
 for(const sign of [-1,1]) cylinder(yawFrame,mm.pitchStopPinRadius,6,
  [mm.pitchStopRadius*Math.cos(stopAngle),stopY,sign*mm.pitchStopRadius*Math.sin(stopAngle)],m.steel,'y');

 // Sealed trim balances the scale, sensor and motor stator before adding m.
 ring(pitchFrame,3.7,8,6,[-65,0,0],m.metal,'x');
 void 0;
 // Captured standard-mass carriage and a native millimetre scale.
 box(pitchFrame,[124,7,2],[91,-20,-3],cream);
 for(const x of [29,153]) box(pitchFrame,[2,20,2],[x,-10,-3],m.metal);
 const ruleTex=texture(1488,110,c=>{
  c.fillStyle='#eee9d4';c.fillRect(0,0,1488,110);c.fillStyle='#183644';c.strokeStyle='#183644';
  c.textAlign='center';c.font='bold 34px sans-serif';
  for(let v=30;v<=150;v++) {
   const x=(v-29)/124*1488,major=v%10===0;
   c.lineWidth=major?3:1.3;c.beginPath();c.moveTo(x,0);c.lineTo(x,major?43:v%5===0?32:21);c.stroke();
   if(major)c.fillText(String(v),x,90);
  }
 });
 panel(pitchFrame,[124,7],[91,-20,-1.96],ruleTex);
 label('O',[8,7],[0,-13,5],'#d7e4e5',pitchFrame);
 void 0;
 const mass=new THREE.Group();pitchFrame.add(mass);mass.position.x=state.leverMm;
 ring(mass,mm.collarBore,mm.collarRadius,mm.collarWidth,[0,0,0],mod?brass:m.steel,'x');
 box(mass,[1,8,1],[0,-13,1],red);
 label(l.massG.toFixed(0)+' g',[13,6],[0,0,mm.collarRadius+.02],'#172e37',mass);
 stage.register('mass',mass,['pick']);
 const motionSync=r=>{
  yawFrame.rotation.z=state.motion.yawRad;pitchFrame.rotation.y=-state.motion.tiltRad;rotor.rotation.x=state.motion.spinRad;
  mass.position.x=state.leverMm;
  const index=Math.abs(Math.atan2(Math.sin(state.motion.yawRad),Math.cos(state.motion.yawRad)))<.025;
  gateLamp.emissive.set(index?'#37ae49':'#000000');beam.visible=index;
  tachLamp.emissive.set(Math.cos(state.motion.spinRad)>.995?'#298c58':'#000000');
 };

 if(!mod) {
  h.cable(root,[[tx+l.tach.size[0]/2,ty+45,36],[448,-145,15],[477,-130,14],[505,-120,28]],m.rubber,2.2);
  h.cable(root,[[rx-l.timer.size[0]/2,ry+58,39],[754,-94,18],[755,-20,17],[750,10,28]],cyan,1.6);
 }
 function sync() {
  const r=read();motionSync(r);
  h.spin(knobs.speed,-2*Math.PI*state.winding.speed);
  h.spin(knobs.lever,-2*Math.PI*state.winding.lever);
  buttons.motor.emissive.set(state.power?'#173b25':'#000000');
  buttons.clamp.emissive.set(state.locked?'#664009':'#000000');
  buttons.timer.emissive.set(['armed','running'].includes(r.timer.status)?'#174c32':'#000000');
  const key=JSON.stringify(r);
  for(const d of displays) if(d.key!==key) {
   d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.key=key;
  }
 }
 const baseRender=stage.render;
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){
  return {...read.physicsReport(),scope:'Actual rotor/guard, axle/bore, pitch cradle/stops, sliding mass/end stops, yaw bearing, encoder/fork and console swept envelopes. Rigid construction joints are excluded.'};
 }};
}
