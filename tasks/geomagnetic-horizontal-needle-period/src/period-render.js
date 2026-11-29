import {createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {P,periodClearances} from './period-geometry.js';
import {periodReading} from './period-physics.js';
import {buildPeriodApparatus} from './period-apparatus.js';

const close=(target,zoom,vertical=82,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const periodCoilView=()=>close(P.coilCenter,2.1,37,32);
export const periodCoilStandardView=()=>close([367,-9,58],6,25,-24);
export const periodNeedleView=()=>close([405,75,215],4.2,76,0);
export const periodTimerView=()=>close([805,124,115],5.2,84);
export const periodCurrentView=()=>close([805,-14,115],4.2,84);
export const periodControlsView=()=>close([407,-82,41],3.6,82);
const signed=(v,n)=>(v<0?'-':'+')+Math.abs(v).toFixed(n);

export function makePeriodRenderer(canvas,state,renderSize,read=()=>periodReading(state)){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const jade=stage.mat('#32645b',.4,.45),white=stage.mat('#f0f2ee',.08,.7);
 const red=stage.mat('#b84136',.2,.5),blue=stage.mat('#296aa5',.3,.4),green=stage.mat('#317950',.2,.5);
 const updates=[],displays=[],label=(text,size,pos)=>h.print(root,text,size,pos,'#23434b');
 box(root,P.table.size,P.table.center,m.bench);box(root,[1040,14,32],[580,348,-9],m.black);
 for(const spec of [P.base,P.console]){
  h.housing(root,spec.size,spec.center,jade,9);
  const z=spec.center[2]+spec.size[2]/2;
  box(root,[spec.size[0]-5,spec.size[1]-5,1.2],[spec.center[0],spec.center[1],z+.6],white);
  for(const x of [-1,1])for(const y of [-1,1])stage.bolt(root,
   [spec.center[0]+x*(spec.size[0]/2-13),spec.center[1]+y*(spec.size[1]/2-13),z+1.5]);
 }
 function display(pos,w,hh,draw,key){
  box(root,[w+8,hh+7,4],pos,m.black);
  const tex=texture(1600,Math.round(1600*hh/w),()=>{});
  const face=panel(root,[w,hh],[pos[0],pos[1],pos[2]+2.5],tex);
  if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw,key,last:null});
 }
 function screen(c,title,value,footer){
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle='#d8e6d4';c.fillRect(0,0,w,hh);c.fillStyle='#173a30';c.textBaseline='middle';
  c.textAlign='left';c.font=`600 ${hh*.15}px sans-serif`;c.fillText(title,w*.03,hh*.15,w*.94);
  c.textAlign='right';c.font=`600 ${hh*.44}px monospace`;c.fillText(value,w*.97,hh*.49,w*.94);
  c.textAlign='left';c.font=`${hh*.14}px sans-serif`;c.fillText(footer,w*.03,hh*.87,w*.94);
 }
 display(P.timerFace,270,66,(c,r)=>{
  const w=c.canvas.width,hh=c.canvas.height,l=w*.055,rr=w*.975,top=hh*.19,bottom=hh*.77;
  c.fillStyle='#182622';c.fillRect(0,0,w,hh);c.textBaseline='middle';c.textAlign='left';
  c.fillStyle='#e0ece3';c.font=`${hh*.105}px monospace`;
  c.fillText(`${r.scope.channel?'REF 1 Hz':'PSD'} ${r.scope.mode.toUpperCase()} | X ${r.scope.timebaseS.toFixed(1)} s/div | Y ${r.scope.voltsPerDiv} V/div | Z ${signed(r.scope.offsetV,2)} V`,w*.025,hh*.075,w*.95);
  c.strokeStyle='#51645a';c.lineWidth=1;
  for(let i=0;i<=10;i++){const x=l+(rr-l)*i/10;c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();}
  for(let i=0;i<=8;i++){const y=top+(bottom-top)*i/8;c.beginPath();c.moveTo(l,y);c.lineTo(rr,y);c.stroke();}
  const halfRange=4*r.scope.voltsPerDiv;
  const y=v=>bottom-(v-r.scope.offsetV+halfRange)/(2*halfRange)*(bottom-top);
  c.save();c.beginPath();c.rect(l,top,rr-l,bottom-top);c.clip();
  c.strokeStyle='#a3e9aa';c.lineWidth=2;c.beginPath();let connected=false;
  state.scope.samples.forEach((v,i)=>{
   if(v===null){connected=false;return;}
   const x=l+(rr-l)*i/P.scopeIntervals;
   connected?c.lineTo(x,y(v)):c.moveTo(x,y(v));connected=true;
  });c.stroke();c.restore();
  c.strokeStyle='#fff0a6';const x=l+(rr-l)*Math.round(state.cursorFraction*P.scopeIntervals)/P.scopeIntervals;
  c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();
  c.fillStyle='#fff0a6';c.font=`600 ${hh*.115}px monospace`;
  c.fillText(`X ${r.scope.cursorTimeS.toFixed(3)} s   Y ${r.scope.cursorV===null?'----':signed(r.scope.cursorV,3)} V`,w*.025,hh*.91,w*.95);
 },r=>[r.scope,state.scope.next]);
 display(P.currentFace,270,38,(c,r)=>screen(c,'AMMETER / '+['COIL','ZERO','0.1000 A','0.2000 A'][r.meterReference],
  signed(r.currentA,4)+' A',`${r.power?'ON':'OFF'} | ${r.polarity>0?'+':'-'} | COIL ${r.temperatureC.toFixed(1)} C | HEAD ${r.headTemperatureC.toFixed(1)} C`),
  r=>[r.currentA,r.meterReference,r.power,r.polarity,r.temperatureC,r.headTemperatureC]);
 display(P.angleFace,270,44,(c,r)=>screen(c,'PSD / '+['NEEDLE','-15.00 deg','0.00 deg',signed(r.referenceAngleDeg,2)+' deg'][r.opticalReference],
  r.opticalV===null?'NO SPOT':signed(r.opticalV,3)+' V',`AZ ${signed(r.azimuthDeg,1)} deg | ${r.damper?'DAMP':'FREE'}`),
  r=>[r.opticalV,r.opticalReference,r.referenceAngleDeg,r.azimuthDeg,r.damper]);
 display([405,-2,36.5],178,23,(c,r)=>screen(c,'d',`${r.separationMM.toFixed(1)} mm`,
  `ANCHOR ${signed(r.anchorDeg,1)} deg | JET ${r.pressurePa} Pa`),
  r=>[r.separationMM,r.anchorDeg,r.pressurePa]);
 function knob(id,r,title,pitch){
  const pos=P.controls[id],faceZ=pos[2]>100?109.3:35.3;
  const tex=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#36535b';c.fillStyle='#36535b';c.textAlign='center';c.textBaseline='middle';
   for(let i=0;i<50;i++){
    const a=i/50*2*Math.PI-Math.PI/2,rr=i%5?193:178;
    c.lineWidth=i%5?1.5:3;c.beginPath();c.moveTo(256+rr*Math.cos(a),256+rr*Math.sin(a));c.lineTo(256+211*Math.cos(a),256+211*Math.sin(a));c.stroke();
    if(i%5===0){c.font='25px sans-serif';c.fillText(String(i/5),256+235*Math.cos(a),256+235*Math.sin(a));}
   }
  });
  const face=panel(root,[r*3.15,r*3.15],[pos[0],pos[1],faceZ],tex);
  if(face){face.material.transparent=true;face.castShadow=false;face.userData.ignoreRay=true;}
  ring(root,r,r+2,2,[pos[0],pos[1],pos[2]-5],m.metal,'z');
  const k=h.dialKnob(root,pos,r);stage.register(id,k,['turn']);
  k.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  label(title,[r*4,6],[pos[0],pos[1]-r*1.85,faceZ]);
  label(pitch,[r*5,5],[pos[0],pos[1]-r*2.4,faceZ]);
  updates.push(()=>h.spin(k,Math.PI/2-2*Math.PI*state.winding[id]));
 }
 knob('current',18,'CURRENT','0.025 A/rev | 0-0.30 A');
 knob('azimuth',16,'AZIMUTH','4 deg/rev | +/-30 deg');
 knob('pressure',16,'JET','5 Pa/rev | 10-60 Pa');
 knob('spacing',16,'COIL d','2 mm/rev | 140-160 mm');
 knob('optical',15,'PSD SELECT','NEEDLE / -15 / 0 / ROT');
 knob('referenceAngle',13,'REF ANGLE','2 deg/rev');
 knob('meter',12,'I SELECT','COIL / 0 / .1 / .2');
 knob('channel',10,'CHANNEL','PSD / CLOCK');
 knob('timebase',10,'TIMEBASE','0.5 / 1 / 2 / 5 s/div');
 knob('cursor',10,'CURSOR','1 div/rev');
 knob('offset',8,'OFFSET','0.1 V/rev');
 knob('gain',8,'GAIN','0.25 / 0.5 / 1 V/div');
 function button(id,color,text,r=10){
  const pos=P.controls[id];ring(root,r,r+3,3,[pos[0],pos[1],pos[2]-2],m.metal,'z');
  const cap=cylinder(root,r-1,6,[pos[0],pos[1],pos[2]+2],color);
  stage.register(id,cap,['press']);label(text,[61,7],[pos[0],pos[1]-24,pos[2]-4.5]);return cap;
 }
 button('power',red,'OUTPUT');button('reverse',blue,'+ / -');button('arm',green,'TRIGGER',12);
 const dm=stage.mat('#be8a35',.2,.5);button('damper',dm,'DAMP / FREE');
 updates.push(()=>dm.color.set(state.damper?'#be8a35':'#359b6b'));
 const pump=button('pulse',green,'PULSE',12);
 updates.push(()=>{
  const u=(state.t-state.pulseStartS)/P.pulseDurationS;
  pump.position.z=P.controls.pulse[2]+2-(u>0&&u<1?2*Math.sin(Math.PI*u):0);
 });
 updates.push(buildPeriodApparatus(stage,state));
 const gaps=periodClearances();let maxPenetration=0;
 const shadowLights=stage.scene.children.filter(o=>o.castShadow&&o.shadow);
 shadowLights.forEach(o=>{o.shadow.autoUpdate=false;});
 let shadowKey=null;
 function sync(){
  for(const update of updates)update();
  const r=read(),u=(state.t-state.pulseStartS)/P.pulseDurationS;
  // Cursor/display changes do not move the shadow-casting apparatus.
  const geometryKey=JSON.stringify([state.azimuthDeg,state.needleAngleDeg,state.separationMM,
   state.opticalReference,state.referenceAngleDeg,state.damper,u>0&&u<1?Math.sin(Math.PI*u):0]);
  if(shadowKey!==geometryKey){shadowLights.forEach(o=>{o.shadow.needsUpdate=true;});shadowKey=geometryKey;}
  for(const d of displays){
   const key=JSON.stringify(d.key(r));
   if(d.last!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}
  }
  maxPenetration=Math.max(maxPenetration,0,...Object.values(gaps).map(x=>-x));
 }
 const render=stage.render;sync();
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,clearances_mm:{...gaps},
  scope:'Full rotation envelopes at minimum coil spacing; pivot, mirror, foil, vane, PSD, fork, nozzle, bridge and independent reference-carriage sweeps. Fixed joints, fasteners and fluid/electrical ports are intentional connections.'
 };}};
}
