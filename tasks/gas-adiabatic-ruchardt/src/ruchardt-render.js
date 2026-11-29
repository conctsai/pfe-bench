import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {RG, BALL_LIMITS_MM, RUCHARDT_FRONT} from './ruchardt-geometry.js';

export const tubeView = () => ({horizontal:0,vertical:0,zoom:6.4,target:[34,43.4,350]});
export const launchView = () => ({horizontal:0,vertical:0,zoom:5.2,target:[76,8,330]});
export const timingView = () => ({horizontal:0,vertical:0,zoom:4.4,target:[191,-44,156]});
export const opticsView = () => ({horizontal:0,vertical:0,zoom:4.2,target:[-26,-100,350]});
export const headView = () => ({horizontal:0,vertical:0,zoom:5.2,target:[-177,3,242]});
export const plenumView = () => ({horizontal:0,vertical:6,zoom:4.2,target:[-79,80,234]});
export const volumeView = () => ({horizontal:0,vertical:0,zoom:5.4,target:[0,-41,130]});
export const barometerView = () => ({horizontal:0,vertical:0,zoom:5.3,target:[-177,5,146]});

export function makeRuchardtRenderer(canvas, state, renderSize, readDisplay,plotTrace) {
 const stage=createStage(canvas,{renderSize:renderSize??[1280,720]});
 const {root,box,cylinder,ring,mesh,materials:m}=stage, h=hardware(stage);
 const enamel=stage.mat('#315f6a',.4,.37), brass=stage.mat('#b49350',.65,.35);
 const red=stage.mat('#b44436',.2,.4), green=stage.mat('#338665',.2,.4);
 const amber=stage.mat('#b88632',.3,.4), steel=stage.mat('#b8c4ce',.86,.24);
 const glass=stage.mat('#c5e5ed',0,.16);
 glass.transparent=true; glass.opacity=.20; glass.depthWrite=false; glass.side=THREE.DoubleSide;
 const contacts=[];
 function group(pos) { const g=new THREE.Group(); g.position.set(...pos); root.add(g); return g; }
 function label(text,size,pos,color='#25373d',parent=root) { return h.print(parent,text,size,pos,color,'y'); }
 function panel(size,pos,draw,w=1024,hgt=512) {
  const tex=stage.texture(w,hgt,draw);
  const face=stage.panel(root,size,pos,tex,'y');
  if(face) face.castShadow=false;
  return tex;
 }
 const bench=box(root,[610,360,22],[15,25,-11],m.bench);
 box(root,[340,8,23],[0,-151,-9],enamel);
 const r=RG.reservoir;
 const base=cylinder(root,92,10,[0,r.y,19],enamel);
 for(const x of [-62,62]) for(const dy of [-44,44]) {
  const foot=cylinder(root,11,14,[x,r.y+dy,7],m.rubber);
  contacts.push(['reservoir foot / bench',bench,foot],['base / foot',foot,base]);
 }
 const floor=cylinder(root,88,6,[0,r.y,27],m.metal);
 contacts.push(['floor / base',base,floor]);
 const vessel=ring(root,r.radius,r.radius+r.wall,r.height,[0,r.y,r.floor+r.height/2],glass,'z');
 vessel.castShadow=false; vessel.renderOrder=2;
 const lid=ring(root,RG.tube.bore/2,90,r.lid,[0,r.y,214],m.metal,'z');
 contacts.push(['glass / floor',floor,vessel],['lid / glass',vessel,lid]);
 for(const x of [-62,62]) for(const dy of [-54,54])
  stage.bolt(root,[x,r.y+dy,218.5],2.2);
 // Bore continues through the lid, without an impermeable cap underneath it.
 const tube=ring(root,RG.tube.bore/2,RG.tube.outer/2,RG.tube.top-218,
  [0,r.y,(RG.tube.top+218)/2],glass,'z');
 tube.castShadow=false; tube.renderOrder=3;
 for(const z of [RG.stops.lowerTop-1,RG.stops.upperBottom+1])
  ring(root,RG.stops.aperture/2,RG.tube.bore/2,RG.stops.thickness,[0,r.y,z],brass,'z');
 ring(root,RG.tube.outer/2,14,8,[0,r.y,222],brass,'z');
 ring(root,RG.tube.outer/2,12,3,[0,r.y,488.5],m.metal,'z');
 const ball=mesh(root,new THREE.SphereGeometry(RG.ball.diameter/2,48,32),steel,[0,r.y,RG.tube.zero]);

 const p=RG.plenum;
 const pFoot=cylinder(root,36,30,[p.center[0],p.center[1],15],enamel);
 const pShell=ring(root,p.radius,p.radius+3,p.height,p.center,glass,'z');
 cylinder(root,p.radius+3,4,[p.center[0],p.center[1],232],m.metal);
 contacts.push(['plenum base / bench',bench,pFoot],['plenum wall / base',pFoot,pShell]);
 h.cable(root,[[-116,114,234],[-116,80,234],[-79,80,234],[0,80,234],[0,45,214]],brass,2);
 const volumeValve=stage.knob(root,RG.plenum.valve,8,'z');
 stage.register('plenum',volumeValve,['press']);
 label('VALVE',[29,6],[-79,68,221]);
 // Optical rail stays outside the bore and the launcher's swept volume.
 const railBase=box(root,[88,140,8],[-39,-96,4],enamel);
 contacts.push(['optical rail base / bench',bench,railBase]);
 for(const y of [-155,-43])cylinder(root,4,304,[-51,y,160],m.metal);
 box(root,[13,123,8],[-51,-99,316],m.metal);
 const opticalMount=group([-51,-90,324]);
 box(opticalMount,[13,26,8],[0,0,0],m.metal);
 box(opticalMount,[6,12,20],[0,0,14],m.metal);
 cylinder(opticalMount,5,25,[12.5,0,26],brass,'x');
 const opticalHead=group([-26,-90,350]);
 const headCase=box(opticalHead,[40,26,28],[0,0,0],enamel);
 ring(opticalHead,7,10,9,[0,18,0],m.black,'y');
 cylinder(opticalHead,6.8,.8,[0,22,0],glass,'y');
 cylinder(opticalHead,4,5,[0,-16,0],brass,'y');
 stage.bolt(opticalHead,[15,-15,10],2);
 stage.register('optics',headCase,['pick']);
 box(root,[16,9,90],[0,78,350],enamel);
 panel([14,80],[0,72.9,350],c=>{
  c.fillStyle='#dae0d3';c.fillRect(0,0,180,900);
  c.strokeStyle='#1f3734';for(let i=0;i<60;i++){c.beginPath();c.moveTo(20,i*15);c.lineTo(160,i*15);c.stroke();}
 },180,900);
 const opticalCable=h.cable(root,[[-26,-108,350],[-26,-130,350],
  [-75,-155,280],[-75,-155,36],[109,-155,36],[109,-22,55]],m.rubber,1.3);

 // The scale and pointer use the same millimetres as the ball and carriage.
 box(root,[22,3,99],[34,45,350],m.white);
 panel([22,98],[34,43.4,350],c=>{
  c.fillStyle='#f1efde'; c.fillRect(0,0,220,980);
  c.strokeStyle='#25383d'; c.fillStyle='#25383d'; c.textBaseline='middle';
  for(let mm=-45;mm<=45;mm++) {
   const y=490-mm*10, major=mm%10===0;
   c.lineWidth=major?3:1.5; c.beginPath(); c.moveTo(6,y); c.lineTo(major?90:50,y); c.stroke();
   if(major) {c.font='32px sans-serif'; c.textAlign='right'; c.fillText(String(mm),210,y);}
  }
  c.font='33px sans-serif'; c.textAlign='right'; c.fillText('mm',210,19);
 },220,980);
 box(root,[11,1,.4],[17,36.8,350],red);

 // A lead-screw carriage carries an external electromagnet. When armed it can
 // catch only at its own height, not teleport the moving sphere onto a setpoint.
 const standFoot=box(root,[48,46,10],[88,105,5],enamel);
 contacts.push(['launcher stand / bench',bench,standFoot]);
 cylinder(root,5,426,[88,105,223],m.metal);
 for(const z of [292,409]) h.cable(root,[[88,105,z],[52,73,z]],m.metal,4);
 cylinder(root,3,117,[52,73,350.5],brass);
 const stopCollars=[350+RG.launcher.min-6,350+RG.launcher.max+6]
  .map(z=>cylinder(root,7,3,[52,73,z],m.metal));
 const carriage=group([0,0,350]);
 const nut=ring(carriage,3,7,9,[52,73,0],m.metal,'z');
 box(carriage,[45,12,9],[30,73,0],m.metal);
 cylinder(carriage,12,16,[0,70,0],m.black,'y');
 cylinder(carriage,8,2,[0,61,0],brass,'y');
 box(carriage,[5,39,7],[49,56,0],m.metal);
 box(carriage,[7,1,.9],[47,36,0],red);
 const lp=RG.launcher.knob;
 box(root,[58,12,104],[lp[0],lp[1]+9,325],enamel);
 h.cable(root,[[88,105,327],[91,65,327],[91,19,327]],m.metal,4);
 const knob=stage.knob(root,lp,12,'y'); stage.register('displace',knob,['turn']);
 const latch=cylinder(root,9,6,RG.launcher.latch,green,'y'); stage.register('latch',latch,['press']);
 label('HOLD / FREE',[52,8],[91,9.8,366],'#f2ecd7');
 label('DISPLACE',[50,8],[91,9.8,323],'#f2ecd7');
 label('1 mm/rev',[50,7],[91,9.8,285.5],'#f2ecd7');
 label('±30 mm',[48,6],[91,9.8,277.5],'#f2ecd7');

 // Barometer, supported above the bench, with a finite-resolution native face.
 const ambientBase=box(root,[134,65,6],[-177,24,3],enamel);
 contacts.push(['barometer base / bench',bench,ambientBase]);
 for(const x of [-221,-133]) cylinder(root,4,102,[x,24,57],m.metal);
 box(root,[134,14,76],RG.ambient,enamel);
 panel([126,68],[-177,4.8,146],c=>{
  c.fillStyle='#d5dec7'; c.fillRect(0,0,1024,512);
  c.fillStyle='#233a30'; c.textAlign='center'; c.textBaseline='middle';
  c.font='51px sans-serif'; c.fillText('BAROMETER',512,81);
  c.font='bold 123px monospace'; c.fillText(state.ambientKPa.toFixed(2),512,255);
  c.font='56px sans-serif'; c.fillText('kPa abs',512,426);
 });
 box(root,[128,12,88],[-177,13,243],enamel);
 const headKnob=stage.knob(root,RG.head.knob,10,'y');stage.register('head',headKnob,['turn']);
 label('H2O',[106,8],[-177,6.8,279],'#eff3e5');
 label('1 mm / rev',[96,7],[-177,6.8,214],'#eff3e5');
 panel([64,12],[-177,6.7,203],c=>{
  c.fillStyle='#dae5d3';c.fillRect(0,0,768,144);c.fillStyle='#18342d';
  c.font='64px monospace';c.textAlign='center';c.textBaseline='middle';
  c.fillText('20.0 °C',384,72);
 },768,144);
 const columns=[];
 for(const x of [-219,-135]){
  const tube=ring(root,2.4,3.5,54,[x,3,244],glass,'z');
  tube.castShadow=false;
  const liquid=cylinder(root,2.35,20,[x,3,232],stage.mat('#548e9e',.1,.3));
  columns.push(liquid);
  panel([17,58],[x+9,-1,244],c=>{
   c.fillStyle='#e4ece5';c.fillRect(0,0,170,580);c.fillStyle='#20372d';c.strokeStyle='#20372d';
   c.font='28px monospace';c.textAlign='right';
   for(let mm=-20;mm<=20;mm++){const y=290-mm*11;c.beginPath();c.moveTo(0,y);c.lineTo(mm%5===0?70:35,y);c.stroke();if(mm%10===0)c.fillText(String(mm),165,y+9);}
   c.fillText('mm',165,24);
  },170,580);
 }
 h.cable(root,[[-219,3,217],[-219,3,207],[-135,3,207],[-135,3,217]],glass,3.4);
 const headReadout=panel([60,13],[-177,6.7,260],()=>{},768,180);
 h.cable(root,[[-219,3,272],[-239,3,290],[-239,79,242],[-80,93,242],[117,9,142]],m.rubber,1.4);
 h.cable(root,[[0,45,214],[25,98,248],[97,98,220],[117,9,151]],m.rubber,1.3);
 const timerBase=box(root,[171,73,6],[188,8,3],enamel);
 contacts.push(['timer base / bench',bench,timerBase]);
 for(const x of [139,237]) cylinder(root,5,57,[x,8,34.5],m.metal);
 box(root,[214,38,206],RG.recorder.center,enamel);
 const display=panel([162,152],[177,-41.2,157],()=>{},1024,960);
 const recorderControls={};
 for(const [id,pos,kind] of [['arm',RG.recorder.arm,'press'],['sync',RG.recorder.sync,'press'],
  ['source',RG.recorder.source,'turn'],['timebase',RG.recorder.timebase,'turn'],
  ['cursor',RG.recorder.cursor,'turn'],['live',RG.recorder.live,'press']]){
  const o=kind==='turn'?stage.knob(root,pos,9,'y'):cylinder(root,8,6,pos,id==='arm'?red:green,'y');
  stage.register(id,o,[kind]);recorderControls[id]=o;
 }
 for(const [text,x,z] of [['SOURCE',136,47],['ARM / STOP',173,47],['REF SYNC',210,47],
  ['s / DIV',247,47],['CURSOR',279,231],['LIVE',279,96]])
  label(text,[34,6],[x,-41.3,z],'#edf2e5');
 label('QUARTZ  5.0000 Hz  /  1.0000 Vpk',[166,7],[177,-41.3,251],'#edf2e5');

 let lastDisplay='',lastCablePose='', maxPenetration=0;
 const bounds=o=>new THREE.Box3().setFromObject(o);
 function update() {
  const d=readDisplay();
  ball.position.z=RG.tube.zero+state.ballMm;
  carriage.position.z=RG.tube.zero+state.carriageMm;
  h.spin(knob,state.carriageMm/RG.launcher.pitch*Math.PI*2);
  h.spin(recorderControls.source,state.source*Math.PI/2);
  h.spin(recorderControls.timebase,state.timebaseDial*Math.PI/2);
  h.spin(recorderControls.cursor,state.cursorIndex*Math.PI/12);
  h.spin(volumeValve,state.extraOpen?Math.PI/2:0);
  h.spin(headKnob,state.headMm*Math.PI*2);
  latch.material=state.held?green:state.catchArmed?amber:m.black;
  opticalHead.position.y=45-state.distanceMm;
  opticalMount.position.y=opticalHead.position.y;
  opticalHead.rotation.x=state.pitchDeg*Math.PI/180;
  const cablePose=state.distanceMm+':'+state.pitchDeg;
  if(cablePose!==lastCablePose){
   const a=opticalHead.rotation.x,y=opticalHead.position.y;
   const points=[[-26,y-18*Math.cos(a),350-18*Math.sin(a)],
    [-26,y-40*Math.cos(a),350-40*Math.sin(a)],[-75,-155,280],
    [-75,-155,36],[109,-155,36],[109,-22,55]];
   opticalCable.geometry.dispose();
   opticalCable.geometry=new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),64,1.3,12,false);
   lastCablePose=cablePose;
  }
  columns.forEach((o,i)=>{
   const height=20+(i===0?-1:1)*state.headMm/2;
   o.scale.z=height/20;o.position.z=222+height/2;
  });
  for(const [tex,rows] of [[headReadout,[['h = '+state.headMm.toFixed(1)+' mm',90]]]]){
   if(tex){
    const c=tex.canvas.getContext('2d');c.fillStyle='#dae5d3';c.fillRect(0,0,768,336);
    c.fillStyle='#18342d';c.font='54px monospace';c.textAlign='center';c.textBaseline='middle';
    rows.forEach(([s,y])=>c.fillText(s,384,y));tex.texture.needsUpdate=true;
   }
  }
  const key=JSON.stringify([state.screen,state.t]);
  if(display && key!==lastDisplay) {
   const c=display.canvas.getContext('2d');
   c.fillStyle='#172624'; c.fillRect(0,0,1024,960);
   c.fillStyle='#e0e7d7'; c.textBaseline='middle'; c.textAlign='left';
   c.font='48px monospace';c.fillText(d.mode,32,52);
   c.font='42px monospace';c.fillText(d.source+'    '+d.timePerDivS.toFixed(3)+' s / DIV',32,119);
   c.font='58px monospace';c.fillText('CURSOR '+String(d.index).padStart(3)+'   '+
    (d.valid?d.timeS.toFixed(4)+' s':'NO SAMPLE'),32,210);
   c.fillStyle='#c3d459';c.fillText('CH1  '+(d.valid?d.u1V.toFixed(4)+' V':'----'),32,298);
   c.fillStyle='#6cdae0';c.fillText('CH2  '+(d.valid?d.u2V.toFixed(4)+' V':'----'),32,386);
   c.strokeStyle='#4a635a';c.lineWidth=1;
   for(let i=0;i<=10;i++){const x=32+i*96;c.beginPath();c.moveTo(x,461);c.lineTo(x,791);c.stroke();}
   for(let i=0;i<=4;i++){const y=461+i*82.5;c.beginPath();c.moveTo(32,y);c.lineTo(992,y);c.stroke();}
   plotTrace?.(c,32,461,960,330);
   const cursorX=32+d.index/240*960;c.strokeStyle='#eee8d0';c.beginPath();c.moveTo(cursorX,461);c.lineTo(cursorX,791);c.stroke();
   c.fillStyle='#e0e7d7';c.font='32px monospace';
   c.fillText('3.2768 V / DIV',32,843);
   c.fillText('SOURCE '+['GAS','ZERO','HEAD','5 Hz'][state.source],32,899);
   display.texture.needsUpdate=true; lastDisplay=key;
  }
  root.updateWorldMatrix(true,true);
 }
 function audit() {
  update();
  const gaps=contacts.map(([name,lower,upper])=>({contact:name,gap_mm:bounds(upper).min.z-bounds(lower).max.z}));
  const bb=bounds(ball), vb=bounds(vessel);
  const radial=(RG.tube.bore-(bb.max.x-bb.min.x))/2;
  const axial=Math.min(state.ballMm-BALL_LIMITS_MM.min,BALL_LIMITS_MM.max-state.ballMm);
  const travelGap=Math.min(bounds(nut).min.z-bounds(stopCollars[0]).max.z,
   bounds(stopCollars[1]).min.z-bounds(nut).max.z);
  const penetration=Math.max(0,-radial,-axial,-travelGap,...gaps.map(g=>-g.gap_mm));
  maxPenetration=Math.max(maxPenetration,penetration<1e-6?0:penetration);
  return {max_recorded_penetration:maxPenetration,contact_gaps:gaps,
   ball_wall_clearance_mm:radial,ball_retainer_clearance_mm:axial,launcher_stop_clearance_mm:travelGap,
   ball_pose_matches_state:Math.abs((bb.min.z+bb.max.z)/2-RG.tube.zero-state.ballMm)<1e-5,
   carriage_travel_valid:state.carriageMm>=RG.launcher.min && state.carriageMm<=RG.launcher.max,
   vessel_dimensions_match:Math.abs(vb.max.z-vb.min.z-r.height)<1e-5 && Math.abs(vb.max.x-vb.min.x-2*(r.radius+r.wall))<1e-5,
   optics_clearance_mm:45-opticalHead.position.y-28,
   manual_cursor_valid:state.cursorIndex>=0&&state.cursorIndex<RG.recorder.capacity,
   controls_registered:['displace','latch','arm','live','source','timebase','cursor','sync','head','plenum','optics'].every(id=>stage.targets.has(id)),
   scope:'Gas/sphere/contact dynamics, auxiliary volume, optical rail, water head and manually clocked raw ADC'
  };
 }
 const renderStage=stage.render;
 update();
 return {...stage,render(view=RUCHARDT_FRONT){update();renderStage(view);},audit};
}
