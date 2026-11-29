import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,FRONT,counterView,sourceView,opticsView,driveView,signalView} from './ratio-geometry.js';
export {FRONT,counterView,sourceView,opticsView,driveView,signalView};

export function makeRatioRenderer(canvas,s,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage;
 const navy=stage.mat('#244853',.5,.36),cream=stage.mat('#e2ded1',.12,.65);
 const teal=stage.mat('#267c83',.4,.45),amber=stage.mat('#bd8b37',.4,.45);
 const glass=stage.mat('#aacfd6',.1,.12);glass.transparent=true;glass.opacity=.24;glass.depthWrite=false;
 const controls={},objects={},displays=[];
 const label=(text,size,pos,color='#223a45',axis='z')=>h.print(root,text,size,pos,color,axis);
 function knob(id,pos,r=12,parent=root,axis='z') {
  const k=stage.knob(parent,pos,r,axis);controls[id]=k;register(id,k,['turn']);return k;
 }
 function button(id,pos,color=m.rubber,r=8,parent=root) {
  cylinder(parent,r+2,2,[pos[0],pos[1],pos[2]-2],m.metal);
  const b=cylinder(parent,r,4,pos,color);register(id,b,['press']);controls[id]=b;return b;
 }
 function bored(parent,size,pos,holes) {
  const [length,width,height]=size,sh=new THREE.Shape();
  sh.moveTo(-height/2,-width/2);sh.lineTo(height/2,-width/2);sh.lineTo(height/2,width/2);sh.lineTo(-height/2,width/2);sh.closePath();
  for(const [y,z,r] of holes){const hole=new THREE.Path();hole.absarc(-z,y,r,0,Math.PI*2,true);sh.holes.push(hole);}
  const geom=new THREE.ExtrudeGeometry(sh,{depth:length,bevelEnabled:false,curveSegments:24});geom.translate(0,0,-length/2);geom.rotateY(Math.PI/2);
  return mesh(parent,geom,m.black,pos);
 }
 function enclosure(center,size,top,title) {
  h.housing(root,[size[0],size[1],top-6],[center[0],center[1],(top+6)/2],navy,7);
  box(root,[size[0]-5,size[1]-5,2],[center[0],center[1],top+1],cream);
  label(title,[size[0]-25,11],[center[0],center[1]+size[1]/2-13,top+2.2]);
 }
 function display(pos,size,draw) {
  box(root,[size[0]+5,size[1]+5,2],[pos[0],pos[1],pos[2]-1.5],m.black);
  const tex=texture(1200,Math.round(1200*size[1]/size[0]),()=>{});
  if(tex){const p=panel(root,size,pos,tex);p.castShadow=false;displays.push({tex,draw});}
 }
 box(root,[1100,740,28],[560,-40,-14],m.bench);
 box(root,[1090,13,24],[560,324,-1],m.black);
 label('DUAL-LASER  /  COMMON-PATH MICHELSON',[405,16],[484,267,.3]);
 label('R: H polarisation     X: V polarisation',[288,11],[467,243,.3]);

 // Two independent laser heads and an actual polarising input combiner.
 function laser(channel,pos,axis) {
  const [x,y,z]=pos,isR=channel==='R';
  box(root,isR?[126,94,6]:[98,140,6],[x,y,3],m.rubber);
  box(root,isR?[126,94,16]:[98,140,16],[x,y,14],navy);
  for(const offset of [-29,29]) {
   const px=x+(isR?offset:0),py=y+(isR?0:offset);
   cylinder(root,5,99,[px,py,71.5],m.steel);box(root,[26,28,10],[px,py,126],m.black);
  }
  cylinder(root,14,90,pos,m.black,axis);
  for(let offset=-38;offset<=32;offset+=7)
   ring(root,14,15,.8,[x+(isR?offset:0),y+(isR?0:offset),z],m.black,axis==='y'?'z':axis).rotation.x+=axis==='y'?Math.PI/2:0;
  // Output apertures point towards the common launch (reference +X, test +Y).
  cylinder(root,11,6,[x+(isR?48:0),y+(isR?0:48),z],m.metal,axis);
  cylinder(root,7,1,[x+(isR?51.5:0),y+(isR?0:51.5),z],glass,axis);
  const p=isR?[x-35,y-32,26]:[x-31,y-38,26];
  button('source:'+channel,p,isR?teal:amber,7);
  label(isR?'R POWER':'X POWER',[40,7],[p[0],p[1]+(isR?-11:14),22.4],'#edf0e7');
  // Nameplates are on the unobstructed near edge, not behind support posts.
  const plate=isR?[x+21,y-25,22.5]:[x,y-61,22.5];
  box(root,[isR?76:90,15,.4],plate,cream);
  label(isR?'R  632.800 nm':'X  UNKNOWN',[isR?73:87,10],[plate[0],plate[1],plate[2]+.25]);
  label(isR?'H':'V',[9,8],[x+(isR?0:32),y+(isR?32:-38),22.4],'#edf0e7');
 }
 laser('R',[221,0,145],'x');laser('X',[340,-146,145],'y');
 function cube(pos,title,angle) {
  const [x,y,z]=pos;
  box(root,[42,42,6],[x,y,3],m.rubber);
  box(root,[42,42,8],[x,y,10],m.black);cylinder(root,4,112.5,[x,y,70.25],m.steel);
  box(root,[30,30,3],[x,y,z-17],m.black);box(root,[26,26,26],pos,glass);
  const diagonal=box(root,[.6,34,25],pos,glass);diagonal.rotation.z=angle;
  for(const xx of [-16,16])for(const yy of [-16,16])cylinder(root,1.5,32,[x+xx,y+yy,z],m.metal);
  label(title,[82,9],[x,y-37,.3]);
 }
 cube(G.combiner,'PBS  H + V',-Math.PI/4);
 cube(G.splitter,'50:50  NPBS',-Math.PI/4);
 cube(G.analyzer,'PBS  R / X',Math.PI/4);
 // Common alignment aperture: a bored tube and a plane protective window,
 // not an unmodelled powered lens. Both lasers are already mode matched.
 ring(root,9,11,18,[420,0,145],m.black,'x');cylinder(root,9,1,[430,0,145],glass,'x');
 cylinder(root,4,111,[420,0,69.5],m.steel);box(root,[17,20,10],[420,0,130],m.black);
 box(root,[30,36,8],[420,0,10],m.black);box(root,[30,36,6],[420,0,3],m.rubber);

 // Finite rails, pierced bearings, lead screw, carriage and hard end stops.
 for(const x of [690,790])for(const y of [-31,31]) {
  cylinder(root,9,6,[x,y,3],m.rubber);cylinder(root,6,28,[x,y,20],m.steel);
 }
 box(root,[135,91,16],[740,0,42],navy);
 const holes=[[-18,0,G.railBore],[18,0,G.railBore],[0,-4,G.screwBore]];
 for(const y of [-18,18])cylinder(root,G.railRadius,120,[740,y,60],m.steel,'x');
 cylinder(root,G.screwRadius,150,[754,0,56],m.metal,'x');
 for(const sign of [-1,1])bored(root,G.stopSize,[740+sign*G.stopOffset,0,G.carriageZ],holes);
 const carriage=new THREE.Group();root.add(carriage);objects.carriage=carriage;
 bored(carriage,G.carriageSize,[0,0,G.carriageZ],holes);
 box(carriage,[35,43,4],[0,0,70],m.metal);cylinder(carriage,5,42,[0,0,93],m.steel);
 box(root,[62,68,35],[824,0,17.5],m.black);
 h.housing(root,[62,68,48],[824,0,65],navy,5);
 cylinder(root,4,22,[787,0,56],m.steel,'x');
 const rotor=stage.knob(root,[859,0,67],15,'x');objects.rotor=rotor;
 label('GEARED DC SCAN',[113,9],[740,-40,50.2],'#edf0e7');
 label('NO POSITION ENCODER',[131,8],[795,-65,.3]);
 // Visible screw thread is a genuine 0.5 mm pitch, outside the carriage bore.
 const pts=[];for(let i=0;i<=768;i++){const x=781+12*i/768,a=2*Math.PI*(x-781)/G.screwPitch;pts.push(new THREE.Vector3(x,2.02*Math.cos(a),56+2.02*Math.sin(a)));}
 const thread=mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),768,.10,5,false),m.steel);objects.thread=thread;

 function mirror(id,parent,pos,fixed) {
  const mount=new THREE.Group();parent.add(mount);mount.position.set(...pos);if(fixed)mount.rotation.z=Math.PI/2;
  box(mount,[6,61,62],[18,0,0],m.black);
  box(mount,[29,43,4],[8,0,-29],m.black);
  const cell=new THREE.Group();mount.add(cell);
  ring(cell,23.8,26,8,[4.3,0,0],m.black,'x');cylinder(cell,23.7,.6,[.3,0,0],m.steel,'x');
  const links=[];
  for(const [u,v] of [[-19,0],[10,17],[10,-17]]) {
   const link=cylinder(mount,1.2,1,[0,0,0],m.steel);links.push({link,u,v});
   mesh(cell,new THREE.SphereGeometry(1.6,16,8),m.metal,[9,u,v]);
  }
  for(const [axis,y] of [['u',-17],['v',17]]) {
   cylinder(mount,2,12,[18,y,36],m.steel);
   knob(id+':'+axis,[18,y,44],6,mount);
   h.print(mount,axis.toUpperCase(),[7,6],[9,y,48.7]);
  }
  const shutter=new THREE.Group();mount.add(shutter);
  cylinder(shutter,25,1.1,[-3.5,0,0],m.black,'x');
  box(shutter,[7,12,10],[-3.5,-28,0],m.rubber);register(id+':shutter',shutter,['press']);
  box(mount,[4,88,3],[-3.5,-28,-29],m.metal);
  objects[id]={mount,cell,links,shutter};
 }
 mirror('moving',carriage,[0,0,145],false);
 box(root,[57,57,6],[530,170,3],m.rubber);
 box(root,[57,57,8],[530,170,10],m.black);cylinder(root,5,100,[530,170,64],m.steel);
 mirror('fixed',root,G.fixed,true);
 label('FIXED ARM',[90,10],[530,215,.3]);

 // Each separated output has a 90/10 pickoff: fast small-area photodiode and
 // short-exposure monochrome camera at matched conjugate planes.
 for(const channel of ['R','X']) {
  const p=channel==='R'?G.detectorR:G.detectorX,[x,y,z]=p,axis=channel==='R'?'x':'y';
  box(root,[48,48,6],[x,y,3],m.rubber);
  box(root,[48,48,8],[x,y,10],m.black);cylinder(root,5,114,[x,y,71],m.steel);
  const shell=bored(root,[38,38,34],[x,y,z],[[0,0,7]]);shell.material=navy;
  if(channel==='X')shell.rotation.z=Math.PI/2;
  const port=ring(root,7,10,10,[x+(channel==='R'?-24:0),y+(channel==='X'?24:0),z],m.black,axis==='y'?'z':axis);
  if(axis==='y')port.rotation.x=Math.PI/2;
  cylinder(root,7,.4,[x,y,z],m.ink,axis);
  cylinder(root,7,1,[x+(channel==='R'?-29.5:0),y+(channel==='X'?29.5:0),z],glass,axis);
  label(channel+'  PD + CAM',[35,8],[x,y,z+17.2],'#edf0e7');
 }

 // Native counter: two independent rising-edge counters, one physical gate.
 enclosure([700,-304],[464,178],80,'SIMULTANEOUS  FRINGE  COUNTER');
 for(const [channel,x] of [['R',591],['X',809]]) {
  display([x,-285,84],[196,82],(c,r)=>{
   const w=c.canvas.width,H=c.canvas.height;
   c.fillStyle='#d0dfc1';c.fillRect(0,0,w,H);c.fillStyle='#203c33';
   c.textAlign='left';c.textBaseline='middle';c.font=`bold ${H*.095}px sans-serif`;
   c.fillText(channel==='R'?'R  |  632.800 nm':'X  |  TEST LASER',w*.05,H*.13);
   c.font=`bold ${H*.39}px monospace`;c.textAlign='right';
   c.fillText(String(r[channel]).padStart(6,'0'),w*.95,H*.48,w*.91);
   c.font=`${H*.092}px sans-serif`;c.textAlign='left';
   c.fillText('N_'+channel+'   rising edges',w*.05,H*.76);
   c.fillText('PD  '+r[channel==='R'?'voltageR':'voltageX'].toFixed(3)+' V',w*.05,H*.90);
   if(r.overflow){c.fillStyle='#9a3529';c.fillText('OVERFLOW',w*.52,H*.9);}
  });
 }
 button('counter:gate',[552,-359,86],teal,9);
 button('counter:reset',[623,-359,86],m.rubber,9);
 label('GATE',[51,9],[552,-381,82.3]);label('CLEAR',[48,9],[623,-381,82.3]);
 display([790,-359,84],[214,31],(c,r)=>{
  const w=c.canvas.width,H=c.canvas.height;c.fillStyle=r.gate?'#d0dfc1':'#afbbb0';c.fillRect(0,0,w,H);
  c.fillStyle='#203c33';c.textAlign='center';c.textBaseline='middle';
  c.font=`bold ${H*.34}px monospace`;c.fillText(r.gate?'GATE OPEN  /  COUNTING':'GATE CLOSED  /  HOLD',w/2,H*.30);
  c.font=`${H*.28}px monospace`;c.fillText('COMMON TIME  '+r.elapsed.toFixed(2)+' s',w/2,H*.75);
 });

 // Motor controls are dimensionless electrical settings, not a length ruler.
 enclosure([937,151],[222,196],80,'SCAN DRIVE  /  DC MOTOR');
 display([937,192,84],[190,52],(c,r)=>{
  const w=c.canvas.width,H=c.canvas.height;c.fillStyle='#d0dfc1';c.fillRect(0,0,w,H);c.fillStyle='#203c33';
  c.textAlign='center';c.textBaseline='middle';c.font=`bold ${H*.32}px monospace`;
  c.fillText(r.speed.toFixed(1)+' % DRIVE',w/2,H*.30);
  c.font=`${H*.22}px sans-serif`;
  c.fillText((r.running?'RUN':'STOP')+'   '+(r.direction===1?'FORWARD':'REVERSE')+(r.limit?'   LIMIT':''),w/2,H*.77);
 });
 knob('scan:speed',[937,115,87],20);
 button('scan:run',[866,118,86],teal,9);button('scan:direction',[1008,118,86],m.rubber,9);
 label('RUN / STOP',[56,8],[866,92,82.3]);label('REVERSE',[52,8],[1008,92,82.3]);
 label('10-turn SPEED',[100,9],[937,65,82.3]);

 // Camera previews and rolling, physically sampled AC photodiode waveforms.
 enclosure([952,-94],[226,173],88,'R / X   SIGNAL MONITOR');
 const cameraTextures={};
 for(const [channel,x] of [['R',901],['X',1003]]) {
  box(root,[78,67,2],[x,-66,91],m.black);
  const tex=texture(160,160,()=>{});cameraTextures[channel]=tex;
  if(tex){const p=panel(root,[61,61],[x,-66,92.2],tex);p.castShadow=false;}
  label(channel,[10,8],[x-42,-66,90.3],channel==='R'?'#267c83':'#946921');
 }
 display([952,-139,92.2],[202,55],c=>{
  const w=c.canvas.width,H=c.canvas.height;c.fillStyle='#13242d';c.fillRect(0,0,w,H);
  c.strokeStyle='#3d5158';c.lineWidth=1;
  for(let i=0;i<=8;i++){c.beginPath();c.moveTo(i*w/8,0);c.lineTo(i*w/8,H);c.stroke();}
  for(let i=0;i<=4;i++){c.beginPath();c.moveTo(0,i*H/4);c.lineTo(w,i*H/4);c.stroke();}
  for(const channel of ['R','X']) {
   c.strokeStyle=channel==='R'?'#64d7dd':'#ffcf6e';c.lineWidth=2.6;c.beginPath();let started=false;
   for(const p of s.history) {
    const x=(p.t-s.time+.4)/.4*w;if(x<0)continue;
    const y=H*(.5-p[channel]/1.6);
    if(started)c.lineTo(x,y);else{c.moveTo(x,y);started=true;}
   }
   c.stroke();
  }
 });
 label('0.05 s/div   |   0.4 V/div   |   AC',[202,7],[952,-174,90.3]);
 // Separate electrical cables terminate on the sides, never over the displays.
 for(const [channel,end] of [['R',[610,-213,57]],['X',[670,-213,57]]]) {
  const p=channel==='R'?G.detectorR:G.detectorX;
  h.cable(root,[[p[0]+19,p[1],145],[p[0]+36,p[1]-15,90],[p[0]+43,p[1]-8,18],[end[0],end[1]+22,18],end],m.rubber,1.5);
 }
 h.cable(root,[[855,21,65],[878,37,20],[875,47,17],[890,55,48]],m.rubber,2.2);
 h.cable(root,[[918,-210,40],[1000,-198,14],[1080,-181,15],[1067,-90,38]],m.rubber,1.5);

 thread.geometry.translate(0,0,-56);thread.position.z=56;
 let lastCamera='';
 function draw() {
  const r=read();
  for(const d of displays){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
  const key=JSON.stringify([s.q,s.arms,s.sources]);
  if(key!==lastCamera) {
   lastCamera=key;
   for(const channel of ['R','X']) {
    const tex=cameraTextures[channel];if(!tex)continue;
    const {values,count}=read.image(channel,160,16),c=tex.canvas.getContext('2d'),image=c.createImageData(count,count);
    for(let i=0;i<values.length;i++) {
     const level=14+232*(1-Math.exp(-values[i]/38));
     image.data[4*i]=image.data[4*i+1]=image.data[4*i+2]=level;image.data[4*i+3]=255;
    }
    c.putImageData(image,0,0);c.strokeStyle='#bfc4be';c.lineWidth=1;
    for(const sign of [-1,1]){c.beginPath();c.moveTo(80+sign*3,80);c.lineTo(80+sign*8,80);c.moveTo(80,80+sign*3);c.lineTo(80,80+sign*8);c.stroke();}
    tex.texture.needsUpdate=true;
   }
  }
 }
 function render(view) {
  carriage.position.x=G.moving[0]+s.q;
  for(const id of ['moving','fixed']) {
   const o=objects[id],a=s.arms[id];
   // The fixed arm's local transverse axis is reversed by the folding splitter.
   o.cell.rotation.set(0,a.tiltV,(id==='fixed'?1:-1)*a.tiltU,'ZYX');
   o.shutter.position.y=a.open?-59:0;
   for(const item of o.links) {
    const start=new THREE.Vector3(9,item.u,item.v).applyEuler(o.cell.rotation),end=new THREE.Vector3(15,item.u,item.v),d=end.clone().sub(start);
    item.link.position.copy(start.clone().add(end).multiplyScalar(.5));item.link.scale.z=d.length();
    item.link.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d.normalize());
   }
   for(const axis of ['u','v'])h.spin(controls[id+':'+axis],-2*Math.PI*a[axis==='u'?'tiltU':'tiltV']/G.tiltPitch);
  }
  h.spin(controls['scan:speed'],-2*Math.PI*s.speed/G.speedPitch);
  h.spin(rotor,-2*Math.PI*s.drive/(G.screwPitch/G.gearbox));
  thread.rotation.x=-2*Math.PI*s.drive/G.screwPitch;
  controls['source:R'].material=s.sources.R?teal:m.rubber;
  controls['source:X'].material=s.sources.X?amber:m.rubber;
  controls['counter:gate'].material=s.gate?amber:teal;
  controls['scan:run'].material=s.running?amber:teal;
  draw();stage.render(view);
 }
 return {...stage,objects,render,audit:()=>read.audit()};
}
