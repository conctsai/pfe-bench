import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,bounds,radians,trackPoint,jackHeight} from './geometry.js';
const pose=(target,zoom,vertical=55,horizontal=0)=>({target,zoom,vertical,horizontal});
export const timerView=s=>{const L=layout(s.variant);return pose([L.timer[0],L.timer[1],L.timer[2]+L.timerSize[2]/2+2],3.5,68);};
export const angleView=s=>{const L=layout(s.variant);return pose([L.pivot[0]-64,L.pivot[1]-90,L.pivot[2]+54],4.4,8);};
export const trackView=s=>pose(trackPoint(s.variant,s.angleDeg,layout(s.variant).length/2,0,12),1.55,46,4);
export const blockView=s=>pose(trackPoint(s.variant,s.angleDeg,s.sMm,-10,24),4.4,40,4);
export const jackView=s=>{const L=layout(s.variant);return pose([L.pivot[0]-L.jackArm,L.base[1]-L.baseSize[1]/2-17,L.base[2]+L.baseSize[2]/2+32],5,15);};

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,panel,texture,mesh}=stage,L=layout(state.variant);
 const compact=state.variant==='module',baseTop=L.base[2]+L.baseSize[2]/2;
 const teal=stage.mat('#286167',.55,.37),cream=stage.mat('#e2dcc7',.08,.65);
 const orange=stage.mat('#c87932',.35,.4),oak=stage.mat('#a77a46',.1,.8);
 const red=stage.mat('#ba3b32',.2,.5),blue=stage.mat('#264b74',.5,.4);
 const railMat=stage.mat(compact?'#aeb9c5':'#a8b6b8',.7,.38);
 box(root,[1160,660,28],[600,0,-14],m.bench);
 box(root,[1160,12,36],[600,324,-8],m.black);
 h.housing(root,L.baseSize,L.base,compact?cream:teal,compact?14:5);
 if(!compact)for(const x of [160,1040])box(root,[36,290,8],[x,L.base[1],32],m.black);
 else {
  box(root,[880,16,60],[600,-234,46],blue);
  h.print(root,'FCM-2   /   FRICTION MODULE',[226,16],[324,-242.8,52],'#e1e6e7','y');
 }
 const pivot=new THREE.Group();pivot.position.set(...L.pivot);root.add(pivot);
 box(pivot,[L.length,G.trackWidth,G.trackDepth],[-L.length/2,0,-G.trackDepth/2],railMat);
 for(const y of [-62,62])box(pivot,[L.length,3,17],[-L.length/2,y,-8.5],m.metal);
 for(const s of [8,L.length-8]) {
  box(pivot,[8,118,17],[s-L.length,0,8.5],m.rubber);
  for(const y of [-49,49])stage.bolt(pivot,[s-L.length,y,17.7],2.5);
 }
 for(const side of [-1,1]) {
  const y=L.pivot[1]+side*75;
  box(root,[36,20,L.pivot[2]-baseTop],[L.pivot[0],y,(L.pivot[2]+baseTop)/2],compact?blue:teal);
  cylinder(root,15,24,[L.pivot[0],y,L.pivot[2]],m.metal,'y');
  stage.bolt(root,[L.pivot[0],y-13,L.pivot[2]],5,'y');
 }
 cylinder(root,6,168,L.pivot,m.steel,'y');

 // Fixed rear tower with a rotating TR16x4 leadscrew and translating roller saddle.
 const jx=L.pivot[0]-L.jackArm,jy=L.pivot[1]+111;
 const top=jackHeight(state.variant,G.angleMax)+36,bottom=baseTop+15;
 if(compact)for(const dx of [-33,33])box(root,[20,42,top-bottom],[jx+dx,jy,(top+bottom)/2],blue);
 else for(const dx of [-36,36])cylinder(root,6,top-bottom,[jx+dx,jy,(top+bottom)/2],m.steel);
 box(root,[compact?96:106,48,14],[jx,jy,top+2],compact?orange:m.metal);
 box(root,[106,68,25],[jx,jy,baseTop+12.5],compact?blue:teal);
 const screw=new THREE.Group();screw.position.set(jx,jy,bottom);root.add(screw);
 cylinder(screw,6.5,top-bottom,[0,0,(top-bottom)/2],m.metal);
 const helix=[];
 for(let z=0;z<=top-bottom;z+=.5)helix.push(new THREE.Vector3(7.2*Math.cos(z/G.screwPitch*2*Math.PI),7.2*Math.sin(z/G.screwPitch*2*Math.PI),z));
 mesh(screw,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),Math.ceil((top-bottom)*3),.65,5,false),m.steel);
 const saddle=new THREE.Group();saddle.position.set(jx,jy,state.screwHeightMm);root.add(saddle);
 box(saddle,[94,36,28],[0,0,0],compact?orange:teal);
 cylinder(saddle,4,jy-L.pivot[1],[0,-(jy-L.pivot[1])/2,0],m.steel,'y');
 cylinder(saddle,G.rollerRadius,98,[0,L.pivot[1]-jy,0],m.black,'y');
 const frontY=L.base[1]-L.baseSize[1]/2-17,wheelZ=baseTop+32;
 cylinder(root,5,jy-frontY,[jx,(jy+frontY)/2,wheelZ],m.steel,'y');
 box(root,[42,44,44],[jx,jy,wheelZ],m.black);
 cylinder(root,16,10,[jx,frontY+7,wheelZ],m.metal,'y');
 const wheel=stage.knob(root,[jx,frontY-3,wheelZ],29,'y');
 cylinder(wheel,5,15,[18,0,13],m.rubber);
 stage.register('incline',wheel,['turn']);
 box(root,[50,50,28],[jx,frontY+32,baseTop+14],compact?blue:teal);
 box(root,[112,32,1.2],[jx-82,frontY+35,baseTop+.6],m.metal);

 const block=new THREE.Group();pivot.add(block);
 box(block,[72,48,3],[0,0,1.5],state.specimen==='A'?oak:m.rubber);
 box(block,[64,44,19],[0,0,12.5],state.specimen==='A'?oak:orange);
 box(block,[56,38,3],[0,0,23.5],compact?m.metal:cream);
 box(block,[G.flagWidth,2,G.flagHeight],[0,0,G.blockHeight+G.flagHeight/2],m.ink);
 for(const x of [-23,23])for(const y of [-13,13])stage.bolt(block,[x,y,25.5],2);
 box(block,[2,31,1],[0,-38,1.2],red);
 h.print(block,state.specimen==='A'?'A  •  FIBRE SHOE':'B  •  POLYMER SHOE',[49,9],[0,-16,25.2]);
 h.print(block,'40.00 mm',[35,8],[0,-1.15,41],'#e8e8dc','y');
 stage.register('block',block,['pick']);
 const gateLamps=[];
 for(const [i,s] of L.gates.entries()) {
  const gate=new THREE.Group();gate.position.x=s-L.length;pivot.add(gate);
  for(const sign of [-1,1]) {
   box(gate,[29,20,4],[0,sign*53,2],m.metal);
   box(gate,[14,12,72],[0,sign*53,40],compact?blue:teal);
   cylinder(gate,4,6,[0,sign*44,G.beamHeight],m.ink,'y');
   stage.bolt(gate,[9,sign*53,4.7],2);
  }
  box(gate,[18,120,10],[0,0,81],compact?blue:teal);
  h.print(gate,'G'+(i+1),[23,12],[0,-59.2,63],'#f1eee3','y');
  const lamp=stage.mat('#4e3026',.1,.4);
  cylinder(gate,2.5,1.5,[0,-59.8,49],lamp,'y');gateLamps.push(lamp);
 }
 if(compact)box(root,L.timerSize,L.timer,blue);
 else h.housing(root,L.timerSize,L.timer,teal,9);
 const timerTop=L.timer[2]+L.timerSize[2]/2;
 box(root,[L.timerSize[0]-8,L.timerSize[1]-8,2],[L.timer[0],L.timer[1],timerTop+1],cream);
 const clearPos=[L.timer[0]+L.timerSize[0]/2-29,L.timer[1]-L.timerSize[1]/2+24,timerTop+6];
 cylinder(root,12,3,[clearPos[0],clearPos[1],timerTop+3.5],m.metal);
 const clear=cylinder(root,9,5,clearPos,red);stage.register('clear',clear,['press']);
 // Calibrated millimetre ruler: the block's red centre index is read here.
 const ruler=texture(4096,128,c=>{
  c.fillStyle='#e8e5d4';c.fillRect(0,0,4096,128);c.fillStyle=c.strokeStyle='#263944';
  const px=s=>(s-14)/(L.length-28)*4096;
  for(let s=14;s<=L.length-14;s++) {
   const major=s%10===0;c.lineWidth=major?2.4:1.2;
   c.beginPath();c.moveTo(px(s),0);c.lineTo(px(s),major?58:s%5===0?40:24);c.stroke();
   if(s%50===0){c.font='34px sans-serif';c.textAlign='center';c.fillText(String(s),px(s),106);}
  }
 });
 panel(pivot,[L.length-28,18],[-L.length/2,-52,.25],ruler);
 h.print(pivot,'s / mm',[47,8],[-L.length+73,-63.7,-8],'#1f313d','y');
 const D=L.gates[1]-L.gates[0];
 const separation=texture(1536,96,c=>{
  c.fillStyle='#d7e0dc';c.fillRect(0,0,1536,96);c.strokeStyle=c.fillStyle='#243c49';c.lineWidth=3;
  c.beginPath();c.moveTo(4,25);c.lineTo(1532,25);c.moveTo(4,6);c.lineTo(4,50);c.moveTo(1532,6);c.lineTo(1532,50);c.stroke();
  c.font='43px sans-serif';c.textAlign='center';
 });
 panel(pivot,[D,18],[(L.gates[0]+L.gates[1])/2-L.length,37,.27],separation);

 // Vertical mechanical protractor and a quantized inclinometer, on a real plate.
 const ay=L.pivot[1]-101;
 box(root,[182,3,151],[L.pivot[0]-72,ay+1.5,L.pivot[2]+54],cream);
 const plateBottom=L.pivot[2]+54-151/2;
 for(const dx of [-154,10])box(root,[11,16,plateBottom-baseTop],
  [L.pivot[0]+dx,ay+9,(plateBottom+baseTop)/2],m.metal);
 cylinder(root,5,42,[L.pivot[0],L.pivot[1]-95,L.pivot[2]],m.steel,'y');
 const scale=texture(1092,906,c=>{
  c.fillStyle='#e8e3cd';c.fillRect(0,0,1092,906);
  const k=6,ox=978,oy=777;c.strokeStyle=c.fillStyle='#243744';
  for(let deg=0;deg<=40;deg+=.5) {
   const a=deg*Math.PI/180,major=deg%5===0,r0=major?132:deg%1===0?138:142;
   c.lineWidth=major?3.4:1.7;c.beginPath();
   c.moveTo(ox-146*k*Math.cos(a),oy-146*k*Math.sin(a));
   c.lineTo(ox-r0*k*Math.cos(a),oy-r0*k*Math.sin(a));c.stroke();
   if(major){c.font='39px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(deg),ox-120*k*Math.cos(a),oy-120*k*Math.sin(a));}
  }
  c.textAlign='center';c.font='34px sans-serif';c.fillText('°',550,842);
  c.font='24px sans-serif';
 });
 panel(root,[182,151],[L.pivot[0]-72,ay-.12,L.pivot[2]+54],scale,'y');
 for(const x of [-154,10])for(const z of [-12,120])stage.bolt(root,[L.pivot[0]+x,ay-1.2,L.pivot[2]+z],2.2,'y');
 const pointer=new THREE.Group();pointer.position.set(L.pivot[0],ay-2.7,L.pivot[2]);root.add(pointer);
 box(pointer,[145,1.8,1.6],[-72.5,0,0],red);
 cylinder(root,6,5,[L.pivot[0],ay-3,L.pivot[2]],m.metal,'y');
 const displays=[];
 function screen(parent,size,pos,axis,draw) {
  const tex=texture(1024,Math.round(1024*size[1]/size[0]),()=>{});
  if(!tex)return;
  const face=panel(parent,size,pos,tex,axis);face.castShadow=false;
  displays.push({tex,draw});
 }
 box(root,[81,4,29],[L.pivot[0]-43,ay-1,L.pivot[2]+94],m.black);
 screen(root,[76,25],[L.pivot[0]-43,ay-3.8,L.pivot[2]+94],'y',(c,r)=>{
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#cbdcc2';c.fillRect(0,0,w,ht);c.fillStyle='#1f3c31';
  c.textAlign='left';c.textBaseline='middle';c.font=`${ht*.20}px sans-serif`;c.fillText('ANGLE   /   deg',w*.04,ht*.16);
  c.font=`600 ${ht*.64}px monospace`;c.textAlign='right';c.fillText(r.angleDeg.toFixed(2)+'°',w*.96,ht*.62);
 });
 h.print(root,'0.05° RES',[77,6],[L.pivot[0]-43,ay-2,L.pivot[2]+74],'#273d42','y');
 const dw=L.timerSize[0]-34,dh=L.timerSize[1]-67;
 box(root,[dw+6,dh+6,2],[L.timer[0],L.timer[1]+14,timerTop+3],m.black);
 screen(root,[dw,dh],[L.timer[0],L.timer[1]+14,timerTop+4.1],'z',(c,r)=>{
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#cbdcc2';c.fillRect(0,0,w,ht);
  c.fillStyle='#18372f';c.textBaseline='middle';c.textAlign='left';c.font=`600 ${ht*.077}px sans-serif`;
  c.fillText('ms',w*.035,ht*.09);
  c.textAlign='right';c.fillText('θ  '+r.angleDeg.toFixed(2)+'°',w*.96,ht*.09);
  const rows=[['G1  τ1',r.tau1Ms],['G2  τ2',r.tau2Ms],['Δ front',r.frontMs]];
  rows.forEach(([label,value],i)=>{
   const y=ht*(.28+i*.225);c.textAlign='left';c.font=`${ht*.12}px sans-serif`;c.fillText(label,w*.04,y);
   c.textAlign='right';c.font=`600 ${ht*.192}px monospace`;c.fillText(value===null?'----.-':value.toFixed(1),w*.96,y);
  });
  c.font=`${ht*.064}px sans-serif`;c.textAlign='left';
  c.textAlign='right';
 });
 h.print(root,compact?'FCM-2  •  PHOTO COUNTER':'FT-40  •  PHOTO TIMER',[193,8],[L.timer[0],L.timer[1]+L.timerSize[1]/2-9,timerTop+2.2]);
 const plaque=[compact?552:638,compact?-139:-54,baseTop+1];
 box(root,[158,62,2],plaque,m.metal);
 for(const [text,dy] of [['g = 9.80665 m/s²',18],['w = 40.00 mm',0],['D = '+D.toFixed(1)+' mm',-18]])
  h.print(root,text,[143,10],[plaque[0],plaque[1]+dy,plaque[2]+1.1]);
 const spare=[compact?292:253,compact?-133:-48,baseTop+3];
 box(root,[72,48,3],spare,state.specimen==='A'?m.rubber:oak);
 h.print(root,state.specimen==='A'?'B / SPARE SHOE':'A / SPARE SHOE',[93,9],[spare[0],spare[1]-35,baseTop+.4]);
 h.print(root,compact?'INTEGRATED / 720 mm':'TILTING BENCH / 820 mm',[180,13],[300,compact?166:167,baseTop+.4]);
 // Separate gate cables follow the moving rail to its invariant hinge axis.
 for(const [i,s] of L.gates.entries()) {
  h.cable(pivot,[[s-L.length,59,69],[s-L.length,81,60],
   [s-L.length,80+i*5,-6],[0,80+i*5,0]],m.rubber,1.5);
  const end=[L.timer[0]+L.timerSize[0]/2+3,L.timer[1]+18+i*20,L.timer[2]];
  cylinder(root,5,7,end,m.black,'x');
  h.cable(root,[[L.pivot[0],L.pivot[1]+80+i*5,L.pivot[2]],
   [L.pivot[0]+80,L.pivot[1]+30,L.pivot[2]-15],
   [end[0]+24,end[1]+20,end[2]+10],end],m.rubber,1.5);
 }
 let maxPenetration=0;
 function sync() {
  pointer.rotation.y=radians(state.angleDeg);
  pivot.rotation.y=radians(state.angleDeg);block.position.x=state.sMm-L.length;
  saddle.position.z=state.screwHeightMm;screw.rotation.z=-2*Math.PI*state.winding.incline;
  h.spin(wheel,-2*Math.PI*state.winding.incline);
  const r=read();
  for(let i=0;i<2;i++){gateLamps[i].color.set(r.blocked[i]?'#ff562c':'#375a40');gateLamps[i].emissive.set(r.blocked[i]?'#521b08':'#000000');}
  for(const d of displays){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
  const b=bounds(state.variant),a=radians(state.angleDeg);
  const normalGap=-L.jackArm*Math.sin(a)+(state.screwHeightMm-L.pivot[2])*Math.cos(a)+G.trackDepth+G.rollerRadius;
  maxPenetration=Math.max(maxPenetration,b.min-state.sMm,state.sMm-b.max,-normalGap,0);
 }
 const render=stage.render;sync();
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  block_end_clearance_mm:Math.min(state.sMm-bounds(state.variant).min,bounds(state.variant).max-state.sMm),
  flag_gate_headroom_mm:76-(G.blockHeight+G.flagHeight),
  scope:'mm; supported shoe versus finite buffers and tangent lifting roller. Fixed fasteners, hinge shaft, nut/screw engagement and enclosure joints are intentional contacts.'
 };}};
}
