import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {meterFraction} from './physics.js';

export function meterView(state) {
 return {
  ...FRONT, horizontal:0, vertical:3, zoom:2.75,
  target:[360,-70,state.variant === 'analog' ? 238 : 230]
 };
}
export function standardsView() {
 return {...FRONT,horizontal:0,vertical:5,zoom:3.1,target:[820,-73,186]};
}
export function coilView() {
 return {...FRONT,horizontal:20,vertical:38,zoom:3.5,target:[610,237,58]};
}

export function makeRenderer(canvas, state, renderSize) {
 const s=createStage(canvas,{renderSize});
 const h=hardware(s), m=s.materials, root=s.root;
 const {box,cylinder,mesh,texture,panel}=s;
 const navy=s.mat('#243e54',.42,.36);
 const enamel=s.mat('#d6ddd9',.18,.48);
 const dark=s.mat('#111e24',.15,.65);
 const brass=s.mat('#b79b5d',.7,.3);
 const red=s.mat('#a13b37',.15,.48);
 const green=s.mat('#74daba',.12,.36);
 const amber=s.mat('#dcaa50',.2,.4);
 const faceY=-67;
 const limit=G.meterLimitMV, sweep=G.analogHalfAngleDeg*Math.PI/180;
 const angle=v=>sweep*meterFraction(v);
 let maxPenetration=0;

 function label(text,w,height,x,y,z,color='#27343d') {
  return h.print(root,text,[w,height],[x,y,z],color,'y');
 }
 function frontTexture(w,h,draw,x,z,y=-69) {
  const t=texture(w,h,draw);
  if(t) panel(root,[w/4,h/4],[x,y,z],t,'y');
  return t;
 }
 function screw(x,z) { s.bolt(root,[x,-68.2,z],2.4,'y'); }
 function cabinet(x,w,title) {
  // The front plate is separate from the shell; all moving parts sit outside it.
  for(const xx of [x-w/2+27,x+w/2-27])
   for(const yy of [-32,93])
    cylinder(root,13,30,[xx,yy,15],m.rubber);
  box(root,[w,190,300],[x,30,180],navy);
  box(root,[w-14,2,286],[x,-66,180],enamel);
  box(root,[w-24,166,3],[x,30,331.5],m.black);
  for(const xx of [x-w/2+17,x+w/2-17])
   for(const zz of [47,313]) screw(xx,zz);
  for(let i=0;i<12;i++)
   box(root,[3,60,1],[x-w/2+40+i*7,64,333.5],m.ink);
  const titleZ=state.variant==='analog'&&x===360?139:309;
  label(title,w-55,12,x,-68.1,titleZ);
 }
 function bezel(x,z,w,height) {
  box(root,[w+8,3,height+8],[x,-69,z],m.black);
  box(root,[w,1,height],[x,-71,z],dark);
  for(const xx of [x-w/2-2,x+w/2+2])
   s.bolt(root,[xx,-71.2,z],1.4,'y');
 }
 function dynamicDisplay(x,z,w,height,draw) {
  bezel(x,z,w,height);
  const t=texture(1024,Math.round(1024*height/w),draw);
  if(t) panel(root,[w-3,height-3],[x,-71.6,z],t,'y');
  return t;
 }
 function paint(t,draw) {
  if(!t)return;
  draw(t.canvas.getContext('2d'),t.canvas);
  t.texture.needsUpdate=true;
 }
 function blank(c,cv,bg) {
  c.fillStyle=bg;c.fillRect(0,0,cv.width,cv.height);
  c.textAlign='center';c.textBaseline='middle';
 }
 function drumDraw(text) {
  return (c,cv)=>{
   blank(c,cv,'#ede9da');
   const count=text.length, step=cv.width/(count+1);
   c.strokeStyle='#d0caba';c.lineWidth=2;
   for(let i=0;i<count;i++){
    const x=(i+1)*step;
    c.beginPath();c.moveTo(x-step*.48,0);
    c.lineTo(x-step*.48,cv.height);c.stroke();
   }
   const shade=c.createLinearGradient(0,0,0,cv.height);
   shade.addColorStop(0,'#777970');shade.addColorStop(.22,'#e4e0d2');
   shade.addColorStop(.5,'#fffcee');shade.addColorStop(.8,'#dedbce');
   shade.addColorStop(1,'#777970');
   c.fillStyle=shade;c.fillRect(0,0,cv.width,cv.height);
   c.font=`600 ${cv.height*.74}px monospace`;c.fillStyle='#202b2c';
   [...text].forEach((ch,i)=>c.fillText(ch,(i+1)*step,cv.height*.52));
   c.fillStyle='#263235';
   c.fillRect(0,0,cv.width,4);c.fillRect(0,cv.height-4,cv.width,4);
  };
 }

 // Bench and two independent, generously spaced instrument enclosures.
 box(root,[1100,580,24],[570,55,-12],m.bench);
 box(root,[1100,9,28],[570,-239,-14],m.black);
 cabinet(360,440,'SYNCHRONOUS NULL DETECTOR');
 cabinet(820,350,'MAXWELL–WIEN BRIDGE');
 label(`${G.sourceRmsV} V RMS     ${G.frequencyHz} Hz`,230,11,385,-68.2,47);

 // An opaque, sealed sample enclosure: winding geometry is never exposed.
 for(const xx of [545,675])
  cylinder(root,8,10,[xx,237,5],m.rubber);
 box(root,[170,100,90],[610,237,55],navy);
 box(root,[172,102,3],[610,237,101.5],m.black);
 h.print(root,'UNKNOWN COIL',[125,16],[610,237,103.2],'#e6e8de');
 for(const xx of [535,685])for(const yy of [197,277])
  s.bolt(root,[xx,yy,103.6],2);
 const coilA=h.terminal(root,[570,209,104.5],red);
 const coilB=h.terminal(root,[650,209,104.5],m.black);
 const a=h.terminal(root,[465,88,334.5],red);
 const b=h.terminal(root,[510,88,334.5],m.black);
 const c=h.terminal(root,[765,88,334.5],red);
 const d=h.terminal(root,[925,88,334.5],m.black);
 h.print(root,'DETECTOR',[100,12],[488,48,334.1]);
 h.print(root,'BRIDGE PORTS',[150,12],[845,48,334.1]);
 // Each lead has its own rear routing lane, clear of the controls.
 h.cable(root,[a,[465,120,386],[580,160,390],[720,160,389],c],red,2.2);
 h.cable(root,[b,[510,112,368],[610,138,371],[870,138,370],d],m.rubber,2.2);
 const ca=h.terminal(root,[690,70,334.5],brass);
 const cb=h.terminal(root,[720,70,334.5],m.black);
 h.cable(root,[ca,[690,175,365],[552,190,280],[550,201,145],coilA],amber,2);
 h.cable(root,[cb,[735,181,350],[677,230,265],[671,223,145],coilB],m.rubber,2);

 // Native bridge topology, without equilibrium formulae or task instructions.
 frontTexture(1240,340,(ctx,cv)=>{
  blank(ctx,cv,'#d6ddd9');
  ctx.strokeStyle='#344953';ctx.fillStyle='#263943';ctx.lineWidth=4;
  const line=(x,y,X,Y)=>{
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
  };
  const text=(t,x,y,size=28)=>{
   ctx.font=`${size}px sans-serif`;ctx.fillText(t,x,y);
  };
  const top=[620,28],left=[265,162],right=[975,162],bottom=[620,295];
  for(const p of [left,right]){line(...top,...p);line(...p,...bottom);}
  line(...left,...right);
  ctx.fillStyle='#d6ddd9';ctx.fillRect(555,132,130,60);
  ctx.strokeRect(575,140,90,45);ctx.fillStyle='#263943';text('D',620,164);
  const tag=(t,x,y,w)=>{
   ctx.fillStyle='#d6ddd9';ctx.fillRect(x-w/2,y-23,w,46);
   ctx.fillStyle='#263943';text(t,x,y);
  };
  tag('Zx',420,86,68);
  tag(`R3  ${G.r3} Ω`,835,85,210);
  tag(`R2  ${G.r2} Ω`,406,239,230);
  tag('R4 ∥ C',841,239,164);
  line(620,28,1110,28);line(1110,28,1110,295);line(1110,295,620,295);
  ctx.fillStyle='#d6ddd9';ctx.beginPath();ctx.arc(1110,162,31,0,Math.PI*2);
  ctx.fill();ctx.stroke();ctx.fillStyle='#263943';text('~',1110,162,42);
  for(const [x,y] of [top,left,right,bottom]){
   ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();
  }
 },820,260);

 const rDisplay=dynamicDisplay(740,186,136,31,drumDraw(''));
 const cDisplay=dynamicDisplay(900,186,136,31,drumDraw(''));
 label('R4 / Ω',112,12,740,-68.2,214);
 label('C / µF',112,12,900,-68.2,214);
 const knobs=[];
 for(const [id,x,pitch,min,max,unit] of [
  ['r4',740,G.r4Pitch,G.r4Min,G.r4Max,'Ω'],
  ['cap',900,G.capPitch,G.capMin,G.capMax,'µF']
 ]) {
  // stage.ring has no y mode; rotate its z geometry explicitly.
  const collar=s.ring(root,7,32,2,[x,-69,112],m.metal,'z');
  collar.geometry.rotateX(Math.PI/2);
  cylinder(root,5,10,[x,-72,112],m.steel,'y');
  const k=s.knob(root,[x,-81,112],25,'y');
  s.register(id,k,['turn']);knobs.push({id,x,k});
  label(`${pitch} ${unit}/rev`,125,10,x,-68.2,69);
  label(`${min.toFixed(id==='cap'?2:0)}–${max.toFixed(id==='cap'?2:0)} ${unit}`,
   137,9,x,-68.2,51);
  for(let j=0;j<40;j++){
   const theta=j*Math.PI/20;
   const tick=box(root,[j%5===0?1.1:.6,.4,j%5===0?5:2.5],
    [x+36*Math.sin(theta),-68.8,112+36*Math.cos(theta)],m.ink);
   tick.rotation.y=theta;
  }
 }

 // Power is the only press target; labels and lamps are not registered.
 cylinder(root,13,3,[207,-69,87],m.metal,'y');
 const power=cylinder(root,9,9,[207,-76,87],m.black,'y');
 s.register('power',power,['press']);
 label('POWER',70,10,207,-68.2,62);
 const lampMat=s.mat('#203b31',.1,.4);
 cylinder(root,4,2,[249,-69,87],m.metal,'y');
 cylinder(root,2.8,2,[249,-71,87],lampMat,'y');

 const needles=[], digital=[];
 function analogMeter(x,channel) {
  const pivotZ=199, radius=76, w=188, height=162, centerZ=237;
  bezel(x,centerZ,w,height);
  frontTexture(w*4,height*4,(ctx,cv)=>{
   blank(ctx,cv,'#f3efdf');
   // Draw in physical millimetres; this exact transfer also positions the needle.
   ctx.scale(4,4);
   const ox=w/2, oy=height/2+centerZ-pivotZ;
   ctx.strokeStyle='#283a41';ctx.fillStyle='#283a41';
   const tick=(v,major)=>{
    const t=angle(v), r=radius;
    ctx.lineWidth=major?.65:.32;
    ctx.beginPath();
    ctx.moveTo(ox+(r-2)*Math.sin(t),oy-(r-2)*Math.cos(t));
    ctx.lineTo(ox+(r-(major?7:4))*Math.sin(t),oy-(r-(major?7:4))*Math.cos(t));
    ctx.stroke();
   };
   ctx.lineWidth=.5;ctx.beginPath();
   for(let i=0;i<=140;i++){
    const t=-sweep+2*sweep*i/140;
    const X=ox+radius*Math.sin(t),Y=oy-radius*Math.cos(t);
    i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);
   }ctx.stroke();
   for(let i=-9;i<=9;i++)tick(i/10,false);
   for(const v of [-200,-150,-75,-50,-10,-3,-2,2,3,10,50,75,150,200])tick(v,false);
   ctx.font='5.2px sans-serif';
   for(const v of [-250,-100,-25,-5,-1,0,1,5,25,100,250]){
    tick(v,true);const t=angle(v),r=radius+9;
    ctx.fillText(v>0?'+'+v:String(v),ox+r*Math.sin(t),oy-r*Math.cos(t));
   }
   ctx.font='bold 9px sans-serif';ctx.fillText(channel+' / mV',ox,15);
   ctx.font='5.1px sans-serif';ctx.fillText('SIGNED RMS • COMPRESSED SCALE',ox,145);
   ctx.fillText('NULL DIVISION 0.1 mV',ox,153);
  },x,centerZ,-71.7);
  const g=new THREE.Group();g.position.set(x,-74, pivotZ);root.add(g);
  box(g,[.75,.6,75],[0,0,36.5],red);
  cylinder(root,4.5,2,[x,-75.2,pivotZ],m.black,'y');
  needles.push({g,channel,x,pivotZ,radius});
 }
 if(state.variant==='analog'){
  analogMeter(257,'X');analogMeter(463,'Y');
  label('IN-PHASE',115,9,307,-68.2,99);
  label('QUADRATURE',120,9,463,-68.2,99);
 } else {
  for(const [channel,z] of [['X',260],['Y',177]]){
   const tex=dynamicDisplay(383,z,330,61,()=>{});
   digital.push({channel,tex});
  }
  label('X  IN-PHASE     Y  QUADRATURE',285,10,400,-68.2,116);
  label('SIGNED RMS · mV · ±250',265,10,401,-68.2,94);
 }

 let previous='';
 function sync() {
  for(const {id,k} of knobs)h.spin(k,-2*Math.PI*(state.winding?.[id]??0));
  lampMat.color.set(state.power?'#69dda4':'#203b31');
  lampMat.emissive.set(state.power?'#22653e':'#000000');
  for(const n of needles){
   const v=state.power?(n.channel==='X'?state.xMV:state.yMV):0;
   n.g.rotation.y=angle(v);
  }
  const signature=JSON.stringify([state.r4Ohm,state.capUF,state.power,state.xMV,state.yMV]);
  if(signature===previous)return;
  previous=signature;
  paint(rDisplay,drumDraw(state.r4Ohm.toFixed(0).padStart(4,'0')));
  paint(cDisplay,drumDraw(state.capUF.toFixed(3)));
  for(const {channel,tex} of digital){
   const value=channel==='X'?state.xMV:state.yMV;
   paint(tex,(ctx,cv)=>{
    blank(ctx,cv,'#102626');
    ctx.textAlign='left';ctx.font=`${cv.height*.25}px sans-serif`;
    ctx.fillStyle=state.power?'#a1c8ba':'#38574e';
    ctx.fillText(channel,25,cv.height*.35);
    ctx.textAlign='right';ctx.font=`${cv.height*.64}px monospace`;
    ctx.fillStyle=state.power?'#c0f1cb':'#29433b';
    const v=Math.abs(value)<.05?0:value;
    const text=!state.power?'— — —':Math.abs(v)>limit?
     (v<0?'− OVER':'+ OVER'):(v>=0?'+':'−')+Math.abs(v).toFixed(1);
    ctx.fillText(text,cv.width-120,cv.height*.54);
    ctx.font=`${cv.height*.23}px sans-serif`;
    ctx.fillText('mV',cv.width-20,cv.height*.68);
   });
  }
 }
 function audit() {
  // Clearance checks for moving envelopes only. Fixed fasteners, shafts and
  // captive hubs are intentional mechanical joints, not collision candidates.
  const clearances=[(900-740)-2*26.5,75.5-67,112-26.5-37];
  for(const n of needles){
   const a=n.g.rotation.y;
   const tipX=75*Math.sin(a),tipZ=n.pivotZ+75*Math.cos(a);
   clearances.push(94-Math.abs(tipX)-.75,318-tipZ,tipZ-156,73.7-71.7);
  }
  maxPenetration=Math.max(maxPenetration,...clearances.map(v=>Math.max(0,-v)));
  return {
   max_recorded_penetration:maxPenetration,
   scope:'mm; knob swept envelopes versus panel and each other; detector needles versus dial and window. Fixed joints and cable-terminal attachments excluded.'
  };
 }
 sync();audit();
 return {
  ...s,
  render(view){sync();audit();s.render(view);},
  audit
 };
}
