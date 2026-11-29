import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, layoutFor, fixtureOrigin} from './geometry.js';
import {drawBridgeDataPlate,bridgeFooter,electrodeTravelLabel} from './bridge-display.js';

const pose=(target,zoom,vertical=78,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const bridgeView=s=>pose(layoutFor(s.variant).bridgeScreen.center,3.3);
export const sourceView=s=>{
 const L=layoutFor(s.variant), b=L.source??L.housing;
 return pose([L.controls.frequency[0],(L.controls.frequency[1]+L.bridgeScreen.center[1])/2,b.top],3.1);
};
export const fixtureView=s=>{
 const p=fixtureOrigin(s.variant); return pose([p[0],p[1],p[2]+43],5.1,34,24);
};
export const calibrationView=s=>pose(layoutFor(s.variant).plaque.center,3.5,82);

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage), L=layoutFor(state.variant), M=G.mechanics;
 const navy=stage.mat('#244653',.5,.36), oxblood=stage.mat('#713b43',.42,.4);
 const cream=stage.mat('#e7e1cf',.08,.68), gold=stage.mat('#bb9855',.72,.3);
 const ceramic=stage.mat('#dce3df',.02,.55), sampleMat=stage.mat('#48877b',.08,.44);
 const red=stage.mat('#aa4038',.1,.5), green=stage.mat('#30836a',.1,.5);
 const bodyColor=state.variant==='bench'?navy:oxblood;
 const label=(text,size,pos,color='#283e48')=>h.print(root,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1080,9,20],[600,295,-5],m.black);
 for(const x of [86,1114]) box(root,[25,542,10],[x,0,-31],m.black);

 function enclosure(spec,title) {
  const [w,d]=spec.size,[x,y,z]=spec.center;
  h.housing(root,spec.size,spec.center,bodyColor,10);
  box(root,[w-5,d-5,2],[x,y,spec.top-1],cream);
  label(title,[w-25,10],[x,y+d/2-10,spec.top+.18]);
  for(let j=0;j<12;j++) box(root,[3,1,22],[x-w*.3+j*w*.054,y-d/2-.15,z-8],m.ink);
  for(const dx of [-w/2+12,w/2-12]) for(const dy of [-d/2+12,d/2-12])
   stage.bolt(root,[x+dx,y+dy,spec.top+.5],2.3);
 }
 if(L.housing) {
  enclosure(L.housing,'DR–4     INTEGRATED DIELECTRIC SPECTROMETER');
  box(root,[2,256,.3],[602,71,156.2],gold);
  for(const x of [266,934]) box(root,[16,292,35],[x,50,122],m.rubber);
  label('SOURCE / ADMITTANCE',[248,9],[431,199,156.2]);
 } else {
  enclosure(L.source,'DDS–100     FREQUENCY SOURCE');
  enclosure(L.bridge,'DR–1     GUARDED ADMITTANCE BRIDGE');
  label('SYNC   •   100 mV rms',[204,9],[290,55,124.2]);
  label('3–TERMINAL    PARALLEL Cp / Gp',[250,10],[870,13,154.2]);
 }

 const displays=[];
 function display(spec,draw) {
  const [x,y,z]=spec.center,[w,d]=spec.size;
  box(root,[w+8,d+8,3],[x,y,z-2.6],m.black);
  box(root,[w+2,d+2,1],[x,y,z-.6],m.metal);
  const tex=texture(1200,Math.round(1200*d/w),()=>{});
  const face=panel(root,[w,d],[x,y,z],tex);
  if(face) face.castShadow=false;
  if(tex) displays.push({tex,draw});
 }
 function screenBase(c,r) {
  const w=c.canvas.width,d=c.canvas.height;
  c.fillStyle=r.power?'#102f37':'#303d40'; c.fillRect(0,0,w,d);
  c.fillStyle=r.power?'#b4eedc':'#6c7e7d'; c.textBaseline='middle'; c.textAlign='left';
  return {w,d};
 }
 if(L.sourceScreen) display(L.sourceScreen,(c,r)=>{
  const {w,d}=screenBase(c,r);
  c.font=`${d*.105}px sans-serif`; c.fillText('DDS   SINE  /  100 mV rms',w*.045,d*.14);
  c.textAlign='right'; c.font=`600 ${d*.32}px monospace`;
  c.fillText(r.fKHz===null?'---.---':r.fKHz.toFixed(3),w*.96,d*.48,w*.92);
  c.font=`${d*.14}px sans-serif`; c.fillText('kHz',w*.95,d*.75);
  c.textAlign='left'; c.font=`${d*.085}px sans-serif`;
  c.fillText('0.100 – 1000.000 kHz  •  1 Hz steps',w*.045,d*.93);
 });
 display(L.bridgeScreen,(c,r)=>{
  const {w,d}=screenBase(c,r);
  c.font=`${d*.062}px sans-serif`; c.fillText('PARALLEL ADMITTANCE   •   100 mV rms',w*.035,d*.078);
  c.font=`${d*.085}px monospace`;
  c.fillText('f  '+(r.fKHz===null?'---.---':r.fKHz.toFixed(3))+' kHz',w*.035,d*.207);
  c.textAlign='right'; c.fillStyle=r.status==='READY'?'#7fe8ae':'#ffd489';
  c.font=`600 ${d*.061}px sans-serif`; c.fillText(r.status,w*.965,d*.207);
  c.fillStyle=r.power?'#b4eedc':'#6c7e7d'; c.textAlign='left';
  c.font=`${d*.055}px sans-serif`; c.fillText('STORAGE  Cp',w*.035,d*.32);
  c.fillText('LOSS + LEAK  Gp',w*.035,d*.60);
  c.textAlign='right'; c.font=`600 ${d*.196}px monospace`;
  c.fillText((r.capacitancePf===null?'---.--':r.capacitancePf.toFixed(2))+' pF',w*.965,d*.454,w*.91);
  c.fillText((r.conductanceNS===null?'----.-':r.conductanceNS.toFixed(1))+' nS',w*.965,d*.735,w*.91);
  c.fillStyle=r.power?'#87aca7':'#6c7e7d'; c.textAlign='left'; c.font=`${d*.05}px sans-serif`;
  c.fillText(bridgeFooter(r.status),w*.035,d*.929);
 });

 const fpos=L.controls.frequency, body=L.source??L.housing;
 ring(root,25,36,.6,[fpos[0],fpos[1],body.top+.4],m.metal,'z');
 for(let j=0;j<20;j++) {
  const a=j*Math.PI/10, tick=box(root,[.8,j%5?3:6,.15],
   [fpos[0]+31*Math.sin(a),fpos[1]+31*Math.cos(a),body.top+.8],m.ink);
  tick.rotation.z=-a;
 }
 const frequencyKnob=h.dialKnob(root,fpos,M.frequencyKnobRadius);
 stage.register('frequency',frequencyKnob,['turn']);
 label('FREQUENCY',[90,9],[fpos[0],fpos[1]-44,body.top+.2]);
 label('0.5 decade / turn',[108,7],[fpos[0],fpos[1]+(L.source?43:-54),body.top+.2]);
 const powerButton=cylinder(root,M.buttonRadius,M.buttonHeight,L.controls.power,green);
 ring(root,9.6,11,1,[L.controls.power[0],L.controls.power[1],body.top+1],m.metal,'z');
 stage.register('power',powerButton,['press']);
 label('POWER',[50,9],[L.controls.power[0],L.controls.power[1]-21,body.top+.2]);

 // Exposed guarded cell: split upper electrode, dielectric disc, and lift screw.
 const [cx,cy,base]=fixtureOrigin(state.variant);
 // Body and 1 mm fascia meet at one face; they do not have coplanar tops.
 const [fw,fd,fh]=L.fixture.size;
 box(root,[fw,fd,fh-1],[cx,cy,L.fixture.center[2]-.5],m.black);
 box(root,[fw-4,fd-4,1],[cx,cy,base-.5],m.metal);
 for(const dx of [-fw/2+10,fw/2-10])
  for(const dy of [-fd/2+10,fd/2-10])
   stage.bolt(root,[cx+dx,cy+dy,base+.5],2.3);
 cylinder(root,29,2,[cx,cy,base+1],m.black);
 cylinder(root,27,8,[cx,cy,base+6],ceramic);
 cylinder(root,25.5,2,[cx,cy,base+11],gold);
 cylinder(root,G.sampleRadiusMm,G.sampleThicknessMm,[cx,cy,base+M.lowerTop+G.sampleThicknessMm/2],sampleMat);
 for(const dx of [-M.postOffset,M.postOffset]) {
  cylinder(root,M.postRadius,M.beamBottom,[cx+dx,cy,base+M.beamBottom/2],m.steel);
  cylinder(root,8,3,[cx+dx,cy,base+1.5],m.black);
  box(root,[58,14,M.beamTop-M.beamBottom],[cx+Math.sign(dx)*37,cy,base+75],m.metal);
  stage.bolt(root,[cx+dx,cy,base+78.6],3);
 }
 ring(root,M.bearingInner,8,6,[cx,cy,base+75],gold,'z');
 const moving=new THREE.Group(); root.add(moving);
 const sampleTop=M.lowerTop+G.sampleThicknessMm;
 cylinder(moving,G.electrodeRadiusMm,2,[0,0,sampleTop+1],m.steel);
 ring(moving,16.8,24,2,[0,0,sampleTop+1],gold,'z');
 cylinder(moving,M.lidRadius,4,[0,0,sampleTop+4],ceramic);
 cylinder(moving,M.lidRadius,1.5,[0,0,M.lidTop-.75],gold);
 const shaftBottom=M.lidTop, shaftTop=M.liftKnobZ+M.knobBottom;
 cylinder(moving,2.6,shaftTop-shaftBottom,[0,0,(shaftTop+shaftBottom)/2],m.steel);
 for(let z=shaftBottom+.4;z<shaftTop-.4;z+=1)
  cylinder(moving,M.shaftRadius,.38,[0,0,z],m.metal);
 cylinder(moving,6,3,[0,0,M.beamBottom-M.gapMax-1.5],m.black);
 const liftKnob=h.dialKnob(moving,[0,0,M.liftKnobZ],M.liftKnobRadius);
 stage.register('lift',liftKnob,['turn']);
 h.print(liftKnob,'LIFT',[23,5],[0,-8,4.9],'#243a42');
 label('1 mm / turn',[51,6],[cx-37,cy+1,base+78.2]);
 label('0 – 12 mm',[50,6],[cx+37,cy+1,base+78.2]);
 label(electrodeTravelLabel,[178,9],[cx,cy-74,base+.2]);
 label('GUARDED CELL   Ø32.00 / d1.20 mm',[183,8],[cx,cy+(state.variant==='bench'?78:106),base+.2]);
 // Native 1 mm marks; no optical magnification or enlarged travel scale.
 box(root,[12,1,30],[cx+35,cy+2,base+15],m.metal);
 const ruler=texture(240,600,c=>{
  c.fillStyle='#e7e1cf'; c.fillRect(0,0,240,600);
  c.fillStyle='#24383c'; c.font='42px sans-serif'; c.textBaseline='middle';
  for(let j=0;j<=12;j++) {
   const y=(30-(sampleTop+j))/30*600;
   c.fillRect(0,y-1,j%4?50:85,2);
   if(j%4===0) c.fillText(String(j),105,y);
  }
  c.font='36px sans-serif'; c.fillText('mm',98,40);
 });
 panel(root,[12,30],[cx+35,cy+1.45,base+15],ruler,'y');
 const syncFixture=()=>{
  moving.position.set(cx,cy,base+state.gapMm);
  h.spin(liftKnob,-2*Math.PI*state.winding.lift);
 };

 // Coaxial force, voltage-sense, current-return and guard connections.
 const terminalPos=L.terminals;
 const src=h.terminal(root,terminalPos.source,red);
 const hi=h.terminal(root,terminalPos.high,red);
 const lo=h.terminal(root,terminalPos.low,navy);
 const gd=h.terminal(root,terminalPos.guard,gold);
 for(const [name,key] of [['DRIVE','source'],['HI','high'],['LO','low'],['GUARD','guard']]) {
  const p=terminalPos[key];
  label(name,[37,7],[p[0],p[1]+20,(key==='source'?(L.source??L.housing).top:(L.bridge??L.housing).top)+.2]);
 }
 const cellHi=h.terminal(root,[cx-46,cy-43,base+2],red);
 const cellLo=h.terminal(root,[cx,cy-43,base+2],navy);
 const cellGd=h.terminal(root,[cx+46,cy-43,base+2],gold);
 for(const [text,dx] of [['HI',-46],['LO',0],['GUARD',46]])
  label(text,[40,7],[cx+dx,cy-59,base+.2]);
 if(state.variant==='bench') {
  h.cable(root,[src,[381,-80,149],[432,-142,85],[473,-166,46],cellHi],m.rubber,1.8);
  h.cable(root,[hi,[758,-80,180],[699,-127,105],[626,-195,47],cellHi],red,1.7);
  h.cable(root,[lo,[802,-92,180],[698,-168,92],[605,-208,44],cellLo],navy,1.7);
  h.cable(root,[gd,[847,-97,176],[720,-203,64],[659,-184,45],cellGd],m.rubber,2.1);
 } else {
  h.cable(root,[src,[546,-104,187],[655,-92,207],[691,-16,198],cellHi],m.rubber,1.8);
  h.cable(root,[hi,[588,-93,188],[687,-101,195],[715,-35,195],cellHi],red,1.7);
  h.cable(root,[lo,[632,-109,182],[713,-98,187],[774,-31,189],cellLo],navy,1.7);
  h.cable(root,[gd,[679,-110,177],[799,-83,184],[820,-21,187],cellGd],m.rubber,2.1);
 }

 // A real engraved reference plate, readable independently of the displays.
 const ps=L.plaque, [px,py,pz]=ps.center;
 box(root,[ps.size[0],ps.size[1],3],[px,py,pz-1.5],gold);
 const plate=texture(1536,Math.round(1536*ps.size[1]/ps.size[0]),c=>drawBridgeDataPlate(c,state.variant));
 const plateFace=panel(root,[ps.size[0]-3,ps.size[1]-3],[px,py,pz+.05],plate);
 if(plateFace) {
  // Thin engraved finish: depth bias prevents far-view surface z-fighting
  // without changing the physical card dimensions or its raycast surface.
  plateFace.material.polygonOffset=true;
  plateFace.material.polygonOffsetFactor=-2;
  plateFace.material.polygonOffsetUnits=-4;
  plateFace.castShadow=false;
 }
 for(const dx of [-ps.size[0]/2+5,ps.size[0]/2-5])
  for(const dy of [-ps.size[1]/2+5,ps.size[1]/2-5]) stage.bolt(root,[px+dx,py+dy,pz+.7],1.3);
 let lastReading='';
 function render(view) {
  h.spin(frequencyKnob,-2*Math.PI*state.winding.frequency);
  powerButton.material=state.power?green:m.black;
  syncFixture();
  const r=read(), key=JSON.stringify(r);
  if(key!==lastReading) {
   for(const d of displays) { d.draw(d.tex.canvas.getContext('2d'),r); d.tex.texture.needsUpdate=true; }
   lastReading=key;
  }
  stage.render(view);
 }
 return {render,hit:stage.hit,focus:stage.focus,controlPoint:stage.controlPoint,
  audit:()=>read.physicsReport(),destroy:stage.destroy};
}
