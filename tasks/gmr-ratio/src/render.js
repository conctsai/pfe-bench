import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';

export function meterView(state) {
 return {horizontal:0, vertical:8, zoom:1.25, target:[600,20,160]};
}
export function coilView(state) {
 return {horizontal:42, vertical:23, zoom:3.2, target:[600,20,150]};
}
export function sampleView(state) {
 return {horizontal:88, vertical:9, zoom:10.6, target:[600,20,159.5]};
}

export function makeRenderer(canvas, state, renderSize) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage;
 const hw=hardware(stage);
 const copper=stage.mat('#bd713d',.83,.3);
 const enamel=stage.mat('#633727',.55,.37);
 const green=stage.mat('#245b4d',.25,.55);
 const ceramic=stage.mat('#eee8cf',.1,.55);
 const red=stage.mat('#ab3835',.25,.48);
 const yellow=stage.mat('#cfb653',.2,.5);
 const blue=stage.mat('#39779b',.25,.48);
 const glass=stage.mat('#0e252b',.2,.27);
 const enabled=stage.mat('#77c4a2',.2,.4);
 const disabled=stage.mat('#364b48',.2,.5);
 const C=[600,20,160], L=G.coilLengthMM, R=G.coilRadiusMM;
 const bore=R-8.6,hallX=600+G.hallAxialOffsetMM;
 const faceY=-117.5;
 let recorded=0, lastScreen='';

 const print=(text,size,pos,color,axis='z') =>
  hw.print(root,text,size,pos,color,axis);
 const wire=(points,color,r=1.5) => hw.cable(root,points,color,r);
 function yRing(inner,outer,depth,pos,material) {
  const o=ring(root,inner,outer,depth,pos,material,'z');
  o.rotation.x=Math.PI/2;
  return o;
 }
 function socket(x,z,color) {
  const g=new THREE.Group();
  root.add(g);g.position.set(x,faceY-.8,z);g.rotation.x=Math.PI/2;
  hw.terminal(g,[0,0,0],color);
  return [x,faceY-12.8,z];
 }

 // Bench and separate rubber-footed instrument enclosures.
 box(root,[1110,550,20],[600,25,-10],m.bench);
 box(root,[1110,5,15],[600,-251,-12],m.black);
 function instrument(x,w,title) {
  box(root,[w,165,192],[x,-35,112],m.blue);
  box(root,[w-4,2,188],[x,faceY-.2,112],m.white);
  for(const dx of [-w/2+20,w/2-20])
   for(const y of [-93,22]) cylinder(root,9,16,[x+dx,y,8],m.rubber);
  for(const dx of [-w/2+10,w/2-10])
   for(const z of [27,197]) stage.bolt(root,[x+dx,faceY-1.8,z],2,'y');
  for(let i=0;i<10;i++)
   box(root,[2,45,.7],[x-34+i*7,10,208.4],m.ink);
  print(title,[w-35,10],[x,faceY-1.4,195],'#263e4c','y');
 }
 instrument(285,235,'FIELD SUPPLY · HALL');
 instrument(910,250,'FOUR-WIRE VOLTMETER');

 // Canvas scales use instrument quantities only, with fixed calibration ranges.
 function screen(x,w,draw) {
  box(root,[w+7,2,89],[x,faceY-1.8,143],m.black);
  const tex=texture(1024,416,draw);
  const p=panel(root,[w,82],[x,faceY-3,143],tex,'y');
  if(p) {p.castShadow=false;p.userData.ignoreRay=true;}
  return tex;
 }
 function background(c) {
  c.fillStyle='#10272d';c.fillRect(0,0,1024,416);
  c.strokeStyle='#436366';c.lineWidth=3;c.strokeRect(8,8,1008,400);
  c.textBaseline='middle';
 }
 function text(c,s,x,y,size=40,color='#c9e8df',align='left') {
  c.fillStyle=color;c.font=`${size}px monospace`;c.textAlign=align;
  c.fillText(s,x,y);
 }
 function scale(c,lo,hi,step,value,unit) {
  const a=70,b=954,y=309;
  c.strokeStyle='#92b3ad';c.lineWidth=3;
  c.beginPath();c.moveTo(a,y);c.lineTo(b,y);c.stroke();
  for(let v=lo;v<=hi+.0001;v+=step) {
   const x=a+(v-lo)/(hi-lo)*(b-a);
   c.beginPath();c.moveTo(x,y-11);c.lineTo(x,y+12);c.stroke();
   text(c,String(v),x,y+35,27,'#adc8c1','center');
  }
  if(Number.isFinite(value)) {
   const x=a+Math.max(0,Math.min(1,(value-lo)/(hi-lo)))*(b-a);
   c.fillStyle='#dfbc70';c.beginPath();
   c.moveTo(x,y-3);c.lineTo(x-9,y-23);c.lineTo(x+9,y-23);
   c.closePath();c.fill();
  }
  text(c,unit,953,385,25,'#adc8c1','right');
 }
 function signed(v,d) {
  if(!Number.isFinite(v)) return '—';
  const n=Number(v.toFixed(d));
  return `${n<0?'-':'+'}${Math.abs(n).toFixed(d)}`;
 }
 function fieldDraw(c) {
  background(c);
  text(c,'CENTER B',49,49,38);
  text(c,`${signed(state.fieldMT,2)} mT`,970,127,92,'#def8e9','right');
  text(c,`I  ${signed(state.currentA,3)} A`,50,225,45);
  text(c,state.fieldOn?'OUTPUT ON':'OUTPUT OFF',966,225,29,
       state.fieldOn?'#8ce0b5':'#c5bca3','right');
  scale(c,-15,15,5,state.fieldMT,'mT · calibrated Hall probe');
 }
 function senseDraw(c) {
  background(c);
  text(c,'SAMPLE VOLTAGE',49,49,38);
  const v=state.senseOn && Number.isFinite(state.sampleMV)
   ? state.sampleMV.toFixed(2) : '—';
  text(c,`${v} mV`,970,127,86,'#def8e9','right');
  text(c,`I SENSE  ${G.senseMA.toFixed(3)} mA`,50,225,43);
  text(c,state.senseOn?'ON':'OFF',966,225,29,
       state.senseOn?'#8ce0b5':'#c5bca3','right');
  scale(c,0,1500,500,state.senseOn?state.sampleMV:null,'mV · four-wire');
 }
 const fieldScreen=screen(285,203,fieldDraw);
 const senseScreen=screen(910,216,senseDraw);

 // Only exposed, physically operable meshes are interaction targets.
 const knobCenter=[331,-135,58], knobRadius=19;
 cylinder(root,6,13,[331,-124.8,58],m.steel,'y');
 yRing(20.5,25,1,[331,faceY-2,58],m.black);
 const current=stage.knob(root,knobCenter,knobRadius,'y');
 stage.register('current',current,['turn']);
 print('CURRENT',[57,8],[331,-120,91],'#243944','y');
 print('−       +',[59,8],[331,-120,25],'#243944','y');
 print(`${G.currentMin.toFixed(1)} … +${G.currentMax.toFixed(1)} A`,
       [85,7],[325,-120,15],'#243944','y');

 function pushButton(id,x,z,label) {
  yRing(10.5,15,3,[x,-121,z],m.metal);
  cylinder(root,10.3,8,[x,-125,z],m.black,'y');
  const cap=cylinder(root,9.7,4,[x,-131,z],disabled,'y');
  stage.register(id,cap,['press']);
  print(label,[58,8],[x,-120,z+25],'#243944','y');
  return cap;
 }
 const fieldButton=pushButton('field',221,60,'FIELD');
 const senseButton=pushButton('sense',971,60,'SENSE');
 const fieldPorts=[socket(255,37,red),socket(282,37,m.black)];
 const sensePorts=[
  socket(823,51,red),socket(849,51,yellow),
  socket(875,51,blue),socket(901,51,m.black)
 ];
 ['I+','V+','V−','I−'].forEach((s,i)=>
  print(s,[19,7],[823+26*i,-120,74],'#243944','y'));

 // Open solenoid: former, winding pack, end cheeks and external supports.
 box(root,[294,174,16],[600,20,14],m.blue);
 for(const x of [478,722])
  for(const y of [-45,85]) cylinder(root,10,6,[x,y,3],m.rubber);
 ring(root,bore,bore+5,L,C,ceramic,'x');
 for(const s of [-1,1]) {
  const x=600+s*(L/2+3);
  ring(root,bore,R+4.4,6,[x,20,160],m.black,'x');
  const sx=600+s*(L/2+17);
  ring(root,bore+1,R+5.4,12,[sx,20,160],m.metal,'x');
  box(root,[12,34,160-R-5.4-22],[sx,20,(160-R-5.4+22)/2],m.metal);
  box(root,[35,66,6],[sx,20,25],m.black);
  for(const y of [-3,43]) stage.bolt(root,[sx,y,29],3);
 }
 // Visible outer turns represent the tightly packed multilayer winding.
 ring(root,R-3.6,R-1.6,L-2,C,enamel,'x');
 const turns=Math.max(24,Math.round(L/3.6)), points=[];
 for(let i=0;i<=turns*32;i++) {
  const f=i/(turns*32),a=f*turns*Math.PI*2;
  points.push(new THREE.Vector3(600-L/2+1.55+f*(L-3.1),
   20+R*Math.cos(a),160+R*Math.sin(a)));
 }
 mesh(root,new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points),turns*32,1.55,8,false),copper);
 print(`${G.turnCount} turns · L ${L} mm · r ${R} mm`,
       [174,10],[600,-67.2,15],'#e6edf1','y');

 // Removable sample carrier and physically distinct axial Hall probe.
 box(root,[L+104,20,3],[600,20,155],ceramic);
 for(const x of [600-L/2-40,600+L/2+40]) {
  box(root,[10,30,131.5],[x,20,87.75],m.black);
  stage.bolt(root,[x,20,157.1],2);
 }
 const multilayer=state.variant==='multilayer';
 box(root,[44,18,1.6],[600,20,157.3],multilayer?ceramic:green);
 box(root,multilayer?[15,12,2.4]:[18,9,2.4],[600,20,159.3],multilayer?m.metal:m.black);
 box(root,[11,7,.25],[600,20,160.63],glass);
 print(multilayer?'AF MULTILAYER':'SPIN VALVE',[32,5],[681,20,157],'#243a45');
 const leadColors=[red,yellow,blue,m.black];
 for(let i=0;i<4;i++) {
  const y=13+i*4.5;
  box(root,[3,2,.3],[610.7,y,158.25],m.steel);
  wire([[610.7,y,158.6],[623,y,160],[600+L/2+42,y,160],
   [738,45+i*6,125],[778,85+i*9,38],
   [1015+i*9,70+i*8,29],[1036+i*8,-145-i*8,26],
   [sensePorts[i][0],-161-i*5,43],sensePorts[i]],leadColors[i],.85);
 }
 box(root,[L/2+55,7,5],[hallX-(L/2+55)/2,20,160],m.black);
 box(root,[6,6,3],[hallX,20,160],m.steel);
 box(root,[4,4,.5],[hallX,20,161.8],m.ink);
 print('HALL',[32,7],[493,20,162.6],'#e7e6dd');
 wire([[hallX-L/2-55,20,160],[465,20,160],[450,90,110],
       [415,107,32],[397,-50,30],[392,-119,37]],m.black,2);

 // Field leads remain outside the aperture and sample lead bundle.
 const terminalX=600-L/2-26;
 box(root,[37,35,20],[terminalX,80,38],m.black);
 const ends=[
  hw.terminal(root,[terminalX-9,80,49],red),
  hw.terminal(root,[terminalX+9,80,49],m.black)
 ];
 fieldPorts.forEach((p,i)=>wire([
  p,[p[0],-162-i*12,28],[170-i*13,-157,25],
  [160-i*12,120+i*12,25],[terminalX-30,123+i*12,29],ends[i]
 ],i?m.black:red,2));
 wire([ends[0],[terminalX-9,83,108],[600-L/2+2,20+R,160]],copper,1.5);
 wire([ends[1],[terminalX+20,112,67],[600+L/2+20,112,80],
       [600+L/2+20,82,160],[600+L/2-2,20+R,160]],copper,1.5);

 /*
  Analytic swept-envelope audit: the sole moving assembly is the current knob.
  Its full radial envelope includes the knurled ridges. Designed internal
  knob/shaft contacts and fixed assembly joints are outside this scope.
 */
 const knobEnvelope=Math.hypot(knobRadius+.55,.6);
 function auditMotion() {
  const inward=knobCenter[1]+3.5;
  const housingGap=faceY-inward;
  const buttonGap=Math.hypot(knobCenter[0]-221,knobCenter[2]-60)
                    -knobEnvelope-15;
  const terminalGap=Math.min(...fieldPorts.map(p=>
   Math.hypot(knobCenter[0]-p[0],knobCenter[2]-p[2])-knobEnvelope-7));
  recorded=Math.max(recorded,0,-housingGap,-buttonGap,-terminalGap);
 }
 function update() {
  hw.spin(current,-2*Math.PI*state.setA/G.currentPitch);
  fieldButton.material=state.fieldOn?enabled:disabled;
  senseButton.material=state.senseOn?enabled:disabled;
  const key=[state.fieldMT,state.currentA,state.sampleMV,
             state.fieldOn,state.senseOn].join('|');
  if(key!==lastScreen) {
   for(const [s,draw] of [[fieldScreen,fieldDraw],[senseScreen,senseDraw]]) {
    if(s) {draw(s.canvas.getContext('2d'));s.texture.needsUpdate=true;}
   }
   lastScreen=key;
  }
  auditMotion();
 }
 update();
 return {
  ...stage,
  render(view=FRONT) {update();stage.render(view);},
  audit() {
   auditMotion();
   return {
    max_recorded_penetration:recorded,
    scope:'mm; current-knob swept envelope against enclosure, field-button bezel and field terminals; excludes intended shaft contacts and fixed assembly joints'
   };
  }
 };
}
