import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,spectrumView,controlsView,sourceView,calibrationView} from './geometry.js';
import {BALMER} from './physics.js';
import {windowTransmission} from './window.js';
export {spectrumView,controlsView,sourceView,calibrationView};

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}), h=hardware(stage);
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage;
 const L=layoutFor(state), compact=state.variant==='module';
 const teal=stage.mat('#244e59',.38,.38), cream=stage.mat('#e4dfce',.12,.6);
 const orange=stage.mat('#bd6632',.25,.43), blue=stage.mat('#486c9d',.3,.4);
 const lamp=stage.mat('#24392d',.1,.32);
 box(root,[1100,655,26],[555,-10,-13],m.bench);
 box(root,[1090,12,23],[555,311,-4],m.black);
 const label=(text,size,pos,color='#253b43')=>h.print(root,text,size,pos,color);
 function enclosure(p,size,title,color) {
  h.housing(root,size,[p[0],p[1],p[2]-size[2]/2],color,9);
  box(root,[size[0]-7,size[1]-7,2],[p[0],p[1],p[2]+1],cream);
  label(title,[size[0]-50,8],[p[0],p[1]+size[1]/2-7,p[2]+2.4]);
  for(const dx of [-size[0]/2+12,size[0]/2-12])
   for(const dy of [-size[1]/2+12,size[1]/2-12])
    stage.bolt(root,[p[0]+dx,p[1]+dy,p[2]+2.4],2.2);
  for(let i=0;i<8;i++)box(root,[1,8,2],
   [p[0]+size[0]/2+.2,p[1]-36+i*10,p[2]-20],m.ink);
 }
 if(compact)enclosure(L.console,L.consoleSize,'HD-1024 / MODULE     •     ISOTOPE SPECTROMETER',teal);
 else {
  enclosure(L.source,L.sourceSize,'DUAL DISCHARGE SOURCE',orange);
  enclosure(L.optics,L.opticsSize,'1200 L/mm  •  ECHELLETTE SPECTROGRAPH',teal);
  enclosure(L.console,L.consoleSize,'HD-1024 / BENCH     •     GATED ARRAY PHOTOMETER',teal);
  h.cable(root,[[300,90,92],[328,69,85],[334,24,89],[349,35,99]],m.rubber,4);
  h.cable(root,[[714,50,89],[787,36,60],[894,-23,38],[927,-38,71]],m.rubber,4);
 }
 // Two actual sealed capillary lamps, with ceramic saddles and HV guard rails.
 const glowMaterials=[];
 const [tx,ty,tz]=L.tube, spacing=compact?36:60, half=compact?42:48;
 const faceZ=compact?L.console[2]+2:L.source[2]+2;
 for(const [j,name] of ['Ne','H+D'].entries()) {
  const x=tx+(j-.5)*spacing;
  const envelope=stage.mat(j?'#cdb3d7':'#e4c0a4',.1,.17);
  envelope.transparent=true;envelope.opacity=.36;envelope.depthWrite=false;
  const gas=stage.mat(j?'#63404d':'#65452d',0,.5);glowMaterials.push({gas,j});
  cylinder(root,4,half*2-18,[x,ty,tz],envelope,'y');
  cylinder(root,1.45,half*2-16,[x,ty,tz],gas,'y');
  for(const sign of [-1,1]) {
   const yy=ty+sign*half;
   box(root,[19,22,tz-9-faceZ],[x,yy,faceZ+(tz-9-faceZ)/2],m.white);
   cylinder(root,9,23,[x,yy,tz],envelope,'y');
   cylinder(root,6.5,8,[x,yy+sign*12,tz],m.metal,'y');
   cylinder(root,2,15,[x,yy,tz],m.steel,'y');
  }
  label(name,[34,9],[x,ty-half-30,faceZ+.2]);
 }
 const guardWidth=compact?82:142, guardHalf=half+23, guardTop=tz+25;
 for(const dx of [-guardWidth/2,guardWidth/2]) {
  for(const dy of [-guardHalf,guardHalf])
   cylinder(root,2.3,guardTop-faceZ,[tx+dx,ty+dy,(guardTop+faceZ)/2],m.black);
  cylinder(root,2.3,guardHalf*2,[tx+dx,ty,guardTop],m.black,'y');
 }
 for(const sign of [-1,1])
  cylinder(root,2.3,guardWidth,[tx,ty+sign*guardHalf,guardTop],m.black,'x');
 const terminalY=compact?-24:26;
 for(const [j,color] of [orange,m.black].entries()) {
  const end=h.terminal(root,[tx+(j-.5)*27,terminalY,faceZ],color);
  h.cable(root,[end,[end[0],terminalY+15,tz-6],
   [tx+(j-.5)*spacing,ty-half-18,tz],
   [tx+(j-.5)*spacing,ty-half-12,tz]],color,1.4);
 }
 label('HV  •  SEALED LAMPS',[compact?98:151,7],
  [tx,compact?-49:12,faceZ+.3],'#984826');
 if(compact) {
  // The compact form has a sealed optical cartridge and a keyed fibre input.
  cylinder(root,14,42,[405,127,137],m.black,'y');
  const ferrule=ring(root,6,10,8,[405,102,137],m.metal,'z');
  ferrule.rotation.x=Math.PI/2;
  h.cable(root,[[361,126,145],[376,144,150],[406,156,143],[405,151,137]],m.rubber,3.5);
  for(let j=0;j<6;j++)box(root,[29,2,3],[861,98+j*12,119],m.black);
  label('SEALED OPTICAL CARTRIDGE',[290,7],[656,81,117.2]);
 } else {
  // Raised inspection tray: entrance collimator, ruled grating and CCD head.
  box(root,[252,68,3],[579,47,134],m.black);
  for(const dy of [-33,33])box(root,[252,2,13],[579,47+dy,141],m.black);
  for(const dx of [-125,125])box(root,[2,64,13],[579+dx,47,141],m.black);
  for(const x of [482,626]) {
   cylinder(root,11,34,[x,47,148],m.black,'x');
   ring(root,8,11.5,3,[x-18,47,148],m.metal,'x');
   const lens=stage.mat('#648b9e',.6,.19);
   cylinder(root,8,1,[x-19,47,148],lens,'x');
  }
  cylinder(root,22,4,[554,47,138],m.metal);
  const ruled=texture(256,256,c=>{
   c.fillStyle='#8c9f9f';c.fillRect(0,0,256,256);
   for(let i=0;i<128;i++){c.strokeStyle=i%2?'#adc5c3':'#526973';c.beginPath();c.moveTo(i*2,0);c.lineTo(i*2,256);c.stroke();}
  });
  box(root,[28,31,8],[554,47,144],m.black);
  const grating=panel(root,[25,28],[554,47,148.1],ruled);
  if(grating)grating.rotation.z=-.3;
  box(root,[22,28,14],[685,47,143],m.metal);
  const arrayWidth=G.channels*G.pixelPitchUm/1000;
  box(root,[arrayWidth,1.5,.7],[685,47,150.5],m.ink);
  const cover=stage.mat('#a8b9bc',.1,.18);
  cover.transparent=true;cover.opacity=.35;cover.depthWrite=false;
  for(const dx of [-4.85,4.85])box(root,[.3,3.6,1.3],[685+dx,47,150.65],m.metal);
  for(const dy of [-1.65,1.65])box(root,[10,.3,1.3],[685,47+dy,150.65],m.metal);
  box(root,[10,3.5,.3],[685,47,151.45],cover);
  const film=texture(1024,128,c=>{
   c.clearRect(0,0,1024,128);
   c.fillStyle='rgba(180,203,205,.3)';c.fillRect(0,0,1024,128);
   for(let x=0;x<1024;x++) {
    const absorption=1-windowTransmission(x);
    c.fillStyle='rgba(78,58,41,'+absorption.toFixed(5)+')';c.fillRect(x,0,1,128);
   }
  });
  const coated=panel(root,[arrayWidth,1.5],[685,47,151.64],film);
  if(coated){coated.material.transparent=true;coated.castShadow=false;}
  label('SLIT  →  FOLDED OPTICS  →  8 µm CCD',[239,7],[579,3,132.2]);
 }
 // Engraved constants are public; neither composition nor the answer is printed.
 const [px,py,pz]=L.plate;
 box(root,[336,102,1],[px,py,pz-.6],m.metal);
 const plate=texture(1200,360,c=>{
  c.fillStyle='#e5e3ca';c.fillRect(0,0,1200,360);c.fillStyle='#263d43';
  c.textAlign='center';c.textBaseline='middle';c.font='bold 31px sans-serif';
  c.fillText('CENTRAL LITTROW m=1  /  STANDARD AIR',600,28);
  c.font='36px monospace';c.fillText('Ne I   653.2882  |  659.8953 nm',600,77);
  c.font='30px monospace';c.fillText('D '+BALMER.D.toFixed(4)+'  |  H '+BALMER.H.toFixed(4)+' nm',600,123);
  c.font='27px sans-serif';c.fillText('10–120 µm SLIT     0.1–5.0 s EXPOSURE     0→1023 px',600,167);
  c.font='25px sans-serif';
  c.fillText(G.pixelPitchUm+' µm CCD   SLIT ×'+G.slitImageMagnification.toFixed(2)+
   '   SERIAL RC '+(G.serialTimeConstantS*1000).toFixed(3)+' ms   READ '+(G.readoutSeconds*1000).toFixed(0)+' ms',600,211);
  c.fillText('LN CONVERTER   SCALE '+G.logScaleCount+' ADC ct   KNEE '+G.logKneeCount+' lin.ct',600,255);
  c.font='24px sans-serif';c.fillText('Ne SOURCE CONT. 655.8–656.6 nm   FLATNESS ±0.5%',600,299);
 });
 panel(root,[332,98],[px,py,pz+.7],plate);
 const knobs=[];
 function dial(id,title,unit,value,spec) {
  const p=L.controls[id],r=id==='slit'?17:19;
  cylinder(root,r+4,1,[p[0],p[1],p[2]-4.5],m.metal);
  const tex=texture(256,256,c=>{
   c.clearRect(0,0,256,256);c.strokeStyle='#253b43';c.fillStyle='#253b43';
   for(let i=0;i<40;i++) {
    const a=i/40*2*Math.PI-Math.PI/2,major=i%10===0;
    c.lineWidth=major?3:1.5;c.beginPath();
    c.moveTo(128+(major?98:105)*Math.cos(a),128+(major?98:105)*Math.sin(a));
    c.lineTo(128+118*Math.cos(a),128+118*Math.sin(a));c.stroke();
   }
  });
  const scale=panel(root,[2*r+18,2*r+18],[p[0],p[1],p[2]-3.7],tex);
  if(scale){scale.material.transparent=true;scale.castShadow=false;scale.userData.ignoreRay=true;}
  const k=h.dialKnob(root,p,r);stage.register(id,k,['turn']);
  knobs.push({k,p,value,spec});
  label(title,[68,8],[p[0],p[1]-33,p[2]-3.7]);
  label(unit,[83,6],[p[0],p[1]-43,p[2]-3.7]);
 }
 dial('slit','SLIT','10 µm / rev',()=>state.slitUm,G.slit);
 dial('exposure','EXPOSURE','0.5 s / rev',()=>state.exposureS,G.exposure);
 dial('left','L  CURSOR','40 px / rev',()=>state.left,G.cursor);
 dial('right','R  CURSOR','40 px / rev',()=>state.right,G.cursor);
 function button(id,text,color=m.black) {
  const p=L.controls[id];
  cylinder(root,11,3,[p[0],p[1],p[2]-3],m.metal);
  const cap=cylinder(root,8.5,4,p,color);stage.register(id,cap,['press']);
  label(text,[48,7],[p[0],p[1]-22,p[2]-3.7]);return cap;
 }
 button('power','POWER');button('source','SELECT',orange);
 button('acquire','EXPOSE',orange);button('gate','BKG',blue);button('zoom','ZOOM');
 const pwr=L.controls.power;
 cylinder(root,3,1,[pwr[0]+17,pwr[1],pwr[2]-2.5],lamp);
 const [sx,sy,sz]=L.screen,[sw,sh]=L.screenSize;
 box(root,[sw+8,sh+8,4],[sx,sy,sz],m.black);
 const screen=texture(1600,402,()=>{});
 const glass=panel(root,[sw,sh],[sx,sy,sz+2.1],screen);
 if(glass){glass.castShadow=false;glass.receiveShadow=false;}

 function drawScreen(c,d) {
  c.fillStyle='#101f29';c.fillRect(0,0,1600,402);
  c.textAlign='left';c.textBaseline='middle';c.fillStyle='#a4c3cb';
  c.font='24px monospace';c.fillText('HD-1024 / '+state.variant.toUpperCase()+' / LN + RC',22,25);
  c.fillStyle=d.overload?'#ff725d':'#9ff0d4';
  c.fillText(d.source+' | '+d.status+(d.frame?' #'+d.frame.serial:'')+(d.overload?' SATURATED':''),1015,25);
  c.fillStyle='#e3e9dd';c.font='25px monospace';
  c.fillText('SET   '+d.slitUm+' µm    '+d.exposureS.toFixed(1)+' s',22,62);
  c.fillStyle='#a4c3cb';c.font='22px monospace';
  c.fillText(d.frame?'FRAME '+d.frame.source+' / '+d.frame.slitUm+' µm / '+d.frame.exposureS.toFixed(1)+' s':'16-bit ADC  •  1 ct resolution',630,62);
  if(!d.power){c.font='42px monospace';c.fillText('POWER OFF',585,222);return;}
  const [lo,hi]=d.plot,x=87,y=108,w=928,hh=209;
  const data=state.frame;
  let max=100;
  if(data)for(let i=lo;i<=hi;i++)max=Math.max(max,data[i]);
  const tick=max<=200?50:max<=2000?500:1000;
  const ymax=Math.ceil(max/tick)*tick;
  const X=i=>x+(i-lo)/(hi-lo)*w,Y=v=>y+hh-v/ymax*hh;
  c.strokeStyle='#2e4652';c.lineWidth=1;c.fillStyle='#a4c3cb';c.font='20px monospace';
  for(let j=0;j<3;j++) {
   const yy=y+hh*j/2;c.beginPath();c.moveTo(x,yy);c.lineTo(x+w,yy);c.stroke();
   c.textAlign='right';c.fillText(String(Math.round(ymax*(1-j/2))),x-9,yy);
  }
  c.textAlign='left';c.fillText('ct/px',x,89);
  for(let j=0;j<=4;j++) {
   const px=x+w*j/4;c.beginPath();c.moveTo(px,y);c.lineTo(px,y+hh);c.stroke();
   c.textAlign='center';c.fillText(String(Math.round(lo+(hi-lo)*j/4)),px,y+hh+22);
  }
  c.fillText('CHANNEL / px',x+w/2,368);c.textAlign='left';
  const a=Math.max(lo,Math.min(d.left,d.right)-.5),b=Math.min(hi,Math.max(d.left,d.right)+.5);
  if(b>=a){c.fillStyle='#244b52';c.fillRect(X(a),y,Math.max(1,X(b)-X(a)),hh);}
  if(ymax>=G.adcMax) {
   c.setLineDash([9,6]);c.strokeStyle='#ff725d';c.lineWidth=1;
   c.beginPath();c.moveTo(x,Y(G.adcMax));c.lineTo(x+w,Y(G.adcMax));c.stroke();c.setLineDash([]);
   c.fillStyle='#ff9a8a';c.font='18px monospace';c.fillText('ADC 65535 ct',x+8,y+22);
  }
  if(data) {
   // A selected source does not recolour an older held exposure.
   c.strokeStyle=d.frame?.source==='Ne'?'#ffba76':d.frame?.source==='dark'?'#b2c8d9':'#ff797b';
   c.lineWidth=2.4;c.beginPath();
   for(let i=lo;i<=hi;i++){if(i===lo)c.moveTo(X(i),Y(data[i]));else c.lineTo(X(i),Y(data[i]));}
   c.stroke();
   c.setLineDash([8,7]);c.strokeStyle='#81b6aa';c.lineWidth=1;
   c.beginPath();c.moveTo(x,Y(d.baseline));c.lineTo(x+w,Y(d.baseline));c.stroke();c.setLineDash([]);
  } else {c.fillStyle='#a4c3cb';c.font='25px monospace';c.fillText('NO ACQUIRED FRAME',x+245,y+100);}
  const cursors=d.left===d.right?[[d.left,'L/R']]:[[d.left,'L'],[d.right,'R']];
  for(const [v,tag] of cursors)if(v>=lo&&v<=hi) {
   c.strokeStyle='#b4f9ef';c.beginPath();c.moveTo(X(v),y);c.lineTo(X(v),y+hh);c.stroke();
   c.fillStyle='#b4f9ef';c.font='21px monospace';c.fillText(tag,X(v)+5,y+14);
  }
  const g=d.gate,tx=1070;
  c.fillStyle='#c7e6dc';c.font='26px monospace';
  const rows=[`L ${d.left}   R ${d.right}`,`N${g?.n??'—'}  AVG ${g?.mean?.toFixed(2)??'—'} ct/px`,
   `B ${d.baseline.toFixed(2)} ct/px`,`Σ ${g?.raw??'—'} ct`,
   `NET ${g?.net??'—'} ct`,`μ ${g?.centroid?.toFixed(2)??'—'} px`];
  rows.forEach((t,i)=>{c.fillStyle=i===4?'#fff3a8':'#c7e6dc';c.fillText(t,tx,110+37*i);});
  c.font='21px monospace';c.fillText(`L/R ${g?.leftCount??'—'}/${g?.rightCount??'—'} ct`,tx,334);
  c.font='22px monospace';c.fillStyle=d.baselineSet?'#8eddb8':'#ffba76';
  c.fillText((d.baselineSet?'BKG STORED':'BKG NOT SET')+
   (g?(g.clipped?' | GATE CLIP':' | GATE CLEAR'):''),tx,375);
  c.fillStyle='#a4c3cb';c.font='18px monospace';c.fillText(d.zoom?'DETAIL 128 px':'FULL 1024 px',22,380);
 }
 let key='',maxPenetration=0;
 function sync() {
  knobs.forEach(({k,p,value,spec})=>{
   h.spin(k,Math.PI/2-2*Math.PI*value()/spec.pitch);
   maxPenetration=Math.max(maxPenetration,(p[2]-4)-(k.position.z-3.5),0);
  });
  const brightness=state.power?1-Math.exp(-state.lampSeconds/2):0;
  glowMaterials.forEach(({gas,j})=>{
   gas.color.set(brightness>.1?(j?'#fc689c':'#ff9a54'):(j?'#63404d':'#65452d'));
   gas.emissive.set(j?'#fb275b':'#ff6617');gas.emissiveIntensity=1.5*brightness;
  });
  lamp.color.set(state.power?'#74d99b':'#24392d');
  lamp.emissive.set(state.power?'#165d32':'#000000');
  const d=read(),next=JSON.stringify(d);
  if(screen&&next!==key){drawScreen(screen.canvas.getContext('2d'),d);screen.texture.needsUpdate=true;key=next;}
 }
 const baseRender=stage.render;
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  scope:'mm: rotating knob lower envelope versus fixed collar top; 0.5 mm clearance. Fixed joints and electrical button contacts excluded.',
  detector_pixels:G.channels,adc_range:[0,G.adcMax],slit_travel_um:[G.slit.min,G.slit.max]
 };}};
}
