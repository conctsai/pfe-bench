import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,TIME_MS,VOLTS,geometryAudit} from './design-geometry.js';
import {buildTube} from './design-tube.js';
import {buildRail} from './design-rail.js';

export function makeDesignRenderer(canvas,s,renderSize,readDisplay) {
 const st=createStage(canvas,{renderSize:renderSize??[2560,1440]});
 const {root,box,cylinder,texture,panel,materials:m,register}=st,h=hardware(st);
 const tube=s.instrument.design==='tube-echo';
 const colors={navy:st.mat('#28485c',.35,.45),cream:st.mat('#e5e4d9',.08,.72),
  tube:st.mat('#366c82',.45,.35),brass:st.mat('#ac8650',.6,.38),red:st.mat('#ab4940'),mic:st.mat('#3b4245')};
 st.scene.children.find(o=>o.isDirectionalLight)?.target.position.set(0,0,70);
 box(root,[1420,960,24],[0,-75,-12],m.bench);
 box(root,[1400,14,29],[0,383,-5],m.black);
 for(const x of [-635,635])box(root,[30,645,10],[x,22,-29],m.black);
 function label(text,w,p,color='#273e4b',height=11){h.print(root,text,[w,height],p,color);}
 function enclosure(x,y,w,d,top,title) {
  h.housing(root,[w,d,top-6],[x,y,(top+6)/2],colors.navy,8);
  box(root,[w-4,d-4,2],[x,y,top+1],colors.cream);
  
 }
 enclosure(115,150,660,310,110,tube?'SINGLE-CHANNEL TRANSIENT RECORDER':'DUAL-CHANNEL PULSE TRANSIT RECORDER');
 enclosure(-439,151,210,236,90,tube?'SPRING SNAP CONTROLLER':'ISOLATED PULSE DRIVER');
 const knobs={},buttons=[];
 function knob(id,p,title,rate,r=13) {
  cylinder(root,r+7,1,[p[0],p[1],112.8],m.metal);
  // The pulse driver's smaller enclosure uses the same real shaft geometry.
  if(p[2]<110)root.children.at(-1).position.z=92.8;
  const k=h.dialKnob(root,p,r);register(id,k,['turn']);knobs[id]=k;
  const z=p[2]<110?92.3:112.3;
  
  
 }
 function button(id,p,w,d,text) {
  const base=new THREE.Group();base.position.set(...p);root.add(base);
  box(base,[w+5,d+5,3],[0,0,-2.4],m.black);
  const cap=new THREE.Group();base.add(cap);
  box(cap,[w,d,5],[0,0,0],id==='fire'?colors.red:colors.navy);
  const tex=texture(640,200,()=>{});panel(cap,[w-2,d-2],[0,0,2.6],tex);
  register(id,base,['press']);buttons.push({id,cap,tex,text});
  return base;
 }
 knob('timebase',[353,243,117.3],'TIME / DIV','detents: ms / div');
 knob('gain',[353,155,117.3],tube?'CH1 V / DIV':'CH2 V / DIV','12-bit ADC');
 knob('cursorA',[-112,56,117.3],'CURSOR A','1 div / revolution');
 knob('cursorB',[0,56,117.3],'CURSOR B','1 div / revolution');
 button('arm',[144,57,115.5],87,26,'ARM / SINGLE');
 button('power',[-494,tube?104:79,95.5],40,23,'POWER');
 button('fire',[-418,tube?104:79,95.5],82,tube?36:28,tube?'SNAP':'PULSE');
 const source=texture(1000,390,()=>{}),sourceY=tube?189:212,sourceH=tube?67:54;
 box(root,[178,sourceH+5,3],[-439,sourceY,94],m.black);
 panel(root,[173,sourceH],[-439,sourceY,95.6],source);
 if(!tube)knob('level',[-439,151,97.3],'DRIVE LEVEL','0.20 V / revolution',11);
 // Separate physical input ports. The echo instrument has just one microphone.
 const ports=tube?[[-164,25,'MIC 1']]:[[-164,25,'CH1 / TX REF'],[290,25,'CH2 / RX']];
 for(const [x,y,text]of ports) {
  cylinder(root,6,5,[x,y,115],m.metal);
  cylinder(root,3.6,5,[x,y,119],m.rubber);
  label(text,100,[x,y-18,112.3],undefined,8);
 }
 const screen=texture(1800,760,()=>{});
 box(root,[462,172,4],[53,195,114.1],m.black);
 panel(root,[450,160],[53,195,116.2],screen);
 const apparatus=tube?buildTube(st,h,s,colors):buildRail(st,h,s,colors,readDisplay);

 function drawScreen(c,r) {
  const W=1800,H=760;c.fillStyle='#101f2b';c.fillRect(0,0,W,H);
  c.textAlign='left';c.textBaseline='middle';c.fillStyle='#e8eee8';c.font='bold 33px sans-serif';
  c.fillText(tube?'CH1':'CH1 / CH2',35,36);
  c.textAlign='right';c.fillStyle=r.scopeStatus==='HOLD'?'#9ce5b5':'#ffdc86';c.fillText(r.scopeStatus,W-38,36);
  c.textAlign='left';c.fillStyle='#b5c9d6';c.font='27px monospace';
  c.fillText(r.timebaseMs.toFixed(2)+' ms/div   '+(tube?'CH1 ':'CH2 ')+r.voltsPerDiv.toFixed(2)+' V/div',35,82);
  c.textAlign='right';
  const left=83,right=1745,top=137,bottom=611,gw=right-left,gh=bottom-top;
  c.strokeStyle='#345362';c.lineWidth=1.5;
  for(let j=0;j<=10;j++){const x=left+gw*j/10;c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();}
  for(let j=0;j<=8;j++){const y=top+gh*j/8;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();}
  c.fillStyle='#8da8b8';c.font='23px monospace';c.textAlign='center';
  for(let j=0;j<=10;j+=2)c.fillText(((j-1)*r.timebaseMs).toFixed(r.timebaseMs<1?1:0),left+gw*j/10,634);
  c.textAlign='right';c.fillText('ms',1786,651);
  const Y=v=>top+gh*(4-v)/8;
  c.save();c.beginPath();c.rect(left,top,gw,gh);c.clip();
  function wave(ch,color,offset,scale) {
   c.strokeStyle=color;c.lineWidth=2.8;c.beginPath();
   r.samples.forEach((p,j)=>{const x=left+(p[0]/r.timebaseMs+1)/10*gw,y=Y(offset+p[ch]/scale);if(j===0)c.moveTo(x,y);else c.lineTo(x,y);});c.stroke();
  }
  if(tube)wave(1,'#f7d181',-2,r.voltsPerDiv);
  else {wave(1,'#f7d181',2,1);wave(2,'#85e6de',-2,r.voltsPerDiv);}
  for(const [id,color]of [['cursorA','#eea5df'],['cursorB','#d7e7f0']]) {
   const x=left+(s.knobs[id]+1)/10*gw;c.strokeStyle=color;c.lineWidth=2;c.setLineDash([9,7]);
   c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();c.setLineDash([]);
   c.fillStyle=color;c.font='bold 27px sans-serif';c.textAlign='center';c.fillText(id==='cursorA'?'A':'B',x,top+22);
  }
  if(!r.samples.length) {
   c.textAlign='center';c.fillStyle='#b5c9d6';c.font='34px sans-serif';
   c.fillText('---',(left+right)/2,360);
  }
  c.restore();c.textAlign='left';c.font='bold 34px monospace';
  const digits=tube?3:4;c.fillStyle='#eea5df';c.fillText('A '+r.cursorA_ms.toFixed(digits)+' ms',36,687);
  c.fillStyle='#d7e7f0';c.fillText('B '+r.cursorB_ms.toFixed(digits)+' ms',582,687);
  c.fillStyle='#a5ecc4';
  c.fillStyle=r.clipped?'#ff9785':'#829fab';c.font='23px sans-serif';
  c.fillText(r.clipped?'OVERLOAD':'',36,739);
 }
 function update() {
  apparatus.update();const r=readDisplay();
  for(const [id,k]of Object.entries(knobs))h.spin(k,(id==='gain'||id==='timebase'?s.knobs[id]/8:s.knobs[id])*Math.PI*2);
  for(const b of buttons) {
   const age=s.time-(s.buttonTimes[b.id]??-100);b.cap.position.z=age<.09?-Math.exp(-age/.025):0;
   if(b.tex){const c=b.tex.canvas.getContext('2d');c.fillStyle=b.id==='power'?(s.on?'#286754':'#364751'):b.id==='fire'?'#93443c':'#2f5262';c.fillRect(0,0,640,200);c.fillStyle='#f4efdf';c.font='bold 77px sans-serif';c.textAlign='center';c.textBaseline='middle';b.tex.texture.needsUpdate=true;}
  }
  if(source) {
   const c=source.canvas.getContext('2d');c.fillStyle='#182e3a';c.fillRect(0,0,1000,390);c.textAlign='center';c.textBaseline='middle';
   c.fillStyle=s.on?'#aedfd0':'#81949e';c.font='bold 47px sans-serif';
   c.fillStyle='#eae8cb';c.font='43px monospace';c.fillText(tube?'4 mm spring stroke':r.level.toFixed(2)+' V  /  40 kHz',500,137);
   c.fillStyle=s.sourceLamp?'#ffd386':'#839eac';c.font='42px sans-serif';
   c.fillStyle='#9bb7c5';c.font='30px sans-serif';source.texture.needsUpdate=true;
  }
  if(screen){drawScreen(screen.canvas.getContext('2d'),r);screen.texture.needsUpdate=true;}
 }
 return {render(view){update();st.render(view);},hit:st.hit,focus:st.focus,controlPoint:st.controlPoint,
  audit:()=>geometryAudit(s),destroy:st.destroy};
}
