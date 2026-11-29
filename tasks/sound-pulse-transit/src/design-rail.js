import {THREE} from '../shared/stage.js';
import {G} from './design-geometry.js';
const TAU=2*Math.PI;

export function buildRail(st,h,s,colors,readDisplay) {
 const {root,box,cylinder,ring,texture,panel,materials:m,register}=st;
 const x0=G.mouthX,y=G.acousticY,z=G.acousticZ;
 // Fixed planar acoustic boundary, outboard of every moving guide and cable.
 box(root,[1090,8,205],[-5,y-300,102.5],m.metal);
 for(const x of [-490,490])box(root,[65,80,12],[x,y-300,6],m.black);
 box(root,[1040,98,20],[-55,y,10],colors.navy);
 for(const x of [-558,448]) {
  box(root,[18,104,38],[x,y,39],m.metal);
  for(const dy of [-38,38])cylinder(root,7,5,[x,y+dy,2.5],m.rubber);
 }
 for(const dy of [-30,30]) {
  cylinder(root,6,1006,[-55,y+dy,45],m.steel,'x');
  for(const stop of [x0+G.minRange-9,x0+G.maxRange+69])ring(root,6.03,11,8,[stop,y+dy,45],m.black,'x');
 }
 cylinder(root,3.7,1030,[-43,y,36],m.metal,'x');
 const lead=new THREE.Group();lead.position.set(0,y,36);root.add(lead);
 const helix=[];
 for(let i=0;i<=2060;i++) {
  const x=-558+i*.5,a=TAU*x/G.lead;
  helix.push(new THREE.Vector3(x,3.82*Math.cos(a),3.82*Math.sin(a)));
 }
 st.mesh(lead,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),4120,.18,5,false),m.steel);
 cylinder(root,10,22,[464,y,36],m.black,'x');
 box(root,[62,43,43],[498,y,36],m.black);
 box(root,[74,57,14],[498,y,7],colors.navy);

 function head(parent,dir) {
  // Surface at local x=0 is the native acoustic face datum, not the back of
  // the housing. 6 mm active apertures are integrated in the pressure model.
  cylinder(parent,16,25,[-dir*13.5,0,0],m.metal,'x');
  ring(parent,3.4,16,1,[-dir*.5,0,0],m.black,'x');
  cylinder(parent,3,.5,[-dir*.25,0,0],colors.brass,'x');
  cylinder(parent,18,12,[-dir*31,0,0],m.black,'x');
 }
 const tx=new THREE.Group();tx.position.set(x0,y,z);root.add(tx);head(tx,1);
 for(const dy of [-30,30])ring(root,6.05,9,23,[x0-14,y+dy,45],m.black,'x');
 box(root,[62,78,6],[x0-16,y,57],m.metal);
 cylinder(root,6,36,[x0-14,y,78],m.steel);

 const carriage=new THREE.Group();root.add(carriage);
 for(const dx of [10,50])for(const dy of [-30,30])ring(carriage,6.08,9,14,[dx,dy,45],m.black,'x');
 box(carriage,[70,78,6],[30,0,57],m.metal);
 ring(carriage,4.06,7,20,[30,0,36],colors.brass,'x');
 box(carriage,[20,12,11],[30,0,48.5],m.metal);
 for(const dx of [10,42])cylinder(carriage,3,96,[dx,0,65],m.steel,'y');
 for(const yy of [-48,48])for(const dx of [10,42])box(carriage,[10,8,14],[dx,yy,65],m.black);
 for(const yy of [-40,40])box(carriage,[50,6,8],[26,yy,78],m.black);
 cylinder(carriage,2,116,[26,0,68],m.steel,'y');
 const lateral=st.knob(carriage,[26,-63,68],10,'y');register('lateral',lateral,['turn']);
 // The Y-handle label is on the encoder's bezel, not a floating label in front of its digits.
 const slide=new THREE.Group();carriage.add(slide);
 const crossBearings=[];
 for(const dx of [10,42]) {
  const b=ring(slide,3.04,5,18,[dx,0,65],m.black,'z');b.rotation.x=Math.PI/2;crossBearings.push(b);
 }
 for(const dx of [10,42])box(slide,[10,18,2.5],[dx,0,71.25],m.metal);
 box(slide,[46,18,1.5],[26,0,73.25],m.metal);
 const crossNut=ring(slide,2.05,4.5,12,[26,0,68],colors.brass,'z');crossNut.rotation.x=Math.PI/2;
 box(slide,[50,34,8],[26,0,78],m.metal);
 cylinder(slide,6,14,[17,0,89],m.steel);
 const rx=new THREE.Group();rx.position.set(0,0,z);slide.add(rx);head(rx,-1);

 // A travelling position encoder reads the carriage, not the command dial.
 // Its offset bracket is clear of the cross-slide handle at all lateral travel.
 box(carriage,[6,74,8],[65,-69,58],m.black);
 box(carriage,[153,56,15],[25,-105,61.5],m.black);
 const readout=texture(1200,380,()=>{});
 panel(carriage,[146,49],[25,-105,69.1],readout);
 box(carriage,[.7,28,1],[0,-62,25],colors.red);
 const scale=texture(4096,170,c=>{
  c.fillStyle='#eee8ce';c.fillRect(0,0,4096,170);c.strokeStyle='#263b43';c.fillStyle='#263b43';c.lineWidth=1.4;c.font='38px sans-serif';c.textAlign='center';
  for(let mm=0;mm<=900;mm++){
   const u=4096*mm/900,len=mm%100===0?77:mm%10===0?55:mm%5===0?36:22;
   c.beginPath();c.moveTo(u,170);c.lineTo(u,170-len);c.stroke();
   if(mm%100===0&&mm>0)c.fillText(String(mm),u,48);
  }
 });
 box(root,[908,32,5],[x0+450,y-67,21.5],m.metal);
 panel(root,[900,28],[x0+450,y-67,24.1],scale);
 box(root,[.7,33,1],[x0,y-67,25],colors.red);

 // Electronic manual pulse-generator wheel, driving the 5 mm lead screw.
 // 50 mm/rev is the command increment; motion is limited to 120 mm/s.
 h.housing(root,[140,112,64],[520,-237,38],colors.navy,6);
 box(root,[136,108,2],[520,-237,71],colors.cream);
 const wheel=h.dialKnob(root,[520,-248,77.3],18);register('range',wheel,['turn']);
 const command=texture(900,140,()=>{});
 panel(root,[111,17],[520,-215,72.2],command);
 h.cable(root,[[520,-185,49],[551,-167,20],[534,-163,22],[523,y,37]],m.rubber,2);
 for(const x of [-494,-375]){cylinder(root,6,5,[x,43,94],m.metal);cylinder(root,3.6,5,[x,43,98],m.rubber);}
 h.cable(root,[[x0-37,y,z],[x0-70,y+20,77],[-583,-5,23],[-518,20,28],[-494,43,101]],m.rubber,2.1);
 const refMat=st.mat('#b49147',.05,.6),rxMat=st.mat('#366e80',.05,.6);
 h.cable(root,[[-375,43,101],[-340,10,37],[-237,-7,23],[-164,25,122]],refMat,2.1);
 let lastWire='',wire=null;
 function update() {
  const r=readDisplay();carriage.position.set(x0+s.positionMm,y,0);slide.position.y=s.lateralMm;
  h.spin(lateral,s.lateralMm/G.lateralRate*TAU);h.spin(wheel,s.commandedMm/G.rangeRate*TAU);
  lead.rotation.x=-s.positionMm/G.lead*TAU;
  if(readout) {
   const c=readout.canvas.getContext('2d');c.fillStyle='#d6e2ce';c.fillRect(0,0,1200,380);c.fillStyle='#1e3b39';c.textBaseline='middle';c.textAlign='center';
   c.font='bold 83px monospace';c.fillText('X = '+r.axialMm.toFixed(1)+' mm',600,90);
   c.font='62px monospace';c.fillText('Y = '+(r.lateralMm<0?'':'+')+r.lateralMm.toFixed(1)+' mm',600,199);
   c.font='31px sans-serif';readout.texture.needsUpdate=true;
  }
  if(command){const c=command.canvas.getContext('2d');c.fillStyle='#203b47';c.fillRect(0,0,900,140);c.fillStyle='#edf0d6';c.font='75px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText('SET '+s.commandedMm.toFixed(1)+' mm',450,73);command.texture.needsUpdate=true;}
  const key=s.positionMm.toFixed(5)+':'+s.lateralMm.toFixed(5);
  if(key!==lastWire) {
   lastWire=key;const x=x0+s.positionMm,yy=y+s.lateralMm;
   const points=[[x+37,yy,z],[x+60,yy+33,99],[x+94,-60,30],[222,-36,24],[296,-4,36],[290,25,122]].map(p=>new THREE.Vector3(...p));
   const geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),70,2.1,10,false);
   if(wire){wire.geometry.dispose();wire.geometry=geometry;}else wire=st.mesh(root,geometry,rxMat);
  }
 }
 return {update,contactSurfaces:{crossBearings,crossNut}};
}
