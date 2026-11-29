import {THREE,createStage,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {FRONT,WIRE_LO,RULER,BRASS_RADIUS,GAUGE_PROBE,GAUGE_PROBE_LENGTH,BRAKE,STOP,GATE,
 TIMER,CONTROL,gaugeZ,gaugeControl,gaugeDisplay,weightHeight,guideSolids,shoeSolids,swingStops,gateSolids,
 vaneSolid,probeCenter,sideSign,rotated} from './geometry.js';
import {gateReading,gaugeReading} from './physics.js';

const TAU=2*Math.PI;
function instrumentFace(stage,parent,size,pos,texture){
 const p=stage.panel(parent,size,pos,texture,'y');
 if(p){p.castShadow=false;p.material.depthWrite=false;p.userData.ignoreRay=true;}
 return p;
}

function makeGauge(stage,h,s){
 const {root,box,cylinder,ring,bolt,knob,texture,materials:m,register}=stage;
 const z=gaugeZ(s),[dx,dy,dz]=gaugeDisplay(s),[kx,ky,kz]=gaugeControl(s);
 for(const sign of [-1,1]){
  ring(root,3.25,8.5,38,[sign*32,0,z],m.blue,'x');
  ring(root,3.02,5.3,5,[sign*14,0,z],m.steel,'x');
  cylinder(root,10,5,[sign*50,0,z],m.black,'x');
 }
 box(root,[128,11,14],[0,29,z],m.blue);
 for(const x of [-55,55])box(root,[14,29,14],[x,9,z],m.blue);
 box(root,[38,18,16],[-79,29,z],m.black);
 box(root,[14,90,13],[-104,75,z],m.blue);
 for(const x of [-47,47])bolt(root,[x,29,z+7.6],2.4);
 const probes=[-1,1].map(side=>cylinder(root,GAUGE_PROBE,GAUGE_PROBE_LENGTH,probeCenter(s.gap,side,z),m.steel,'x'));
 box(root,[34,26,22],[66,-7,z],m.black);
 const drive=knob(root,[kx,ky,kz],9,'y');
 register('gauge',drive,['turn']);
 
 box(root,[12,19,43],[dx,dy+11,dz-21],m.blue);
 const dial=s.instrument.gauge==='dial';
 if(dial){
  cylinder(root,35,14,[dx,dy+6,dz],m.black,'y');
  cylinder(root,32.8,1,[dx,dy-1.15,dz],m.steel,'y');
 }else{
  box(root,[78,19,38],[dx,dy+8,dz],m.black);
  box(root,[70,3,28],[dx,dy-2.2,dz],m.metal);
  for(const x of [-33,33])for(const v of [-13,13])bolt(root,[dx+x,dy-2.6,dz+v],1.5,'y');
 }
 const size=dial?[63,63]:[63,23],faceY=dial?dy-1.8:dy-3.9;
 const face=texture(720,dial?720:265,()=>{});
 const panel=instrumentFace(stage,root,size,[dx,faceY,dz],face);
 if(panel&&dial)panel.material.transparent=true;
 let previous;
 return ()=>{
  for(const [i,probe] of probes.entries())probe.position.set(...probeCenter(s.gap,sideSign(i),z));
  h.spin(drive,-TAU*s.gap/.5);
  const reading=gaugeReading(s);
  if(!face||reading===previous)return;
  previous=reading;
  const c=face.canvas.getContext('2d');
  if(!dial){
   c.fillStyle='#b9ccae';c.fillRect(0,0,720,265);
   c.fillStyle='#22352a';c.font='bold 140px monospace';c.fillText(reading.toFixed(3),50,181);
   c.font='52px sans-serif';c.fillText('mm',608,187);
   face.texture.needsUpdate=true;
   return;
  }
  c.clearRect(0,0,720,720);
  c.fillStyle='#efeadd';c.beginPath();c.arc(360,360,358,0,TAU);c.fill();
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=c.strokeStyle='#29333c';
  for(let i=0;i<100;i++){
   const t=i*TAU/100-Math.PI/2,long=i%10===0;
   c.beginPath();c.moveTo(360+337*Math.cos(t),360+337*Math.sin(t));
   c.lineTo(360+(long?303:324)*Math.cos(t),360+(long?303:324)*Math.sin(t));c.lineWidth=long?5:2;c.stroke();
   if(long){c.font='39px sans-serif';c.fillText(String(i),360+270*Math.cos(t),360+270*Math.sin(t));}
  }
  c.font='39px sans-serif';
  c.fillStyle='#263845';c.fillRect(281,553,158,64);
  c.fillStyle='#f4f2e6';c.font='38px monospace';c.fillText((Math.floor((reading+.000001)/.5)*.5).toFixed(1),360,586);
  const ticks=Math.round(reading/.005)%100,t=ticks*TAU/100-Math.PI/2;
  c.strokeStyle='#9e3d34';c.lineWidth=9;c.beginPath();c.moveTo(360-48*Math.cos(t),360-48*Math.sin(t));
  c.lineTo(360+315*Math.cos(t),360+315*Math.sin(t));c.stroke();
  c.beginPath();c.arc(360,360,22,0,TAU);c.fillStyle='#34414a';c.fill();
  face.texture.needsUpdate=true;
 };
}

function makeClock(stage,h,s){
 const {root,box,cylinder,bolt,materials:m,texture,register}=stage;
 const [x,y,z]=TIMER,drum=s.instrument.timer==='drum';
 const bodySize=drum?[176,112,97]:[160,84,88];
 box(root,bodySize,[x,y+bodySize[1]/2,z-12],drum?m.blue:m.black);
 box(root,[bodySize[0]-8,2,bodySize[2]-6],[x,y-1,z-12],m.metal);
 for(const a of [-1,1])for(const b of [-1,1])bolt(root,[x+a*(bodySize[0]/2-7),y-2,z-12+b*(bodySize[2]/2-7)],2,'y');
 for(const a of [-1,1])box(root,[24,20,50],[x+a*54,y+30,25],m.black);
 box(root,[128,2,44],[x,y-2.6,z+2],m.black);
 const tex=texture(1152,390,()=>{});
 instrumentFace(stage,root,[123,39],[x,y-4,z+2],tex);
 
 for(const [id,dx,label] of [['timer:start',-45,'START / STOP'],['timer:reset',45,'RESET']]){
  const button=cylinder(root,7,7,[x+dx,y-5,z-37],m.rubber,'y');
  register(id,button,['press']);
 }
 let previous='';
 return ()=>{
  const q=gateReading(s),key=JSON.stringify(q);
  if(!tex||key===previous)return;
  previous=key;
  const c=tex.canvas.getContext('2d');
  const value=q.elapsed.toFixed(q.places);
  if(drum){
   c.fillStyle='#282b2a';c.fillRect(0,0,1152,390);
   const drawDrums=(text,x,y,n)=>[...text.padStart(n,'0')].forEach((digit,i)=>{
    const dx=x+i*116,gradient=c.createLinearGradient(0,y,0,y+146);
    gradient.addColorStop(0,'#a5a698');gradient.addColorStop(.5,'#f9f3dd');gradient.addColorStop(1,'#a5a698');
    c.fillStyle=gradient;c.fillRect(dx,y,109,146);
    c.fillStyle='#232b2c';c.font='bold 116px monospace';c.textAlign='center';c.fillText(digit,dx+55,y+112);
   });
   drawDrums(value,42,30,5);
   c.fillStyle='#eee7d5';c.font='50px monospace';c.textAlign='left';
   c.fillText('s',900,140);
  }else{
   c.fillStyle='#c2d2b3';c.fillRect(0,0,1152,390);
   c.fillStyle='#21352d';c.font='bold 143px monospace';c.fillText(value+' s',30,150);

  }
  tex.texture.needsUpdate=true;
 };
}

export function makeTorsionRenderer(canvas,s,renderSize){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,box,cylinder,ring,bolt,knob,texture,panel,register,materials:m}=stage;
 const brass=new THREE.MeshStandardMaterial({color:'#c4a052',metalness:.72,roughness:.34});
 box(root,[930,615,38],[36,43,-19],m.bench);
 for(const x of [-381,453])for(const y of [-224,304]){
  box(root,[44,44,664],[x,y,-370],m.black);box(root,[60,60,7],[x,y,-706],m.rubber);
 }
 box(root,[1800,1400,14],[0,0,-716],m.bench);
 const towerTop=WIRE_LO+s.length+23;
 box(root,[128,118,16],[-105,112,8],m.black);
 box(root,[30,30,towerTop-14],[-105,112,(towerTop+14)/2],m.blue);
 box(root,[133,34,23],[-54,112,towerTop],m.blue);
 box(root,[31,122,23],[0,60,towerTop],m.blue);
 for(const x of [-152,-58])for(const y of [69,155])bolt(root,[x,y,16.7],4);
 for(const z of [gaugeZ(s),towerTop])bolt(root,[-105,95.8,z],3.2,'y');
 cylinder(root,9,23,[0,0,WIRE_LO+s.length+11.5],m.steel);
 ring(root,9,14,8,[0,0,WIRE_LO+s.length+15],m.black,'z');
 cylinder(root,s.diameter/2,s.length,[0,0,WIRE_LO+s.length/2],m.steel);
 box(root,[30,18,62],[0,0,31],m.blue);
 cylinder(root,46,13,[0,0,6.5],m.black);
 cylinder(root,15,40,[0,0,83],m.steel);
 ring(root,11,18,11,[0,0,92],m.black,'z');

 const rotor=new THREE.Group();root.add(rotor);
 cylinder(rotor,BRAKE.discRadius,BRAKE.discHeight,[0,0,BRAKE.z],m.steel);
 cylinder(rotor,13,61,[0,0,144],m.steel);
 cylinder(rotor,22,24,[0,0,149],m.black);
 cylinder(rotor,7,10,[0,0,179],m.steel);
 for(const a of [-1,1])for(const b of [-1,1])bolt(rotor,[a*12,b*12,161.6],2);
 box(rotor,[15,85,11],[0,-52,151],m.blue);
 const handle=cylinder(rotor,8,31,[0,-97,167],m.rubber);
 cylinder(rotor,7,1,[0,-97,183],m.steel);
 register('rotor',handle,['pick']);

 box(rotor,[54,6,6],[-28,0,STOP.z+4],m.steel);
 cylinder(rotor,STOP.pin,12,[-STOP.radius,0,STOP.z],m.black);
 for(const f of swingStops()){
  box(root,f.size,f.pos,m.black);
  box(root,[15,9,102],[f.pos[0],f.pos[1],51],m.blue);
 }
 box(root,[31,20,109],[0,49,54.5],m.blue);
 box(root,[28,22,6],[0,34,135],m.black);
 box(root,[28,22,6],[0,34,117],m.black);
 const brakePads=[-1,1].map(side=>box(root,[17,12,BRAKE.padHeight],[0,BRAKE.y,BRAKE.z+side*6.4],m.rubber));
 const [bx,by,bz]=CONTROL.brake;
 box(root,[27,32,53],[bx,by+21,26.5],m.blue);
 const brake=cylinder(root,8,8,[bx,by,bz],m.rubber,'y');
 register('brake',brake,['press']);
 
 h.cable(root,[[bx,by+36,bz],[52,5,26],[34,49,32],[13,49,94]],m.rubber,1.4);

 const scaleWidth=28,scaleHeight=RULER.top-RULER.bottom;
 box(root,[scaleWidth,4,scaleHeight],[RULER.x,RULER.y+2,(RULER.top+RULER.bottom)/2],m.white);
 for(const z of [192,822])box(root,[29,40,8],[RULER.x,95,z],m.black);
 const scale=texture(232,4096,c=>{
  c.fillStyle='#f1ebd4';c.fillRect(0,0,232,4096);
  c.strokeStyle=c.fillStyle='#324049';c.textAlign='right';c.font='56px sans-serif';
  for(let n=RULER.bottom;n<=RULER.top;n++){
   const y=(RULER.top-n)*4096/scaleHeight,long=n%20===0;
   c.lineWidth=long?4:2;c.beginPath();c.moveTo(long?150:n%5===0?179:208,y);c.lineTo(232,y);c.stroke();
   if(long)c.fillText(String(n),142,y+16);
  }
 });
 instrumentFace(stage,root,[scaleWidth,scaleHeight],[RULER.x,RULER.y-.025,(RULER.top+RULER.bottom)/2],scale);
 for(const [z,dir] of [[WIRE_LO,-1],[WIRE_LO+s.length,1]]){
  box(root,[27,3,1.2],[-44,RULER.y-.7,z+dir*.6],m.metal);
 }

 const arms=[];
 for(let i=0;i<2;i++){
  const sign=sideSign(i);
  for(const f of guideSolids(sign))box(rotor,f.size,f.pos,f.stop?m.black:m.steel);
  box(rotor,[126,15,2],[sign*88,-21,152],m.metal);
  const ticks=texture(2048,244,c=>{
   c.fillStyle='#dce0d7';c.fillRect(0,0,2048,244);
   c.textAlign='center';c.fillStyle=c.strokeStyle='#26343c';c.font='83px sans-serif';
   for(let r=28;r<=149;r++){
    const x=(sign*r-(sign*88-63))*2048/126;
    c.lineWidth=r%10===0?7:4;c.beginPath();c.moveTo(x,0);c.lineTo(x,r%10===0?89:r%5===0?60:37);c.stroke();
    if(r%10===0)c.fillText(String(r),x,200);
   }
  });
  const ruler=panel(rotor,[126,15],[sign*88,-21,153.03],ticks);
  if(ruler){ruler.userData.ignoreRay=true;ruler.castShadow=false;}
  const slide=new THREE.Group();rotor.add(slide);
  for(const f of shoeSolids())box(slide,f.size,f.pos,m.black);
  const height=weightHeight(s.mass),top=158+height;
  const load=cylinder(slide,BRASS_RADIUS,height,[0,0,158+height/2],brass);
  register('mass:'+i,load,['pick']);
  for(let j=0;j<7;j++)ring(slide,15.95,16.06,.28,[0,0,161+j*2],m.black,'z');
  h.print(slide,(s.mass*1000).toFixed(1)+' g',[26,5],[0,-4,top+.03]);
  box(slide,[1.1,13,1],[0,-16,157.4],m.blue);
  box(slide,[1.1,4,.5],[0,-21,157.9],brass);
  cylinder(slide,2,7,[0,9,top+2.8],m.steel);
  const clamp=knob(slide,[0,9,top+5.7],5.6,'z');
  register('clamp:'+i,clamp,['turn']);
  arms.push({slide,clamp});
 }
 const updateGauge=makeGauge(stage,h,s),updateClock=makeClock(stage,h,s);

 return {...stage,render(view){
  rotor.rotation.z=s.theta;
  arms.forEach(({slide,clamp},i)=>{
   slide.position.x=sideSign(i)*s.radii[i];
   clamp.position.z=158+weightHeight(s.mass)+5.7+(1-s.clamps[i])*1.1;
   h.spin(clamp,-s.clamps[i]*TAU*.7);
  });
  brakePads.forEach((p,i)=>{
   p.position.z=BRAKE.z+sideSign(i)*(BRAKE.discHeight/2+BRAKE.padHeight/2+(s.braked?0:BRAKE.travel));
  });
  brake.position.y=CONTROL.brake[1]+(s.braked?2:0);
  updateGauge();updateClock();stage.render(view);
 },controlPoint(id,view){
  if(id==='rotor'){
   for(const z of [175,166,157]){
    const point=project(view,rotated([0,-97,z],s.theta));
    if(stage.hit(point.x,point.y)?.id===id)return point;
   }
  }
  return stage.controlPoint(id,view);
 }};
}
