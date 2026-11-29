import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}), h=hardware(stage), L=layout(state);
 const {root,box,cylinder,ring,texture,panel,materials:m}=stage;
 const compact=state.variant==='module';
 const teal=stage.mat(compact?'#23464f':'#205b70',.5,.32);
 const cream=stage.mat('#e4e1d2',.06,.62), gold=stage.mat('#c6a655',.7,.27);
 const red=stage.mat('#a33430',.1,.44), glass=stage.mat('#95c7ce',.08,.14);
 glass.transparent=true; glass.opacity=.44; glass.depthWrite=false;
 const blueGlass=stage.mat('#92c0ce',.04,.22);
 const lamp=stage.mat('#293b35',.08,.35), recordLamp=stage.mat('#473127',.05,.4);
 const print=(text,size,pos,color='#273a40',parent=root)=>h.print(parent,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1100,12,25],[590,339,-8],m.black);
 for(const x of [65,1115]) box(root,[24,595,8],[x,20,-32],m.black);
 h.housing(root,L.console.size,L.console.center,teal,10);
 const top=L.console.top;
 box(root,[L.console.size[0]-8,L.console.size[1]-8,2],[L.console.center[0],0,top+1],cream);
 print(compact?'BD-12C  /  INTEGRATED DIFFUSION MICROSCOPE':'BD-12  /  MICROSCOPY TRACKER',
  [compact?450:395,9],[compact?665:790,191,top+2.2]);
 for(let j=0;j<10;j++) box(root,[1,8,3],[L.console.center[0]+L.console.size[0]/2+.3,-30+j*13,top-27],m.ink);

 const [sx,sy]=L.scope, z=L.stageZ;
 if(!compact) {
  h.housing(root,[248,252,36],[sx,sy+5,24],teal,16);
  box(root,[100,78,252],[sx,sy+103,168],cream);
  box(root,[112,151,36],[sx,sy+57,285],cream);
  for(const dx of [-39,39]) box(root,[4,50,208],[sx+dx,sy+62,170],m.metal);
  cylinder(root,29,88,[sx,sy,253],cream);
  ring(root,27,31,8,[sx,sy,293],m.metal,'z');
  h.housing(root,[73,71,48],[sx,sy,325],m.black,6);
  print('CMOS 512²',[56,8],[sx,sy,350.2],'#cedde0');
  cylinder(root,41,12,[sx,sy,z+57],m.black);
  h.cable(root,[[sx+30,sy+24,330],[sx+100,sy+70,347],[460,130,235],[546,138,80],[554,110,67]],m.rubber,3.4);
  print('MOTOR Z  •  40×',[91,9],[sx,sy+20,43.2]);
 } else {
  // An integrated open bridge / camera cartridge, not a recoloured stand.
  for(const dx of [-86,86]) {
   cylinder(root,8,177,[sx+dx,sy+42,211.5],m.steel);
   cylinder(root,14,8,[sx+dx,sy+42,123],m.black);
  }
  h.housing(root,[213,92,18],[sx,sy+31,301],teal,6);
  h.housing(root,[83,77,63],[sx,sy,263],m.black,7);
  cylinder(root,23,36,[sx,sy,z+61],teal);
  print('IMAGING CARTRIDGE',[174,9],[sx,sy+31,311.2],'#e0efea');
  h.cable(root,[[sx+35,sy+15,279],[452,99,273],[468,120,184],[466,113,121]],m.rubber,2.8);
  print('SEALED FLOW CELL',[194,8],[sx,sy+104,top+2.3]);
 }
 // Fixed objective; motorized stage travels only ±8 µm in Z.
 cylinder(root,14,35,[sx,sy,z+34],m.metal);
 cylinder(root,15,5,[sx,sy,z+32],gold);
 cylinder(root,8,13,[sx,sy,z+10.5],m.black);
 cylinder(root,5.5,1,[sx,sy,z+4],blueGlass);
 print('40×',[20,7],[sx,sy-14.1,z+37],'#182930');
 if(!compact) {
  cylinder(root,24,32,[sx,sy,116],m.black);
  cylinder(root,23,15,[sx,sy,74],cream);
  cylinder(root,19,2,[sx,sy,82],blueGlass);
 } else {
  cylinder(root,24,20,[sx,sy,129],m.black);
  cylinder(root,19,2,[sx,sy,140],blueGlass);
 }
 const stageGroup=new THREE.Group(); stageGroup.position.set(sx,sy,z); root.add(stageGroup);
 for(const dx of [-105,105]) box(stageGroup,[20,97,12],[dx,0,-6],m.black);
 for(const dy of [-40,40]) box(stageGroup,[212,17,12],[0,dy,-6],m.black);
 ring(stageGroup,20,27,3,[0,0,-2],m.metal,'z');
 for(const dx of [-98,98]) for(const dy of [-38,38]) stage.bolt(stageGroup,[dx,dy,.8],2.6);
 for(const dy of [-33,33]) cylinder(stageGroup,2,220,[0,dy,2],m.steel,'x');
 const carrier=new THREE.Group(); stageGroup.add(carrier);
 for(const dy of [-28,28]) box(carrier,[145,4,4],[0,dy,2],m.metal);
 for(const dx of [-72,0,72]) box(carrier,[3,56,4],[dx,0,2],m.metal);
 for(const dx of [-36,36]) box(carrier,[64,49,1],[dx,0,1.6],glass);
 const chromeTicks=Array.from({length:5},(_,i)=>
  box(carrier,[.0008,.06,.001],[-36-.027+i*G.micrometerDivisionUm*.001,0,2.1005],m.ink));
 const cellWidth=2*G.chamberHalfWidthUm*.001;
 box(carrier,[cellWidth+.04,cellWidth+.04,.025],[36,0,2.1125],glass);
 box(carrier,[cellWidth,cellWidth,.010],[36,0,2.13],blueGlass);
 for(const sign of [-1,1]) {
  box(carrier,[.02,cellWidth+.04,.010],[36+sign*(cellWidth/2+.01),0,2.13],glass);
  box(carrier,[cellWidth,.02,.010],[36,sign*(cellWidth/2+.01),2.13],glass);
 }
 box(carrier,[24,20,.17],[36,0,2.22],glass);
 print('0.01 mm',[52,5],[-36,-19,2.16],'#283b46',carrier);
 print('COLLOID',[47,5],[36,-19,2.32],'#283b46',carrier);
 print('±8 µm  Z',[62,6],[sx+80,sy-40,z+1],'#d5e2df');

 // A permanent, readable calibration plate; these are standards, not unknowns.
 const platePos=compact?[340,-50,top+2.3]:[288,-168,8.1];
 const plateSize=compact?[254,66]:[268,106];
 box(root,[plateSize[0]+5,plateSize[1]+5,3],[platePos[0],platePos[1],platePos[2]-1.7],m.black);
 const plaque=texture(1024,400,c=>{
  c.fillStyle='#dde4db'; c.fillRect(0,0,1024,400); c.fillStyle='#1c414b';
  c.font='bold 42px sans-serif'; c.fillText('BM-1',28,58);
  c.font='34px monospace';
  ['10.00 µm/div','512 × 512 px   10.0 ms','384'].forEach((s,i)=>c.fillText(s,28,137+69*i));
 });
 panel(root,plateSize,platePos,plaque);

 const dialTexture=texture(512,512,c=>{
  c.clearRect(0,0,512,512); c.strokeStyle='#28434a'; c.fillStyle='#28434a';
  for(let i=0;i<50;i++) {
   const a=i*Math.PI*2/50-Math.PI/2, major=i%5===0;
   c.lineWidth=major?4:2; c.beginPath();
   c.moveTo(256+(major?204:219)*Math.cos(a),256+(major?204:219)*Math.sin(a));
   c.lineTo(256+241*Math.cos(a),256+241*Math.sin(a)); c.stroke();
  }
 });
 const knobs={};
 const knobLabels={
  focus:['Z', ''],
  cursorA:['CURSOR A',`${G.cursor.pitch} px/rev`], cursorB:['CURSOR B',`${G.cursor.pitch} px/rev`],
  interval:['Δt FRAME',`${G.interval.pitch.toFixed(2)} s/rev`],
  frame:['REVIEW',`${G.frame.pitch} frames/rev`], lag:['LAG n',`${G.lag.pitch} step/rev`]
 };
 for(const [id,[title,pitch]] of Object.entries(knobLabels)) {
  const p=L.controls[id];
  const ticks=panel(root,[45,45],[p[0],p[1],top+2.3],dialTexture);
  if(ticks) { ticks.material.transparent=true; ticks.castShadow=false; ticks.userData.ignoreRay=true; }
  ring(root,14,16,3,[p[0],p[1],top+3.5],m.metal,'z');
  knobs[id]=h.dialKnob(root,p,14); stage.register(id,knobs[id],['turn']);
  print(title,[compact?83:65,7],[p[0],p[1]+30,top+2.4]);
  print(pitch,[compact?85:67,6.5],[p[0],p[1]-31,top+2.4]);
 }
 for(const [id,title,color] of [['power','POWER',m.black],['slide','CAL / SAMPLE',teal],['record','REC / HOLD',red],['clear','CLEAR',m.black]]) {
  const p=L.controls[id];
  cylinder(root,11,2,[p[0],p[1],top+3],m.metal);
  cylinder(root,3,4,[p[0],p[1],top+5],m.black);
  const cap=cylinder(root,8.5,5,p,color); stage.register(id,cap,['press']);
  print(title,[92,7],[p[0],p[1]-15,top+2.3]);
 }
 cylinder(root,3,1,[L.controls.power[0]+19,-184,top+3],lamp);
 cylinder(root,3,1,[L.controls.record[0]+19,-184,top+3],recordLamp);
 const {size:[w,ht],center:p}=L.screen;
 box(root,[w+11,ht+11,5],[p[0],p[1],p[2]-3.2],m.black);
 box(root,[w+3,ht+3,.8],[p[0],p[1],p[2]-.8],m.metal);
 const lcd=texture(1280,800,()=>{});
 const screen=panel(root,[w,ht],p,lcd); if(screen)screen.castShadow=false;
 let last='', maxPenetration=0;
 function sync() {
  for(const [id,k] of Object.entries(knobs)) h.spin(k,-2*Math.PI*state.winding[id]+Math.PI/2);
  stageGroup.position.z=z+state.focusUm*.001;
  carrier.position.x=state.slide==='calibration'?36:-36;
  lamp.color.set(state.power?'#71d1ab':'#293b35'); lamp.emissive.set(state.power?'#174b38':'#000000');
  recordLamp.color.set(state.recording?'#ff7952':'#473127'); recordLamp.emissive.set(state.recording?'#632619':'#000000');
  const display=read(), key=JSON.stringify(display);
  if(display.image.kind==='calibration') {
   const xs=display.image.ticks, mmPerPx=G.calibrationUm/(xs[4]-xs[0])*.001;
   chromeTicks.forEach((mark,i)=>{
    const y0=i===0||i===4?83:237;
    mark.position.x=-36+(xs[i]-256)*mmPerPx;
    mark.position.y=((y0+389)/2-256)*mmPerPx;
    mark.scale.y=(389-y0)*mmPerPx/.06;
   });
  }
  if(lcd && key!==last) { drawScreen(lcd.canvas.getContext('2d'),display); lcd.texture.needsUpdate=true; last=key; }
  for(const k of Object.values(knobs)) maxPenetration=Math.max(maxPenetration,top+5-(k.position.z-3.5),0);
  maxPenetration=Math.max(maxPenetration,Math.abs(carrier.position.x)+72.5-115,0);
 }
 const baseRender=stage.render;
 sync();
 return {...stage,
  render(view){sync();baseRender(view);},
  opticalPixels(){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
   const context=canvas.getContext('2d');
   drawOpticalField(context,read(),0,0,512);
   return context.getImageData(0,0,512,512);
  },
  audit(){return {max_recorded_penetration:maxPenetration,
   objective_clearance_mm:1.195-state.focusUm*.001,
   scope:'mm: rotating encoder envelopes vs mounting rings; translated slide cassette vs 230 mm rail. Optical lens/coverglass clearance. Fixed enclosure joints, button stems and slide retainers are intentional contacts.'};}
 };
}

function drawScreen(c,r) {
 c.fillStyle=r.power?'#071c25':'#16282c'; c.fillRect(0,0,1280,800);
 const text=(s,x,y,size=26,color='#d5ece5',align='left',bold=false)=>{
  c.fillStyle=color; c.font=`${bold?'bold ':''}${size}px ${bold?'sans-serif':'monospace'}`;
  c.textAlign=align; c.textBaseline='alphabetic'; c.fillText(s,x,y);
 };
 if(!r.power) {
  text('BD-12  ·  BROWNIAN IMAGING',640,340,48,'#617977','center',true);
  text('POWER OFF',640,420,32,'#617977','center');
  text('512 × 512 px  /  10 ms shutter  /  298.15 K',640,482,25,'#617977','center'); return;
 }
 const cal=r.slide==='calibration', muted='#88afa9', cyan='#66e3d5', orange='#ffd078';
 c.fillStyle='#164750'; c.fillRect(0,0,1280,65);
 text(cal?'MICROSCOPE  /  CAL':'MICROSCOPE  /  COLLOID',28,45,33,'#e3f8ee','left',true);
 text(cal?'LIVE':`${r.recording?'REC':r.frameCount?'HOLD':'LIVE'}  ${String(r.frameCount).padStart(3,'0')}/384`,1248,44,30,r.recording?'#ffb38c':cyan,'right');
 text(`Z ${r.focusUm>=0?'+':''}${r.focusUm.toFixed(2)} µm`,28,106,27);
 text(`Δt ${r.intervalS.toFixed(3)} s   e ${r.exposureS.toFixed(3)} s`,1248,106,27,'#d5ece5','right');
 text('NATIVE 512 × 512 px   x →   y ↓',32,147,23,muted);
 c.fillStyle='#314e51'; c.fillRect(28,163,568,568);
 drawOpticalField(c,r,32,167,560);
 const divider=y=>{c.fillStyle='#34565c';c.fillRect(650,y,600,2);};
 if(cal) {
  text('STAGE MICROMETER',652,184,31,cyan,'left',true);
  text('10.00 µm/div',652,223,25); divider(242);
  text('CURSOR A',652,284,27,cyan);
  text(r.cursorA.toFixed(1)+' px',1245,337,53,cyan,'right');
  
  text('CURSOR B',652,434,27,orange);
  text(r.cursorB.toFixed(1)+' px',1245,487,53,orange,'right');
   divider(551);
  
 } else {
  text(`FRAME ${String(r.frame).padStart(3,'0')}`,652,220,34,cyan);
  text(`t = ${r.timeS.toFixed(3)} s`,652,275,32);
  text(`Δt = ${r.intervalS.toFixed(3)} s`,652,340,28);
  text('512 × 512 px',652,420,26);

 }
 c.fillStyle='#12343e';c.fillRect(0,749,1280,51);

}

function drawOpticalField(c,r,x0,y0,width) {
 const im=r.image, sigma=im.sigmaPx;
 c.save(); c.translate(x0,y0); c.scale(width/512,width/512);
 c.beginPath();c.rect(0,0,512,512);c.clip();
 const field=c.createRadialGradient(240,245,10,256,256,380);
 field.addColorStop(0,'#edf1db');field.addColorStop(.65,'#dce4d1');field.addColorStop(1,'#bfcabb');
 c.fillStyle=field;c.fillRect(0,0,512,512);
 // Mild stationary flat-field texture, not an artificial Brownian trajectory.
 c.fillStyle='rgba(60,77,68,.035)';
 for(let y=3;y<512;y+=7)for(let x=2;x<512;x+=11) c.fillRect(x+(y%5),y,1,1);
 c.font='16px monospace';c.textBaseline='alphabetic';c.fillStyle='#586f68';
 for(const x of [0,128,256,384,511]) {
  c.textAlign=x===0?'left':x===511?'right':'center';c.fillText(String(x),x,18);
  c.strokeStyle='#779086';c.lineWidth=.6;c.beginPath();c.moveTo(x,23);c.lineTo(x,28);c.stroke();
 }
 if(im.kind==='calibration') {
  im.ticks.forEach((cx,i)=>{
   const y=i===0||i===4?83:237;
   // Conserved integrated line contrast under defocus; the same Gaussian
   // profile drives the 8-bit optical-density readout in world.read().
   for(let px=Math.floor(cx-5*sigma);px<=Math.ceil(cx+5*sigma);px++) {
    const alpha=Math.min(.96,220*1.25/sigma/243*Math.exp(-.5*((px+.5-cx)/sigma)**2));
    c.fillStyle=`rgba(9,22,18,${alpha})`;c.fillRect(px,y,1,389-y);
   }
   c.fillStyle='#233d33';c.textAlign='center';c.font='25px monospace';c.fillText(String(i),cx,427);
  });
  c.strokeStyle='#718476';c.lineWidth=1;c.beginPath();c.moveTo(im.ticks[0]-15,389);c.lineTo(im.ticks[4]+15,389);c.stroke();
  c.strokeStyle='rgba(0,137,157,.65)';c.lineWidth=.8;c.beginPath();c.moveTo(8,170);c.lineTo(504,170);c.stroke();
  c.fillStyle='#187784';c.font='14px monospace';c.textAlign='left';
  for(const [x,label,color] of [[r.cursorA,'A','#008b9f'],[r.cursorB,'B','#bc6421']]) {
   c.strokeStyle=color;c.lineWidth=1.2;c.setLineDash([5,3]);c.beginPath();c.moveTo(x,46);c.lineTo(x,403);c.stroke();c.setLineDash([]);
   c.beginPath();c.moveTo(x-6,164);c.lineTo(x-6,176);c.moveTo(x+6,164);c.lineTo(x+6,176);c.stroke();
   c.fillStyle=color;c.font='bold 23px sans-serif';c.textAlign='center';c.fillText(label,x,46);
  }
  c.strokeStyle='#3e6057';c.lineWidth=1;c.beginPath();
  c.moveTo(r.cursorA,446);c.lineTo(r.cursorA,455);c.lineTo(r.cursorB,455);c.lineTo(r.cursorB,446);c.stroke();
  c.fillStyle='#28473c';c.textAlign='center';c.font='19px monospace';c.fillText('EACH DIVISION = 10.00 µm',256,489);
 } else {
  for(const p of im.spots) if(p) {
   const alpha=Math.min(.96,.94*(1.25/sigma)**2), radius=4.5*sigma;
   const spot=c.createRadialGradient(...p,0,...p,radius);
   spot.addColorStop(0,`rgba(18,34,24,${alpha})`);
   spot.addColorStop(.28,`rgba(26,43,32,${alpha*.78})`);
   spot.addColorStop(.5,`rgba(51,71,54,${alpha*.16})`);
   spot.addColorStop(.68,`rgba(255,255,228,${alpha*.62})`);
   spot.addColorStop(1,'rgba(235,246,216,0)');
   c.fillStyle=spot;c.fillRect(p[0]-radius,p[1]-radius,2*radius,2*radius);
  }

 }
 c.restore();
}
