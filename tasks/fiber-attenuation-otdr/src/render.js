import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
export {meterView,launchView,pathView,calibrationView} from './geometry.js';

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,texture,panel}=stage,h=hardware(stage),L=layout(state);
 const cream=stage.mat('#e3e1ce',.12,.62),teal=stage.mat('#245f68',.55,.32);
 const orange=stage.mat('#d88332',.18,.47),gold=stage.mat('#b39050',.65,.27);
 const led=stage.mat('#374438',.1,.3),displays=[],knobs={};
 box(root,G.benchSize,G.benchCenter,m.bench);
 box(root,[1080,12,24],[600,284,-5],m.black);
 const label=(text,size,pos,color='#203b43')=>h.print(root,text,size,pos,color);
 function enclosure(spec,title,color=teal) {
  const [x,y]=spec.center,[w,d]=spec.size;
  h.housing(root,spec.size,spec.center,color,8);
  box(root,[w-6,d-6,1.6],[x,y,spec.top+.8],cream);
  label(title,[w-28,11],[x,y+d/2-19,spec.top+1.7]);
  for(let i=0;i<8;i++) box(root,[1,12,2],[x+w/2+.1,y-65+18*i,spec.top-25],m.ink);
 }
 if(state.variant==='bench') {
  enclosure(L.source,'850 nm • STABILIZED LAUNCH');
  enclosure(L.router,'REVERSIBLE CUTBACK PANEL',m.black);
  enclosure(L.meter,'OPTICAL POWER METER');
 } else {
  enclosure(L.housing,'FIBER LOSS  /  MATCHED PATH MODULE',m.black);
  for(const x of [449,770]) box(root,[2,325,.7],[x,0,132.1],m.metal);
  for(const x of [215,985]) h.cable(root,[[x,-120,135],[x,-146,165],[x,126,165],[x,145,135]],m.black,5);
  label('SOURCE / XY LAUNCH',[177,8],[343,164,132]);
  label('DETECTOR',[175,8],[872,164,132]);
 }
 function screen(pos,w,height,draw) {
  box(root,[w+8,height+8,4],[pos[0],pos[1],pos[2]-2],m.black);
  const tex=texture(1024,Math.round(1024*height/w),()=>{});
  const face=panel(root,[w,height],[pos[0],pos[1],pos[2]+.2],tex);
  if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw,last:null});
 }
 const text=(c,t,x,y,size,color='#173a33',align='left')=>{
  c.fillStyle=color;c.font=`${size}px ${size>70?'monospace':'sans-serif'}`;
  c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
 };
 function lcd(c) {
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle='#c4ddc2';c.fillRect(0,0,w,hh);
  c.strokeStyle='#7b9c83';c.lineWidth=3;c.strokeRect(7,7,w-14,hh-14);
  return [w,hh];
 }
 screen(L.sourceScreen,176,78,(c,d)=>{
  const [w,hh]=lcd(c);
  text(c,`LD ${d.wavelengthNm} nm`,w*.04,hh*.13,hh*.115);
  text(c,d.source?'ON':'OFF',w*.96,hh*.13,hh*.115,d.source?'#914000':'#173a33','right');
  text(c,`${d.driveDbm.toFixed(2)} dBm`,w*.50,hh*.40,hh*.23,'#173a33','center');
  text(c,`SET   /   XY RELAY ${G.alignmentReduction}:1`,w*.50,hh*.59,hh*.083,'#173a33','center');
  text(c,`X ${d.alignX.toFixed(3)} mm`,w*.05,hh*.76,hh*.105);
  text(c,`Y ${d.alignY.toFixed(3)} mm`,w*.05,hh*.91,hh*.105);
 });
 screen(L.meterScreen,state.variant==='bench'?204:182,122,(c,d)=>{
  const [w,hh]=lcd(c);
  text(c,`${d.wavelengthNm} nm  /  RAW`,w*.045,hh*.10,hh*.092);
  text(c,d.text,w*.73,hh*.34,hh*.285,'#173a33','right');
  text(c,'µW',w*.94,hh*.38,hh*.12,'#173a33','right');
  text(c,`RANGE ${d.range} µW`,w*.045,hh*.55,hh*.087);
  text(c,`${d.selector<0?'SHORT':d.selector>0?'LONG':'OFF'}  |  ${d.connected?'LINK IN':'UNPLUGGED'}`,w*.045,hh*.69,hh*.080);
  text(c,`S ${d.shortKm.toFixed(3)} km`,w*.045,hh*.83,hh*.09);
  text(c,`L ${d.longKm.toFixed(3)} km`,w*.955,hh*.83,hh*.09,'#173a33','right');
  text(c,`PORT L−S  ${d.portMismatchDb.toFixed(2)} dB`,w*.50,hh*.95,hh*.066,'#173a33','center');
 });
 for(const [id,r] of [['drive',18],['alignX',15],['alignY',15],['route',23]]) {
  const p=L.controls[id];
  cylinder(root,r+3,1.3,[p[0],p[1],p[2]-5.8],m.metal);
  knobs[id]=h.dialKnob(root,p,r);stage.register(id,knobs[id],['turn']);
 }
 for(const [id,title] of [['source','LASER'],['range','20 / 200 µW'],['connect','METER LINK']]) {
  const p=L.controls[id],g=new THREE.Group();g.position.set(...p);root.add(g);
  cylinder(g,12,1.5,[0,0,-3.8],m.metal);
  cylinder(g,9,5,[0,0,0],id==='source'?orange:teal);
  stage.register(id,g,['press']);
  label(title,[id==='range'?94:73,8],[p[0],p[1]-24,p[2]-3]);
 }
 const q=L.controls.source;cylinder(root,3.3,1.3,[q[0]+22,q[1],q[2]],led);
 label('LEVEL / 2 dB rev',[85,7],[L.controls.drive[0],L.controls.drive[1]-27,L.controls.drive[2]-3]);
 for(const id of ['alignX','alignY']) {
  const p=L.controls[id];label(id==='alignX'?'X / 0.20 mm rev':'Y / 0.20 mm rev',[82,7],[p[0],p[1]-25,p[2]-3]);
 }
 const p=L.controls.route;
 for(const [a,t] of [[150,'S'],[90,'OFF'],[30,'L']]) {
  const ang=a*Math.PI/180;
  label(t,[24,8],[p[0]+38*Math.cos(ang),p[1]+38*Math.sin(ang),p[2]-5]);
 }
 label('OUTPUT SELECT',[123,8],[p[0],p[1]-34,p[2]-5]);
 label('S ↔ L : DO NOT TOUCH LAUNCH',[287,9],[600,-231,1]);

 // Permanently matched launch splitter; only the downstream selector is moved.
 const fiber=stage.mat('#edac20',.06,.62),tips={};
 const panelTop=state.variant==='bench'?L.router.top:L.housing.top;
 function fiberPort(pos,title) {
  if(state.variant==='module') box(root,[17,21,5],[pos[0],pos[1],pos[2]+1],teal);
  const tip=h.terminal(root,pos,teal);
  label(title,[42,7],[pos[0],pos[1]+(title==='LAUNCH'?-18:17),pos[2]+.4]);return tip;
 }
 for(const [id,pos] of Object.entries(L.ports)) tips[id]=fiberPort(pos,{input:'IN',short:'S',long:'L',output:'OUT'}[id]);
 const sourcePort=state.variant==='bench'?[334,-10,120]:[422,37,132];
 const sourceTip=fiberPort(sourcePort,'LAUNCH');
 h.cable(root,[sourceTip,[sourceTip[0]+28,sourceTip[1]-4,sourceTip[2]+6],
  [tips.input[0]-15,tips.input[1]+22,tips.input[2]+8],tips.input],fiber,1.8);
 const split=state.variant==='bench'?[465,2,68]:[478,20,142];
 box(root,[32,26,13],split,m.black);
 label('1 : 2',[26,8],[split[0],split[1],split[2]+6.6],'#e7e8d2');
 h.cable(root,[tips.input,[tips.input[0]+10,tips.input[1]+5,tips.input[2]+4],
  [split[0]-23,split[1]-5,split[2]+5],[split[0]-16,split[1],split[2]]],fiber,1.6);
 for(let i=0;i<2;i++) {
  const p=L.coils[i],isLong=i===1;
  const r=state.variant==='bench'?(isLong?61:33):(isLong?55:46);
  const endpoint=[p[0]-r,p[1],p[2]];
  if(state.variant==='module') box(root,[9,12,9],endpoint,m.metal);
  const branchStart=[split[0]+16,split[1]+(isLong?-6:6),split[2]];
  const path=isLong?
   [branchStart,[split[0]+62,-11,panelTop+17],[p[0]-r-27,4,p[2]+10],endpoint]:
   [branchStart,[p[0]-r-18,p[1]+5,p[2]+10],endpoint];
  h.cable(root,path,fiber,1.6);
  const output=[p[0]+(isLong?10:0),p[1]-(state.variant==='bench'?r-3:(isLong?59:47)),p[2]];
  const to=tips[isLong?'long':'short'];
  h.cable(root,[output,[to[0]+18,to[1]+23,to[2]+12],[to[0],to[1]+10,to[2]+9],to],fiber,1.6);
 }
 label('MATCHED OUTPUT SWITCH',[147,7],[607,-53,panelTop+2]);
 const detectorPort=state.variant==='bench'?[886,-112,140]:[816,-111,132];
 const detectorTip=fiberPort(detectorPort,'DETECTOR');
 // Real removable FC plug on the common-meter link; the cable stays tethered.
 const linkP=L.controls.connect,plug=new THREE.Group();root.add(plug);
 cylinder(plug,5.5,8,[0,0,0],gold);
 cylinder(plug,7.5,9,[0,0,7],teal);
 for(let j=0;j<4;j++) cylinder(plug,7.8,.6,[0,0,4+j*2],m.metal);
 cylinder(plug,3.5,12,[0,0,18],fiber);
 stage.register('connect',plug,['press']);
 cylinder(root,4,1,[linkP[0],linkP[1],linkP[2]+2.7],m.ink);
 const parked=[linkP[0]-30,linkP[1]-15,linkP[2]+24];
 const seated=[linkP[0],linkP[1],linkP[2]+6];
 // Parking cradle is visibly separate from the socket. Its feet meet the panel.
 const forkHeight=parked[2]+7-(panelTop+1.6);
 for(const dx of [-9.5,9.5]) box(root,[3,9,forkHeight],
  [parked[0]+dx,parked[1],panelTop+1.6+forkHeight/2],m.black);
 box(root,[22,8,3],[parked[0],parked[1],parked[2]-5.5],m.black);
 h.cable(root,[tips.output,[tips.output[0]+15,tips.output[1]-25,tips.output[2]+6],
  [linkP[0]+26,linkP[1]+20,linkP[2]+12],[linkP[0]+8,linkP[1],linkP[2]]],fiber,1.8);
 const jumpers=[];
 for(const pose of [parked,seated]) {
  const start=[pose[0],pose[1],pose[2]+24];
  const high=Math.max(detectorTip[2],start[2])+17;
  const cable=h.cable(root,[start,[start[0]+33,linkP[1]-52,high-13],
   [detectorTip[0]-48,linkP[1]-56,high],[detectorTip[0]-12,detectorTip[1]-22,detectorTip[2]+20],detectorTip],fiber,2);
  jumpers.push(cable);
 }
 const routeLamps=[stage.mat('#30413b'),stage.mat('#30413b')];
 for(let i=0;i<2;i++) {
  const p=L.ports[i?'long':'short'];
  cylinder(root,3,1.5,[p[0]-15,p[1],p[2]+1.5],routeLamps[i]);
 }
 const renderOptics=stage.render;
 stage.render=view=>{
  const d=read();
  plug.position.set(...(d.connected?seated:parked));
  jumpers[0].visible=!d.connected;jumpers[1].visible=d.connected;
  routeLamps.forEach((mat,i)=>{
   const on=d.lightOn && d.selector===(i?1:-1);
   mat.color.set(on?'#8dec61':'#30413b');mat.emissive.set(on?'#2f6e12':'#000000');
  });
  renderOptics(view);
 };

 // Calibrated fiber packs. Thousands of turns are represented by a wound surface,
 // not by a shortened cable whose visible length is used in the calculation.
 const calibration=read();
 const cp=L.calibration,plateWidth=state.variant==='bench'?320:276;
 box(root,[plateWidth+3,54,1],[cp[0],cp[1],cp[2]-.6],m.metal);
 box(root,[plateWidth,51,.3],[cp[0],cp[1],cp[2]-.15],m.white);
 for(const dx of [-plateWidth/2+6,plateWidth/2-6]) stage.bolt(root,[cp[0]+dx,cp[1],cp[2]+.7],1.8);
 label('850 nm  •  GRADED INDEX 50/125 µm',[plateWidth-22,8],[cp[0],cp[1]+17,cp[2]+.1]);
 label(`S = ${calibration.shortKm.toFixed(3)} km     L = ${calibration.longKm.toFixed(3)} km`,[plateWidth-28,9],[cp[0],cp[1]+3,cp[2]+.1]);
 label(`COMMON ${calibration.commonLossDb.toFixed(2)} dB   /   ΔPORT ${calibration.portMismatchDb.toFixed(2)} dB`,[plateWidth-26,8],[cp[0],cp[1]-10,cp[2]+.1]);
 label('MATCH ±0.01 dB  •  LENGTH ±0.001 km',[plateWidth-24,6.5],[cp[0],cp[1]-21,cp[2]+.1]);
 for(let i=0;i<2;i++) {
  const p=L.coils[i],isLong=i===1,tag=isLong?'L':'S';
  const length=isLong?calibration.longKm:calibration.shortKm;
  if(state.variant==='bench') {
   const r=isLong?61:33,core=isLong?23:15,height=isLong?24:20;
   const bottom=p[2]-height/2,top=p[2]+height/2;
   cylinder(root,core,bottom-58,[p[0],p[1],(bottom+58)/2],m.black);
   cylinder(root,r,2.5,[p[0],p[1],bottom],m.black);
   cylinder(root,r-5,height-3,p,orange);
   for(let j=0;j<10;j++) stage.ring(root,r-5.2,r-4.5,.45,[p[0],p[1],bottom+2+j*(height-4)/10],gold,'z');
   for(let rr=core+2;rr<r-5;rr+=2.6) stage.ring(root,rr,rr+.65,.5,[p[0],p[1],top-1.1],gold,'z');
   cylinder(root,core,height+3,p,m.metal);
   stage.ring(root,r-5,r+1,2,[p[0],p[1],top+1],m.black,'z');
   for(const a of [0,2*Math.PI/3,4*Math.PI/3]) {
    const rr=(r+core)/2;
    const spoke=box(root,[r-core,6,2],[p[0]+rr*Math.cos(a),p[1]+rr*Math.sin(a),top+1],m.metal);
    spoke.rotation.z=a;
   }
   cylinder(root,core-4,2,[p[0],p[1],top+2],cream);
   label(tag,[16,13],[p[0],p[1],top+3.1]);
   label(`${tag}  ${length.toFixed(3)} km`,[98,9],[p[0],p[1]+r+13,58]);
  } else {
   const w=isLong?110:92,depth=isLong?118:94,hh=isLong?36:24;
   h.housing(root,[w,depth,hh],p,isLong?orange:teal,7);
   const top=p[2]+hh/2;
   box(root,[w-9,depth-9,1.4],[p[0],p[1],top+1],cream);
   label(isLong?'LONG FIBER':'SHORT REF',[w-17,10],[p[0],p[1]+29,top+1.9]);
   label(tag,[25,24],[p[0],p[1]+2,top+1.9]);
   label(`${length.toFixed(3)} km`,[w-17,12],[p[0],p[1]-24,top+1.9]);
   label('SEALED / 50:125',[w-20,6],[p[0],p[1]-depth/2+12,top+1.9]);
   for(const dx of [-w/2+15,w/2-15]) box(root,[10,13,5],[p[0]+dx,p[1]-depth/2-2,top-7],m.metal);
  }
 }

 function sync() {
  const d=read();
  h.spin(knobs.drive,Math.PI/2-2*Math.PI*d.driveDbm/G.drivePitchDb);
  h.spin(knobs.alignX,Math.PI/2-2*Math.PI*d.alignX/G.alignmentPitch);
  h.spin(knobs.alignY,Math.PI/2-2*Math.PI*d.alignY/G.alignmentPitch);
  h.spin(knobs.route,Math.PI/2-d.selector*Math.PI/3);
  led.color.set(d.source?'#8bec64':'#374438');led.emissive.set(d.source?'#2f771d':'#000000');
  const key=JSON.stringify(d);
  for(const screen of displays) if(screen.last!==key) {
   screen.draw(screen.tex.canvas.getContext('2d'),d);screen.tex.texture.needsUpdate=true;screen.last=key;
  }
 }
 const baseRender=stage.render;
 let maxPenetration=0,minKnobClearance=Infinity;
 function auditMotion() {
  for(const [id,knob] of Object.entries(knobs)) {
   // The stationary washer is 1.3 mm high, centered 5.8 mm below the shaft.
   const washerTop=L.controls[id][2]-5.8+.65;
   const movingBottom=new THREE.Box3().setFromObject(knob).min.z;
   const clearance=movingBottom-washerTop;
   minKnobClearance=Math.min(minKnobClearance,clearance);
   maxPenetration=Math.max(maxPenetration,-clearance,0);
  }
 }
 return {...stage,render(view){sync();baseRender(view);auditMotion();},audit(){
  return {units:'mm; optical power µW; fiber length km',variant:state.variant,
   max_recorded_penetration:maxPenetration,min_knob_clearance_mm:minKnobClearance,
   scope:'Measured rotating-knob bounding envelopes versus stationary washers. Fixed housing joints and intentional connector contacts excluded.'};
 }};
}
