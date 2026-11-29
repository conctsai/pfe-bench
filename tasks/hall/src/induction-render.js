import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {COIL} from './physics.js';
import {CALIBRATION,PICKUP,V1_DIV,V2_DIV,TIME_DIV} from './induction-physics.js';
import {FIXED,CONTROLS,FRONT,armGeometry} from './induction-geometry.js';
export {FRONT};

export function makeInductionRenderer(canvas,s,renderSize=[2560,1440],read) {
 const st=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,texture,panel,register}=st,h=hardware(st);
 const copper=st.mat('#b36b37',.65,.35),red=st.mat('#aa3631',.3,.5),ivory=st.mat('#e9e2c7',0,.72);
 st.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(40,0,110);Object.assign(o.shadow.camera,{left:-450,right:450,top:350,bottom:-350});o.shadow.normalBias=.12;}});
 for(const f of FIXED)box(root,f.size,f.p,m[f.material]);
 for(const x of [153,417])for(const y of [-30,45])cylinder(root,7,8,[x,y,84],m.rubber);
 for(const x of [153,417])for(const y of [-55,35])cylinder(root,7,6,[x,y,3],m.rubber);
 for(const x of [-169,99])for(const y of [-137,-110])cylinder(root,5,4,[x,y,2],m.rubber);
 for(const x of [-108,108]) {
  box(root,[36,42,10],[x,108,5],m.black);cylinder(root,4,228,[x,108,124],m.steel);
  for(const z of [115,205])box(root,[20,25,8],[x,96,z],m.black);
 }
 for(const [j,z] of [115,205].entries()) {
  ring(root,COIL.inner,COIL.outer,COIL.depth,[0,0,z],copper,'z');
  for(const dz of [-8,8])ring(root,80.5,101,2,[0,0,z+dz],m.black,'z');
  for(let k=0;k<24;k++)ring(root,98,98.25,.34,[0,0,z-7+(k+.5)*14/24],copper,'z');
  box(root,[82,3,14],[0,-100,z],m.black);
  h.print(root,j?'U   I+  CW ↻':'L   I+  CCW ↶',[78,10],[0,-101.6,z],'#f1e6c9','y');
  h.print(root,j?'↻':'↶',[22,12],[0,-88,z+9.1],'#efe7d3');
  for(const [x,color,mark] of [[72,red,'+'],[-72,m.black,'−']]) {
   h.terminal(root,[x,-62,z+9],color);
   h.print(root,mark,[9,8],[x+10,-64,z+10],'#e9e4d4');
  }
 }
 // Two guide shafts, sleeve bearings and real lead screw; all dimensions are mm.
 for(const y of [-18,18])cylinder(root,3,234,[-150,y,129],m.steel);
 const screw=new THREE.Group();screw.position.set(-168,0,129);root.add(screw);
 cylinder(screw,2.35,228,[0,0,0],m.metal);
 const helix=Array.from({length:2281},(_,i)=>{const z=-114+i*.1,a=z*Math.PI;return new THREE.Vector3(2.6*Math.cos(a),2.6*Math.sin(a),z);});
 st.mesh(screw,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),2280,.3,5,false),m.steel);
 cylinder(root,10,22,[-168,0,27],m.black);
 const carriage=new THREE.Group();root.add(carriage);register('carriage',carriage,['pick']);
 for(const y of [-18,18])ring(carriage,3.2,7,14,[-150,y,0],m.blue,'z');
 box(carriage,[14,22,10],[-150,0,0],m.blue);
 ring(carriage,2.7,6,10,[-168,0,0],ivory,'z');box(carriage,[12,6,6],[-162,0,0],m.blue);
 const arm=armGeometry({z:0});box(carriage,arm.size,arm.p,ivory);
 cylinder(carriage,1.7,4,[0,0,-1.5],ivory);
 ring(carriage,3.4,3.82,4.6,[0,0,PICKUP.offset],ivory,'z');
 ring(carriage,PICKUP.inner,PICKUP.outer,PICKUP.length,[0,0,PICKUP.offset],copper,'z');
 for(const dz of [-2.8,2.8])ring(carriage,3.35,4.8,.5,[0,0,PICKUP.offset+dz],m.blue,'z');
 for(const [y,color] of [[-.5,red],[.5,m.black]]) {
  cylinder(carriage,.42,.7,[4.1,y,PICKUP.offset+3],color);
  h.cable(carriage,[[4.1,y,PICKUP.offset+3],[5,y-1,PICKUP.offset+2],[4,-2,PICKUP.offset]],color,.18);
 }
 box(carriage,[23,.6,10],[19,-5,7],m.black);
 h.print(carriage,'P+  n↑',[22,8],[19,-5.35,7],'#f0e8cc','y');
 box(carriage,[12,.4,.35],[-179,-11,0],red);
 const ruler=texture(240,1150,c=>{
  c.fillStyle='#e7e4d4';c.fillRect(0,0,240,1150);c.strokeStyle='#25343c';c.fillStyle='#25343c';c.lineWidth=2;c.textAlign='left';
  for(let z=130;z<=194;z++){const y=(194-z)/64*1150;c.beginPath();c.moveTo(160,y);c.lineTo(z%5===0?95:128,y);c.stroke();if(z%10===0){c.font='42px sans-serif';c.fillText(z,8,y+15);}}
 });panel(root,[14,64],[-185,-10,162],ruler,'y');
 const stageLCD=texture(900,250,()=>{});panel(root,[132,37],[-111,-146.7,79],stageLCD,'y');
 const cal=texture(1080,680,c=>{
  c.fillStyle='#ece6d5';c.fillRect(0,0,1080,680);c.fillStyle='#253d49';c.textAlign='left';
  const lines=['P240  /  CALIBRATION','NA  '+CALIBRATION.areaMM2.toFixed(1)+' mm²·turn  ±0.15%',
   'Winding Ø7.76–8.24 mm','Axial length 4.00 mm','Centre Δz +1.20 ±0.02 mm',
   'n +Z   RED + / BLACK −','Shunt 0.5000 Ω  ±0.10%','Rp 37 Ω   CH2 input 1 MΩ','Z datum: bench top'];
  lines.forEach((v,i)=>{c.font=(i===0?'bold 53':'42')+'px sans-serif';c.fillText(v,28,66+i*70);});
 });panel(root,[139,89],[40,-146.7,60],cal,'y');
 h.print(root,'KEYED Z AXIS',[86,10],[-84,-146.8,29],'#d7e3e4','y');
 h.print(root,'AC POWER  /  SERIES OPPOSING',[275,7],[284,-75.8,77],'#e4e9de','y');
 for(const [x,color,mark] of [[418,red,'+'],[431,m.black,'−']]) {
  cylinder(root,4,7,[x,-79,30],color,'y');cylinder(root,1.7,1,[x,-83,30],m.ink,'y');
  h.print(root,mark,[7,7],[x,-79.5,40],'#e8e3d5','y');
 }
 const sourceLCD=texture(1380,160,()=>{});panel(root,[224,23],[300,-75.7,60],sourceLCD,'y');
 const scopeTex=texture(1600,820,()=>{});panel(root,[276,135],[281,-45.65,208],scopeTex,'y');
 const knobs={};
 for(const [id,c] of Object.entries(CONTROLS)) {
  knobs[id]=st.knob(root,c.p,id==='height'?11:9,'y');register(id,knobs[id],[c.type]);
  h.print(root,c.label,[id==='height'?74:56,9],[c.p[0],c.p[1]+2.9,id==='height'?16:c.p[2]+17],'#e1e8dd','y');
 }
 for(const [z,txt] of [[129,'1'],[105,'2']]) {
  cylinder(root,4,7,[425,-49,z],m.steel,'y');cylinder(root,2,1,[425,-53,z],m.ink,'y');
  h.print(root,txt,[7,7],[416,-49.5,z],'#d6e2d9','y');
 }
 box(root,[50,35,18],[460,-72,12],m.black);
 h.print(root,'0.5000 Ω',[44,8],[460,-59,21.1],'#e7dfc8');
 h.print(root,'0.5000 Ω',[44,10],[460,-89.65,12],'#e7dfc8','y');
 const sh1=h.terminal(root,[447,-72,21],red),sh2=h.terminal(root,[474,-72,21],m.black);
 h.cable(root,[[418,-83,30],[420,-116,29],[125,-120,32],[121,-96,90],[118,-76,130],[72,-62,136]],red,1.35);
 h.cable(root,[[-72,-62,136],[-112,-76,144],[-114,-80,213],[-72,-62,226]],m.rubber,1.35);
 h.cable(root,[[72,-62,226],[126,-90,219],[148,-105,28],[445,-115,24],sh1],m.rubber,1.35);
 h.cable(root,[sh2,[488,-114,25],[434,-120,26],[431,-80,30]],m.rubber,1.35);
 h.cable(root,[[425,-53,129],[449,-113,96],[460,-107,42],sh1],m.rubber,1.1);
 const pickupPath=z=>[[4,-2,z+1.2],[-25,-4,z-2],[-148,-5,z-2],[-197,-38,z-7],[-210,-70,65],
  [-210,-170,15],[-120,-190,8],[0,-190,8],[200,-190,8],[365,-185,10],[410,-135,35],[425,-54,105]];
 const pickupCable=h.cable(root,pickupPath(s.z),m.rubber,.72);
 let cableZ=null;
 function repaint(tex,fn){if(tex){fn(tex.canvas.getContext('2d'));tex.texture.needsUpdate=true;}}
 function update() {
  const r=read();carriage.position.z=s.z;screw.rotation.z=-s.z*Math.PI;
  if(cableZ!==s.z) {
   const p=pickupPath(s.z).map(v=>new THREE.Vector3(...v));
   pickupCable.geometry.dispose();pickupCable.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p),160,.72,8,false);cableZ=s.z;
  }
  for(const [id,k] of Object.entries(knobs)) {
   const a=id==='height'?s.zCommand/2*2*Math.PI:id==='amplitude'?s.amplitude/10*2*Math.PI:id==='frequency'?s.frequency/10*2*Math.PI:
    id==='power'?(s.power?Math.PI/2:0):id==='pickupReverse'?(s.pickupReverse?Math.PI/2:0):s[id+'Position']*Math.PI/2;
   h.spin(k,-a);
  }
  repaint(stageLCD,c=>{
   c.fillStyle='#c4d3bc';c.fillRect(0,0,900,250);c.fillStyle='#17362d';c.textAlign='left';
   c.font='58px monospace';c.fillText('Z '+r.z.toFixed(2)+' mm',24,88);
   c.font='36px monospace';c.fillText('SET '+r.zCommand.toFixed(2)+'  '+(r.moving?'MOVING':'HOLD'),24,155);
   c.font='31px sans-serif';c.fillText('134–188 mm  /  carriage datum',24,216);
  });
  repaint(sourceLCD,c=>{
   c.fillStyle='#c1cebd';c.fillRect(0,0,1380,160);c.fillStyle='#19372f';c.font='62px monospace';c.textAlign='center';
   c.fillText(s.amplitude.toFixed(2)+' Vpk  '+s.frequency.toFixed(2)+' Hz  '+(s.power?'ON':'OFF'),690,108);
  });
  repaint(scopeTex,c=>drawScope(c,r));
 }
 return {...st,audit:()=>read.audit(),render(view){update();st.render(view);}};
}

function drawScope(c,r) {
 const q=r.scope,W=1600,H=820,yellow='#ffdf63',cyan='#6ee6f2';
 c.fillStyle='#101f2b';c.fillRect(0,0,W,H);c.textAlign='left';c.textBaseline='alphabetic';
 c.font='35px monospace';c.fillStyle=yellow;c.fillText('CH1 +SHUNT   '+q.div1.toFixed(3)+' V/div',24,46);
 c.fillStyle=cyan;c.fillText('CH2 P'+(r.polarity>0?'+':'−')+'   '+(q.div2*1000).toFixed(3)+' mV/div',838,46);
 const v1=q.clip1?'CLIP':q.vpp1===null?'—':q.vpp1.toFixed(4)+' V';
 const v2=q.clip2?'CLIP':q.vpp2===null?'—':(q.vpp2*1000).toFixed(3)+' mV';
 c.font='46px monospace';c.fillStyle=yellow;c.fillText('Vpp '+v1,24,108);c.fillStyle=cyan;c.fillText('Vpp '+v2,838,108);
 const left=75,top=154,width=1470,height=424;
 c.strokeStyle='#38525c';c.lineWidth=1.3;
 for(let j=0;j<=10;j++){const x=left+j*width/10;c.beginPath();c.moveTo(x,top);c.lineTo(x,top+height);c.stroke();}
 for(let j=0;j<=8;j++){const y=top+j*height/8;c.beginPath();c.moveTo(left,y);c.lineTo(left+width,y);c.stroke();}
 c.strokeStyle='#839494';c.beginPath();c.moveTo(left,top+height/2);c.lineTo(left+width,top+height/2);c.stroke();
 for(const [key,div,color] of [['v1',q.div1,yellow],['v2',q.div2,cyan]]) {
  c.strokeStyle=color;c.lineWidth=3.2;c.beginPath();let first=true;
  for(const p of q.points) {
   const x=left+p.t/q.span*width,y=top+height/2-Math.max(-4,Math.min(4,p[key]/div))*height/8;
   if(first){c.moveTo(x,y);first=false;}else c.lineTo(x,y);
  }c.stroke();
 }
 c.fillStyle='#d6e4e4';c.font='31px monospace';c.fillText('0',24,top+height/2+10);
 c.fillText('CH1 ↑   DC   10 kSa/s',76,625);c.fillText((q.timeDiv*1000).toFixed(2)+' ms/div',1160,625);
 c.font='46px monospace';c.fillText((q.frequency===null?'—':q.frequency.toFixed(2))+' Hz',25,700);
 c.fillText('Δφ(2−1) '+(q.phase===null?'—':(q.phase>=0?'+':'')+q.phase.toFixed(1)+'°'),748,700);
 c.font='41px monospace';c.fillText('I rms '+(q.currentRMS===null?'—':q.currentRMS.toFixed(4)+' A'),25,779);
 c.font='31px monospace';c.fillText('RUN   t '+r.time.toFixed(2)+' s',1090,779);
}
