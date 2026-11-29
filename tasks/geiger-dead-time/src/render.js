import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,controlClearance} from './geometry.js';
import {quantizeTime} from './physics.js';
import {makeCoupledRenderer} from './coupled-render.js';

const pose=(target,zoom,vertical=76,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const meterView=s=>pose(layout(s).screen.center,s.variant==='bench'?2.85:3.25);
export const controlsView=s=>{const L=layout(s);return pose([L.controls.gate[0]-40,-83,L.counter.faceZ+5],3.15);};
export const detectorView=s=>pose([layout(s).detector.tube[0],65,s.hardened?128:(s.variant==='bench'?150:221)],3.4,s.hardened?4:48,18);

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 if(state.hardened)return makeCoupledRenderer(canvas,state,renderSize,readDisplay);
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage, h=hardware(stage);
 const L=layout(state), modular=state.variant==='module', face=L.counter.faceZ;
 const navy=stage.mat('#20495b',.5,.34), orange=stage.mat('#bd6234',.4,.42);
 const cream=stage.mat('#e6e0ce',.12,.65), blue=stage.mat('#327aad',.18,.4);
 const amber=stage.mat('#d3932e',.14,.45), green=stage.mat('#26734e',.15,.5);
 const read=readDisplay??(()=>{
  const time=quantizeTime(state.elapsed);
  return {...state,time:state.power?time:null,count:state.power?state.count:null,
   selection:state.sourceA?(state.sourceB?'AB':'A'):(state.sourceB?'B':'BG')};
 });
 const label=(text,size,pos,color='#253b43')=>h.print(root,text,size,pos,color);
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1090,12,32],[600,307,-8],m.black);
 for(const x of [63,1137]) box(root,[16,572,30],[x,20,-21],m.black);

 function enclosure(p,color) {
  h.housing(root,p.size,p.center,color,9);
  const [w,d,z]=p.size,[x,y,c]=p.center,top=c+z/2;
  box(root,[w-7,d-7,2],[x,y,top+1],cream);
  for(const u of [-w/2+12,w/2-12]) for(const v of [-d/2+12,d/2-12])
   cylinder(root,7,2,[x+u,y+v,1],m.rubber);
  for(let i=0;i<8;i++) box(root,[1,12,2],[x+w/2+.1,y-48+i*14,top-23],m.ink);
  for(const u of [-w/2+13,w/2-13]) for(const v of [-d/2+13,d/2-13])
   stage.bolt(root,[x+u,y+v,top+2.5],2.2);
 }
 enclosure(L.counter,modular?orange:navy);
 label(modular?'GM / 4  •  INTEGRATED COUNTING MODULE':'GM–240  •  COUNTER',
  [L.counter.size[0]-42,11],[L.counter.center[0],L.counter.center[1]+L.counter.size[1]/2-18,face+.25]);
 if(modular) box(root,[2,318,.6],[683,18,face+.3],m.metal);

 // The screen is a physical recessed face, not a camera overlay.
 const [sx,sy,sz]=L.screen.center,[sw,sh]=L.screen.size;
 box(root,[sw+10,sh+10,4],[sx,sy,sz-3.1],m.black);
 box(root,[sw+3,sh+3,1],[sx,sy,sz-1.1],m.metal);
 const lcd=texture(1536,Math.round(1536*sh/sw),()=>{});
 const lcdFace=panel(root,[sw,sh],[sx,sy,sz],lcd);
 if(lcdFace) lcdFace.castShadow=false;
 const statusText={READY:'Ready',RUN:'Counting',DONE:'Complete',HALT:'Stopped',ABORT:'Interrupted'};
 const zeros=(v,n)=>String(v).padStart(n,'0');
 function drawLCD(r) {
  if(!lcd)return;
  const c=lcd.canvas.getContext('2d'),w=c.canvas.width,t=c.canvas.height;
  c.fillStyle=r.power?'#c6ddaf':'#708176';c.fillRect(0,0,w,t);
  if(!r.power) {c.fillStyle='#394d43';c.font=`${t*.13}px sans-serif`;c.textAlign='center';c.fillText('POWER OFF',w/2,t*.54);return;}
  c.fillStyle='#18382e';c.textBaseline='middle';c.textAlign='left';
  c.font=`600 ${t*.071}px sans-serif`;
  c.fillText(`Select ${r.selection}   |   A ${r.sourceA?'on':'off'}   B ${r.sourceB?'on':'off'}`,w*.032,t*.082);
  c.textAlign='right';c.fillText(`${r.mode??'—'}  ${statusText[r.status]??r.status}`,w*.968,t*.082);
  c.textAlign='left';c.font=`600 ${t*.095}px sans-serif`;c.fillText('N  / counts',w*.035,t*.239);
  c.font=`600 ${t*.246}px monospace`;c.textAlign='right';
  c.fillText(r.overflow?'OVERFLOW':zeros(r.count,8),w*.965,t*.29,w*.65);
  c.font=`600 ${t*.12}px monospace`;c.textAlign='left';
  c.fillText(`T ${r.time.toFixed(2).padStart(9,'0')} s`,w*.033,t*.54);
  c.textAlign='right';c.font=`${t*.088}px monospace`;
  c.fillText(`SET ${zeros(r.gateSeconds,4)} s`,w*.965,t*.54);
  if(r.hardened) {
   c.textAlign='left';c.font=`${t*.08}px monospace`;
   c.fillText(`CLOCK ${r.ageS.toFixed(2)} s`,w*.035,t*.73);
   c.fillText(`HV ${r.voltageV.toFixed(0)} V`,w*.035,t*.9);
   c.textAlign='right';c.fillText(`A ${r.distanceAmm.toFixed(0)} / B ${r.distanceBmm.toFixed(0)} mm`,w*.965,t*.9);
  }
  lcd.texture.needsUpdate=true;
 }

 const caps={},lampMats={};
 const extra=[];
 if(state.hardened) {
  for(const [id,x] of [['distanceA',218],['distanceB',338],['voltage',458]]) {
   const knob=h.dialKnob(root,[x,-237,16],17);stage.register(id,knob,['turn']);extra.push([id,knob]);
   label(id==='voltage'?'HV 100 V/rev':`${id.endsWith('A')?'A':'B'} 20 mm/rev`,[105,8],[x,-205,13]);
  }
  box(root,[450,64,12],[335,-237,6],cream);
  label('SOURCE AXIS DISTANCE 25–120 mm',[315,7],[335,-264,12.1]);
 }
 function button(id,text,color) {
  const [x,y]=L.controls[id];
  cylinder(root,15,3,[x,y,face+1.5],m.metal);
  const cap=cylinder(root,G.button.radius,5,[x,y,face+7.5],color);
  caps[id]=cap;stage.register(id,cap,['press']);
  h.print(cap,id==='sourceA'?'A':id==='sourceB'?'B':id==='power'?'I':id==='reset'?'↺':'▶ / ■',
   [id==='start'?18:12,9],[0,0,2.6],'#f8f4df');
  label(text,[id==='start'?72:64,8],[x,y-25,face+.3]);
  if(id!=='reset') {
   const mat=stage.mat('#254335',.05,.4);lampMats[id]=mat;
   cylinder(root,2.8,1.3,[x+20,y,face+1.5],mat);
  }
 }
 button('sourceA','Channel A',blue);button('sourceB','Channel B',amber);
 button('power','Power',m.black);button('start','Start / Stop',green);
 button('reset','Reset',m.black);
 const [gx,gy]=L.controls.gate;
 const scale=texture(512,512,c=>{
  c.clearRect(0,0,512,512);c.strokeStyle='#2b4248';c.fillStyle='#2b4248';
  c.textAlign='center';c.textBaseline='middle';c.font='28px sans-serif';
  for(let i=0;i<60;i++) {
   const a=i/60*2*Math.PI-Math.PI/2,major=i%10===0;
   c.lineWidth=major?3:1.5;c.beginPath();
   c.moveTo(256+(major?179:191)*Math.cos(a),256+(major?179:191)*Math.sin(a));
   c.lineTo(256+205*Math.cos(a),256+205*Math.sin(a));c.stroke();
   if(major)c.fillText(String(i),256+233*Math.cos(a),256+233*Math.sin(a));
  }
 });
 const scaleFace=panel(root,[78,78],[gx,gy,face+.3],scale);
 if(scaleFace){scaleFace.material.transparent=true;scaleFace.userData.ignoreRay=true;scaleFace.castShadow=false;}
 ring(root,23,26,2,[gx,gy,face+4],m.metal,'z');
 const knob=h.dialKnob(root,[gx,gy,face+G.knob.centerOffset],G.knob.radius);
 stage.register('gate',knob,['turn']);
 label('Gate time',[116,8.5],[gx,gy-48,face+.3]);
 label('60 s / rev  ↻   •   1 s / div',[147,7],[gx,gy-61,face+.3]);
 label('10 … 1200 s  •  STOP',[137,6.5],[gx,gy-73,face+.3]);

 // Permanently enclosed virtual source cell. No removable source objects.
 const D=L.detector,[dx,dy,dz]=D.center,baseTop=dz+D.size[2]/2;
 if(modular) box(root,D.size,D.center,navy);else enclosure(D,navy);
 cylinder(root,modular?83:100,8,[dx,dy+27,baseTop+4],m.black);
 const chamberHeight=modular?77:96,cr=modular?76:92;
 cylinder(root,cr,chamberHeight,[dx,dy+27,baseTop+8+chamberHeight/2],modular?navy:m.metal);
 const lid=baseTop+8+chamberHeight+4;
 if(state.hardened&&!modular) {
  // Bored carrier ports contain the entire moving capsule and guide envelope.
  const shape=new THREE.Shape();shape.absarc(0,0,cr+3,0,2*Math.PI,false);
  for(const x of [-25,25]) {const hole=new THREE.Path();hole.absarc(x,0,18.5,0,2*Math.PI,true);shape.holes.push(hole);}
  const geo=new THREE.ExtrudeGeometry(shape,{depth:8,bevelEnabled:false,curveSegments:64});geo.translate(0,0,-4);
  stage.mesh(root,geo,navy,[dx,dy+27,lid]);
 } else cylinder(root,cr+3,8,[dx,dy+27,lid],modular?orange:navy);
 for(const sign of [-1,1]) stage.bolt(root,[dx+sign*(cr-12),dy+27,lid+4.7],3);
 const [tx,ty,tz]=D.tube;
 if(modular) {
  cylinder(root,23,118,[tx,ty,tz],m.metal);
  for(const sign of [-1,1])cylinder(root,26,10,[tx,ty,tz+sign*61],m.black);
  label('G–M',[38,12],[tx,ty,tz+66.2],'#f3e5b9');
 } else {
  for(const sign of [-1,1])box(root,[18,36,26],[tx+sign*66,ty,lid+17],m.black);
  cylinder(root,18,180,[tx,ty,tz],m.metal,'x');
  for(const sign of [-1,1])cylinder(root,21,12,[tx+sign*95,ty,tz],m.black,'x');
  label('G–M DETECTOR',[132,10],[tx,ty,tz+18.1]);
 }
 const carriers=[];
 if(state.hardened&&!modular) {
  // Transparent service windows reveal source lift. Sources remain sealed;
  // independently gated channels have invariant geometry within each count gate.
  const transparent=stage.mat('#647f87',.12,.5);transparent.transparent=true;transparent.opacity=.15;transparent.depthWrite=false;
  for(const mesh of root.children)if(mesh.geometry?.type==='CylinderGeometry'&&Math.abs(mesh.position.x-dx)<1&&Math.abs(mesh.position.y-(dy+27))<1&&mesh.position.z<lid)mesh.material=transparent;
  for(const [id,sign] of [['distanceA',-1],['distanceB',1]]) {
   const group=new THREE.Group();root.add(group);group.position.set(dx+sign*25,ty,tz-state[id+'mm']);
   cylinder(group,8,4,[0,0,0],id==='distanceA'?blue:amber);ring(group,8,11,3,[0,0,0],m.metal,'z');
   box(group,[6,14,3],[0,7,0],m.metal);ring(group,2.2,3,4,[0,14,0],m.metal,'z');
   carriers.push([id,group]);
   cylinder(root,2,163,[dx+sign*25,ty+14,109],m.metal);box(root,[26,4,3],[dx+sign*25,ty+14,32],m.black);
  }
 }
 const flags={};
 for(const [id,sign,text] of [['sourceA',-1,'A'],['sourceB',1,'B']]) {
  const x=dx+sign*38,y=dy-17;
  cylinder(root,16,3,[x,y,lid+5.5],m.metal);
  const mat=stage.mat('#243c34',.08,.38);flags[id]=mat;
  cylinder(root,12,1,[x,y,lid+7.5],mat);
  label(text,[14,9],[x,y-22,lid+4.3],'#f6e9c6');
 }
 label('VIRTUAL • SEALED • INTERLOCKED',[D.size[0]-20,9],
  [dx,dy-D.size[1]/2+16,baseTop+2.2],modular?'#f3e5b9':'#253b43');

 // A real protected signal/HV umbilical, routed clear of the screen and caps.
 const plug=new THREE.Group();root.add(plug);plug.rotation.y=Math.PI/2;
 plug.position.set(tx+(modular?23:101),ty,tz+(modular?12:0));
 h.terminal(plug,[0,0,0],m.black);
 const from=[plug.position.x+12,plug.position.y,plug.position.z];
 const socket=modular?[882,-112,face]:[563,30,face];
 const to=h.terminal(root,socket,m.black);
 h.cable(root,modular?[from,[900,99,248],[913,-66,189],to]:
  [from,[473,79,220],[528,20,178],to],m.rubber,3.1);
 label(modular?'HV / PULSE':'IN',[modular?75:18,7],
  [socket[0],socket[1]-21,face+.4]);

 let last='',maxPenetration=0;
 function sync() {
  // Shaft travel is measured from the 10 s stop; the engraved ring reads
  // absolute seconds modulo 60, so its zero agrees with the preset display.
  h.spin(knob,Math.PI/2-2*Math.PI*(G.gateMin/G.gatePitch+state.winding.gate));
  for(const [id,g] of carriers)g.position.z=tz-state[id+'mm'];
  for(const [id,k] of extra) h.spin(k,-2*Math.PI*(id==='voltage'?state.voltageV/100:state[id+'mm']/20));
  for(const [id,cap] of Object.entries(caps)) {
   const down=id==='sourceA'?state.sourceA:id==='sourceB'?state.sourceB:
    id==='power'?state.power:id==='start'?state.running:false;
   cap.position.z=face+7.5-(down?G.button.travel:0);
   if(lampMats[id]) {
    lampMats[id].color.set(down?'#74cf7a':'#254335');
    lampMats[id].emissive.set(down?'#23532a':'#000000');
   }
  }
  for(const [id,mat] of Object.entries(flags))mat.color.set(state[id]?'#76b765':'#263c34');
  const r=read(),key=JSON.stringify(r);
  if(key!==last){drawLCD(r);if(lcd)lcd.texture.needsUpdate=true;last=key;}
  const clearance=controlClearance(state.variant);
  const actualKnobGap=knob.position.z-G.knob.halfDepth-(face+G.knob.bezelTop);
  const actualCapGap=Math.min(...Object.values(caps).map(cap=>cap.position.z-2.5-(face+G.button.bezelTop)));
  maxPenetration=Math.max(maxPenetration,-clearance.minimum,-actualKnobGap,-actualCapGap,0);
 }
 const render=stage.render;sync();
 return {...stage,render(v){sync();render(v);},audit(){return {
  max_recorded_penetration:maxPenetration,clearance_mm:controlClearance(state.variant),
  gate_travel_s:[G.gateMin,G.gateMax],gate_pitch_s_per_rev:G.gatePitch,
  ...(state.hardened?{source_carriage_clearance_mm:{cartridgeToPort:18.5-17,guideToPort:18.5-14-3,collarToGuide:2.2-2,cartridgeToDetector:25-18-2,cartridgeToFloor:tz-120-2-baseTop,betweenCartridges:50-22},distance_travel_mm:[25,120]}:{}),
  scope:'Measured knob/bezel, latched cap/bezel, control envelopes and face edges. Intentional housing fasteners, tube supports, embedded sealed cartridge and mounting joints excluded.'
 };}};
}
