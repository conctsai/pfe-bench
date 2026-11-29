import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,clearance} from './geometry.js';
import {rad} from './physics.js';
const pose=(target,zoom,horizontal=0,vertical=0)=>({target:[...target],zoom,horizontal,vertical});
export const meterView=s=>pose([layoutFor(s.variant).screen[0],-70.5,378],2.65);
export const coordinateView=s=>{const L=layoutFor(s.variant);return pose([(L.pivots[0][0]+L.pivots[1][0])/2,25,L.frame.top+15],2.8,0,0);};
export const depthView=(s,index=1)=>{const L=layoutFor(s.variant);return pose([L.pivots[index][0]+42,L.pivots[0][1]+s.depth/2,L.frame.top+10],4,20,65);};
export const standardView=s=>{const L=layoutFor(s.variant);return pose([(L.pivots[0][0]+L.pivots[1][0])/2,-132,130],4,0,0);};
export const weightView=s=>{const L=layoutFor(s.variant);return pose([(L.pivots[0][0]+L.pivots[1][0])/2+25,-132,246.3],10,0,65);};
export const pathView=s=>pose([layoutFor(s.variant).console.center[0]-55,27.8,573],8,0,0);
export const pendulumView=s=>{const L=layoutFor(s.variant);return pose([(L.pivots[0][0]+L.pivots[1][0])/2,0,L.pivots[0][2]-L.length/2],1.65,2,4);};
export const controlsView=s=>pose([layoutFor(s.variant).console.center[0],-70.5,300],1.9);
export const armView=s=>{const L=layoutFor(s.variant),q=rad(s.angleA),p=L.pivots[0];return pose([p[0]+s.armMm*Math.sin(q)-9,p[1]-10,p[2]-s.armMm*Math.cos(q)],6,0,0);};

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const shadowLights=[];
 stage.scene.traverse(o=>{
  if(o.isDirectionalLight&&o.castShadow) {
   o.shadow.mapSize.set(1024,1024);o.shadow.autoUpdate=false;shadowLights.push(o);
  }
 });
 const {root,materials:m,box,cylinder,panel,texture}=stage,nominal=layoutFor(state.variant),compact=state.variant==='module';
 const L={...nominal,pivots:nominal.pivots.map((p,i)=>[p[0],p[1]+(i?state.depth:0),p[2]]),
  frame:{...nominal.frame,back:nominal.frame.back+state.depth},
  base:{...nominal.base,size:[nominal.base.size[0],nominal.base.size[1]+state.depth,nominal.base.size[2]],
   center:[nominal.base.center[0],nominal.base.center[1]+state.depth/2,nominal.base.center[2]]}};
 const frame=stage.mat(L.color,.55,.32),cream=stage.mat('#e9e5d7',.1,.67),gold=stage.mat('#bc863e',.73,.28);
 const blue=stage.mat('#3a7997',.48,.34),dark=stage.mat('#213b46',.5,.4),wire=stage.mat('#6a7a82',.7,.3);
 box(root,[1120,420,20],[650,35,-10],m.bench);
 box(root,[1120,12,30],[650,239,-4],m.black);
 h.housing(root,L.base.size,L.base.center,frame,14);
 h.print(root,compact?'CP-2M  /  MODULE':'CP-2B  /  BENCH',[185,12],[L.base.center[0],-65,L.base.center[2]+L.base.size[2]/2+1],compact?'#243c45':'#f5f0d8');
 const f=L.frame,bottom=L.base.center[2]+L.base.size[2]/2;
 if(compact) {
  box(root,[520,28,f.top-bottom],[550,76,(f.top+bottom)/2],frame);
  box(root,[480,4,f.top-bottom-34],[550,59,(f.top+bottom)/2],cream);
  for(const p of L.pivots) {
   box(root,[210,3,340],[p[0],55,391],dark);
   for(const sign of [-1,1])box(root,[3,3,344],[p[0]+sign*107,52,391],m.metal);
  }
 }
 for(const x of [f.left,f.right]) {
  box(root,[20,42,f.top-bottom],[x,f.back,(f.top+bottom)/2],frame);
  box(root,[8,2,f.top-bottom-22],[x,f.back-22,(f.top+bottom)/2],m.metal);
  for(const z of [bottom+18,f.top-18])stage.bolt(root,[x,f.back-24,z],3,'y');
 }
 box(root,[f.right-f.left+20,42,28],[(f.left+f.right)/2,f.back,f.top-14],frame);
 h.print(root,compact?'COUPLED PENDULUM / CP-2M':'COUPLED PENDULUM / CP-2B',[300,12],[(f.left+f.right)/2,f.back-22.2,f.top-14],'#f5eed8','y');
 const LB=state.geometryB??L;
 function ruler(length) {
  return texture(Math.round(length*6),144,ctx=>{
   ctx.fillStyle='#e6e9e6';ctx.fillRect(0,0,ctx.canvas.width,144);
   ctx.fillStyle='#172b32';ctx.strokeStyle='#172b32';
   for(let mm=0;mm<=length;mm++) {
    const x=mm*6;ctx.lineWidth=mm%10?1:2;
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,mm%10?25:47);ctx.stroke();
    if(mm%10===0){ctx.font='30px sans-serif';ctx.textAlign='center';ctx.fillText(String(mm),x,88);}
   }
   ctx.font='25px sans-serif';ctx.textAlign='right';ctx.fillText('mm',ctx.canvas.width-8,134);
  });
 }
 const xWidth=f.right-f.left;
 box(root,[xWidth+8,4,24],[(f.left+f.right)/2,24,f.top+15],m.metal);
 panel(root,[xWidth,24],[(f.left+f.right)/2,21.8,f.top+15],ruler(xWidth),'y');
 for(const [i,p] of L.pivots.entries()) {
  box(root,[2,4,8],[p[0],19,f.top+31],m.ink);
  h.print(root,i?'B':'A',[7,7],[p[0],16.8,f.top+41],'#172b32','y');
  box(root,[10,4,f.top+27-p[2]],[p[0],27,(f.top+27+p[2])/2],frame);
  const yLength=state.depth+60,yOrigin=nominal.pivots[0][1]-20;
  box(root,[24,yLength+8,4],[p[0]+42,yOrigin+yLength/2,f.top+10],m.metal);
  const strip=panel(root,[yLength,24],[p[0]+42,yOrigin+yLength/2,f.top+12.2],ruler(yLength));
  if(strip)strip.rotation.z=Math.PI/2;
  box(root,[10,2,1],[p[0]+26,p[1],f.top+12.8],m.ink);
  box(root,[4,12,f.top+8-p[2]],[p[0]+42,p[1],(f.top+8+p[2])/2],frame);
 }
 const mounts=[],mountSliders=[],flexureLeaves=[];
 function termination() {
  const g=new THREE.Group();root.add(g);
  box(g,[8,30,42],[4,0,0],frame);
  for(const z of [-18,18])stage.bolt(g,[0,-16,z],2,'y');
  for(const y of [-11,11])cylinder(g,1.5,26,[21,y,0],m.steel,'x');
  const slider=new THREE.Group();g.add(slider);
  box(slider,[4,18,10],[0,0,0],gold);
  for(const z of [-3.5,3.5])box(slider,[4,32,3],[0,0,z],gold);
  for(const y of [-14.5,14.5])box(slider,[4,3,4],[0,y,0],gold);
  cylinder(slider,2,10,[7,0,0],m.steel,'x');
  stage.ring(slider,2,4,2,[13,0,0],gold,'z');
  box(slider,[2,7,7],[0,-19,0],blue);
  for(const x of [10.5,29.5])for(const y of [-6,6]) {
   box(g,[3,3,12],[x,y,0],m.rubber);
   box(g,[3,3,12],[x,y,-13],m.metal);
  }
  const leaves=[];
  for(const sign of [-1,1]) {
   const mesh=stage.mesh(g,new THREE.BufferGeometry(),m.steel);
   leaves.push({mesh,sign});
  }
  // Differential optical paths terminate on the moving carriage mirrors.
  box(g,[9,8,13],[8,-25,0],m.black);
  cylinder(g,2,3,[13,-25,0],blue,'x');
  box(g,[6,5,14],[8,24,0],m.black);
  cylinder(g,2,3,[12,24,0],m.rubber,'x');
  h.cable(g,[[8,-25,-7],[4,-25,-24],[2,0,-24],[2,16,-21]],m.rubber,.7);
  mounts.push(g);mountSliders.push(slider);flexureLeaves.push(leaves);
 }
 termination();termination();
 const referenceWheel=new THREE.Group();referenceWheel.position.set(L.console.center[0]-55,35,580);root.add(referenceWheel);
 cylinder(referenceWheel,24,7,[0,0,0],m.black,'y');
 cylinder(referenceWheel,21,1,[0,-4,0],gold,'y');
 for(let i=0;i<4;i++) {
  const a=i*Math.PI/2;
  box(referenceWheel,[9,2,9],[15*Math.cos(a),-6,15*Math.sin(a)],blue);
  h.print(referenceWheel,String(i),[8,4],[15*Math.cos(a),-7.2,15*Math.sin(a)+7],'#f4ead3','y');
 }
 box(root,[12,25,8],[L.console.center[0]-55,35,539],m.metal);
 box(root,[12,12,43],[L.console.center[0]-55,47,564.5],frame);
 cylinder(root,4,20,[L.console.center[0]-55,42,580],m.steel,'y');
 h.cable(root,[[L.console.center[0]-55,53,580],[L.console.center[0]-55,55,535],
  [L.console.center[0]-20,40,518]],m.rubber,1);
 h.print(referenceWheel,'0.1000 mm',[32,4],[0,-7.2,0],'#172b32','y');
 // Tared mass pan and moving pulley, with individually supported foil standards.
 const loadX=(L.pivots[0][0]+L.pivots[1][0])/2,loadY=-132,foils=[];
 box(root,[90,52,5],[loadX,loadY+10,64],m.metal);
 for(const dx of [-37,37])box(root,[5,8,450],[loadX+dx,loadY+30,291],frame);
 box(root,[80,8,5],[loadX,loadY+30,518.5],frame);
 const loadKnobGroup=new THREE.Group();loadKnobGroup.position.set(loadX,loadY-12,160);
 loadKnobGroup.rotation.x=Math.PI/2;root.add(loadKnobGroup);
 const loadKnob=h.dialKnob(loadKnobGroup,[0,0,0],12);stage.register('load',loadKnob,['turn']);
 for(let i=0;i<=10;i++) {
  const a=-Math.PI/2+2*Math.PI*i/11;
  h.print(loadKnobGroup,String(i),[5,4],[22*Math.cos(a),22*Math.sin(a),.5]);
 }
 h.print(root,'LOAD',[44,7],[loadX,loadY-14,192],'#172b32','y');
 const pan=new THREE.Group();root.add(pan);
 cylinder(pan,12,.6,[0,0,0],m.metal);
 for(const dx of [-10,10])cylinder(pan,.35,22,[dx,0,11],m.steel);
 stage.ring(pan,1,7,2,[0,0,27],gold,'y');
 cylinder(pan,1,6,[0,0,27],m.steel,'y');
 for(let i=0;i<G.loadMax;i++) {
  const foil=new THREE.Group();root.add(foil);
  box(foil,[10,10,.05],[0,0,0],gold);
  h.print(foil,'0.0400 g',[9,2.5],[0,-2,.08],'#172b32');
  box(root,[12,14,.5],[loadX+25,loadY,201+i*5],m.metal);foils.push(foil);
 }
 // An equal counterweight removes pan and pulley dead load mechanically.
 cylinder(root,9,12,[loadX+29,loadY+14,120],m.steel);
 stage.ring(root,1,6,2,[loadX+15,loadY+14,505],gold,'y');
 h.cable(root,[[loadX,loadY,105],[loadX+15,loadY+14,511],[loadX+29,loadY+14,126]],m.rubber,.35);
 const loadCables=[],loadGuides=[],loadEyes=[];
 for(let i=0;i<2;i++) {
  loadCables.push(stage.mesh(root,new THREE.BufferGeometry(),m.rubber));
  const guide=new THREE.Group(),eye=new THREE.Group();root.add(guide,eye);
  stage.ring(guide,1,5,2,[0,0,0],gold,'z');
  cylinder(guide,1,4,[0,0,0],m.steel);
  box(guide,[35,3,3],[-17.5,0,-3],frame);
  cylinder(eye,.6,18,[0,9,0],m.steel,'y');
  stage.ring(eye,.5,1.5,1,[0,0,0],gold,'z');
  loadGuides.push(guide);loadEyes.push(eye);
 }
 for(const dx of [-20,20]) {
  stage.ring(root,1,6,2,[loadX+dx,loadY,505],gold,'y');
  cylinder(root,1,10,[loadX+dx,loadY,505],m.steel,'y');
 }
 const pendulums=[],collars=[],brakes=[],vanes=[];
 function opticalHead(p) {
  const head=new THREE.Group();head.position.set(p[0],p[1]-33,p[2]);root.add(head);
  const rim=stage.ring(head,22.5,27,3,[0,0,0],dark,'z');rim.rotation.x=Math.PI/2;
  cylinder(head,3,19,[0,11.5,0],m.steel,'y');
  for(const sign of [-1,1]) {
   box(head,[7,6,22],[sign*31,10,0],m.black);
   cylinder(head,4,3,[sign*15,-6,0],blue,'y');
   box(head,[8,4,11],[sign*15,-10,0],m.black);
   const analyzer=box(head,[1,.4,7],[sign*15,-12.2,0],m.metal);
   analyzer.rotation.y=sign*Math.PI/4;
   cylinder(head,2,4,[sign*31,6,8],gold,'y');
  }
  box(head,[12,5,9],[40,10,33],m.black);
  cylinder(head,3,1,[40,6.8,33],m.rubber,'y');
  box(head,[12,4,40],[40,10,2],m.black);
  for(const sign of [-1,1]) {
   cylinder(head,5,1,[40,6.8,sign*12],blue,'y');
   const axis=box(head,[.4,.2,8],[40,6.1,sign*12],m.metal);
   axis.rotation.y=-rad(sign);
  }
  const vane=new THREE.Group();head.add(vane);vanes.push(vane);
  cylinder(vane,21,1.5,[0,0,0],blue,'y');
  for(const x of [-12,-6,0,6,12]) {
   const len=2*Math.sqrt(20**2-x*x);
   box(vane,[.45,.2,len],[x,-.86,0],m.metal);
  }
 }
 const scaleFor=len=>texture(192,2400,ctx=>{
  ctx.fillStyle='#e2dbc3';ctx.fillRect(0,0,192,2400);ctx.fillStyle='#233842';ctx.strokeStyle='#233842';
  for(let mm=0;mm<=len;mm++) {
   const y=mm/len*2400,major=mm%10===0;
   ctx.lineWidth=major?3:1.5;ctx.beginPath();ctx.moveTo(major?85:130,y);ctx.lineTo(190,y);ctx.stroke();
   if(mm%20===0){ctx.font='54px sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillText(String(mm),77,y,73);}
  }
 });
 const scale=scaleFor(L.length),rodSection=[8,5],rulerY=-3.2;
 const collarBore={x:4.5,front:-3.8,back:3},rulerSlotBack=-2.8;
 L.pivots.forEach((p,i)=>{
  const len=i?LB.length:L.length;
  box(root,[32,f.back-p[1],14],[p[0],(p[1]+f.back)/2,p[2]+20],frame);
  box(root,[52,55,35],[p[0],p[1]+30,p[2]],m.black);
  cylinder(root,24,16,[p[0],p[1]+36,p[2]],dark,'y');
  cylinder(root,17,26,[p[0],p[1]+3,p[2]],m.metal,'y');
  cylinder(root,9,4,[p[0],p[1]-12,p[2]],gold,'y');
  opticalHead(p);
  box(root,[22,4,5],[p[0]-39,p[1]-19,p[2]-5],m.metal);
  const brake=new THREE.Group();brake.position.set(p[0]-50,p[1]-19,p[2]-5);root.add(brake);brakes.push(brake);
  cylinder(brake,3,3,[0,0,0],m.steel,'y');
  box(brake,[5,4,22],[0,0,12],m.metal);
  cylinder(brake,5,8,[0,0,24],m.rubber,'y');
  const group=new THREE.Group();group.position.set(...p);root.add(group);pendulums.push(group);
  box(group,[...rodSection,len],[0,0,-len/2],m.steel);
  box(group,[22,7,3],[0,0,-(state.armMax+(i?state.armOffset:0)+7)],m.metal);
  const ruler=panel(group,[18,len],[-11,rulerY,-len/2],i?scaleFor(len):scale,'y');if(ruler)ruler.castShadow=false;
  cylinder(group,L.bobRadius,L.bobThickness,[0,0,-len],i?blue:gold,'y');
  cylinder(group,L.bobRadius-3,1,[0,-L.bobThickness/2-.5,-len],i?blue:gold,'y');
  stage.bolt(group,[0,-L.bobThickness/2-1.4,-len],3,'y');
  h.print(group,i?'B':'A',[12,11],[0,-L.bobThickness/2-2,-len+14],'#f7eedb','y');
  const collar=new THREE.Group();group.add(collar);collars.push(collar);
  const wall=(x1,x2,y1,y2)=>box(collar,[x2-x1,y2-y1,11],[(x1+x2)/2,(y1+y2)/2,0],frame);
  // The sleeve has a rod bore and a separate longitudinal slot for the ruler.
  wall(-15.5,-collarBore.x,-8.5,collarBore.front);
  wall(-15.5,-collarBore.x,rulerSlotBack,6.5);
  wall(collarBore.x,11.5,-8.5,6.5);
  wall(-collarBore.x,collarBore.x,-8.5,collarBore.front);
  wall(-collarBore.x,collarBore.x,collarBore.back,6.5);
  box(collar,[12,1,8],[-12,-9,0],cream);
  box(collar,[12,.4,.8],[-12,-9.7,0],m.ink);
  cylinder(collar,3,9,[0,-11,0],m.steel,'y');
  stage.ring(collar,2,4,2,[0,-16,0],gold,'z');
  cylinder(collar,2,26,[0,-29,0],m.steel,'y');
  // ±9° rubber stops, with brackets fixed outside the swept bob volume.
  const stopX=len*Math.sin(rad(G.angle.stop))+L.bobRadius+3;
  const stopZ=p[2]-len*Math.cos(rad(G.angle.stop));
  for(const sign of [-1,1]) {
   box(root,[6,16,stopZ-bottom],[p[0]+sign*stopX,p[1]+12,(stopZ+bottom)/2],m.metal);
   box(root,[6,18,22],[p[0]+sign*stopX,p[1],stopZ],m.rubber);
  }
  h.cable(root,[[p[0],p[1]+44,p[2]],[p[0],f.back+29,p[2]+13],[f.right-15,f.back+29,p[2]-20],[f.right-15,f.back+29,bottom+13],[L.console.center[0],L.console.center[1]+50,L.console.center[2]]],i?blue:m.rubber,1.8);
 });
 // Rear parking rail: both spring ends rest on real pins when unhooked.
 const parking=new THREE.Group();root.add(parking);
 box(parking,[f.right-f.left-20,8,8],[(f.left+f.right)/2,f.back+25,0],frame);
 L.pivots.forEach((p,i)=>{
  const offset=i?state.armOffset:0;
  const frontY=p[1]+30,backY=f.back+25;
  if(offset)cylinder(parking,2,Math.abs(offset),[p[0],backY,-offset/2],m.metal,'z');
  cylinder(parking,2,backY-frontY,[p[0],(frontY+backY)/2,-offset],m.metal,'y');
  cylinder(parking,1.6,8,[p[0],frontY,1-offset],gold);
 });
 // The same manual voltage scope is used with either mechanical frame.
 const C=L.console,[cw,cd,ch]=C.size;
 const consoleGroup=new THREE.Group();consoleGroup.position.set(C.center[0],C.faceY,C.center[2]);consoleGroup.rotation.x=Math.PI/2;root.add(consoleGroup);
 h.housing(consoleGroup,[cw,ch,cd],[0,0,-cd/2],compact?dark:frame,9);
 box(consoleGroup,[cw-8,ch-8,2],[0,0,.1],cream);
 {
  for(const dx of [-cw/2+28,cw/2-28])for(const yy of [C.faceY+24,C.faceY+cd-24]) {
   cylinder(root,10,51,[C.center[0]+dx,yy,31.5],m.black);
   cylinder(root,13,6,[C.center[0]+dx,yy,3],m.rubber);
  }
  h.print(consoleGroup,'TWO-CHANNEL VOLTAGE SCOPE',[290,10],[0,236,1.4]);
 }
 const local=(x,z,front=2)=>[x-C.center[0],z-C.center[2],front];
 const [sw,sh]=L.screenSize,screenPos=local(L.screen[0],L.screen[2],4.5);
 box(consoleGroup,[sw+9,sh+9,3],[screenPos[0],screenPos[1],2.7],m.black);
 const screen=texture(1400,Math.round(1400*sh/sw),()=>{});
 const glass=panel(consoleGroup,[sw,sh],screenPos,screen);if(glass)glass.castShadow=false;
 const knobs=[];
 function dial(id,x,z,r,label,pitch) {
  const ticks=texture(384,384,ctx=>{
   ctx.clearRect(0,0,384,384);ctx.strokeStyle='#263d48';ctx.fillStyle='#263d48';
   for(let i=0;i<50;i++) {
    const a=i/50*Math.PI*2-Math.PI/2,rr=i%5?147:136;
    ctx.lineWidth=i%5?1.5:2.8;ctx.beginPath();ctx.moveTo(192+rr*Math.cos(a),192+rr*Math.sin(a));ctx.lineTo(192+159*Math.cos(a),192+159*Math.sin(a));ctx.stroke();
    if(i%5===0){ctx.font='23px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i/5),192+180*Math.cos(a),192+180*Math.sin(a));}
   }
  });
  const radius=r+9,face=panel(consoleGroup,[2*radius,2*radius],local(x,z,1.3),ticks);
  if(face){face.material.transparent=true;face.material.depthWrite=false;face.userData.ignoreRay=true;face.castShadow=false;}
  stage.ring(consoleGroup,r-3,r+1,1,local(x,z,2.3),m.metal,'z');
  const k=h.dialKnob(consoleGroup,local(x,z,7),r);
  const ridges=k.children.slice(2,-1),ridgeBatch=new THREE.InstancedMesh(ridges[0].geometry,ridges[0].material,ridges.length);
  ridges.forEach((ridge,i)=>{
   ridge.updateMatrix();ridgeBatch.setMatrixAt(i,ridge.matrix);k.remove(ridge);
  });
  ridgeBatch.receiveShadow=true;k.add(ridgeBatch);
  stage.register(id,k,['turn']);knobs.push({id,k,pitch,ridgeBatch});
  k.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  h.print(consoleGroup,id==='cursor'?'CURSOR 0.2 s/rev':label,[id==='cursor'?155:80,8],local(x,z+radius+7,1.4));
  const unit=id==='arm'?'10 mm/rev':id.startsWith('angle')?'2°/rev':id==='cursor'?'0.2 s/rev':'10 det/rev';
  if(id!=='cursor')h.print(consoleGroup,unit,[80,7],local(x,z-radius-8,1.4));
 }
 function button(id,x,z,label,color) {
  const g=new THREE.Group();g.position.set(...local(x,z,4.8));consoleGroup.add(g);
  cylinder(g,9.5,2,[0,0,-2.3],m.black);
  cylinder(g,7.5,5,[0,0,0],color);
  stage.register(id,g,['press']);
  h.print(consoleGroup,label,[55,7],local(x,z-16,1.4));return g;
 }
 const amber=stage.mat('#cf9338',.25,.4),green=stage.mat('#368b64',.25,.43),red=stage.mat('#b35241',.2,.4);
 const cx=C.center[0];
 dial('angleA',cx-110,155,18,'A SET',G.angle.pitch);dial('angleB',cx,155,18,'B SET',G.angle.pitch);dial('arm',cx+110,155,18,'ARM a',G.armPitch);
 dial('source',cx-110,245,16,'SOURCE',.1);dial('span',cx,245,16,'SPAN',.1);dial('range',cx+110,245,16,'V/DIV',.1);
 dial('cursor',cx,310,12,'CURSOR',G.cursorPitch);
 button('armScope',cx-110,310,'ARM',green);button('stopScope',cx+110,310,'HOLD',red);
 button('brakeA',cx-122,87,'BRAKE A',blue);button('brakeB',cx-61,87,'BRAKE B',blue);
 button('latch',cx,87,'LATCH',red);button('release',cx+61,87,'RUN',green);button('coupling',cx+122,87,'LINK',amber);
 const signed=(x,d=2)=>(x<0?'−':'+')+Math.abs(x).toFixed(d);
 const traceCanvas=screen?document.createElement('canvas'):null;
 if(traceCanvas){traceCanvas.width=screen.canvas.width;traceCanvas.height=screen.canvas.height;}
 let traceBuffer=null,traceLength=-1,traceSpan=null,traceRange=null;
 let screenBuffer=null,screenLength=-1,screenKey=null,screenRevision=0;
 function drawScreen(r) {
  if(!screen)return;
  const key=JSON.stringify(r),buffer=state.scopeBuffer;
  if(key===screenKey&&buffer===screenBuffer&&buffer.length===screenLength)return;
  const ctx=screen.canvas.getContext('2d'),w=screen.canvas.width,ht=screen.canvas.height;
  ctx.fillStyle='#101f28';ctx.fillRect(0,0,w,ht);ctx.textBaseline='middle';ctx.textAlign='left';
  ctx.fillStyle='#a9bdc1';ctx.font=`600 ${Math.max(24,ht*.047)}px sans-serif`;
  ctx.fillText(`${r.source} | ${r.spanS.toFixed(1)} s | ${r.voltsPerDiv.toFixed(1)} V/div`,w*.024,ht*.045);
  ctx.textAlign='right';ctx.fillStyle='#9ce4b9';
  ctx.fillText(r.acquiring?'ACQ':'HOLD',w*.975,ht*.045,w*.18);
  const value=v=>v===null?'---.---':signed(v,3);
  ctx.textAlign='left';ctx.fillStyle='#d2d9d5';ctx.font=`600 ${ht*.055}px monospace`;
  ctx.fillText(`CUR ${r.cursorS.toFixed(3)} s`,w*.024,ht*.121);
  ctx.fillStyle='#ffc477';ctx.fillText(`A ${value(r.voltageA)} V`,w*.36,ht*.121);
  ctx.fillStyle='#77d7ed';ctx.fillText(`B ${value(r.voltageB)} V`,w*.68,ht*.121);
  ctx.fillStyle='#aebcbf';ctx.font=`${ht*.045}px monospace`;
  ctx.fillText(`DA ${value(r.darkA)} V   DB ${value(r.darkB)} V`,w*.024,ht*.190);
  const x0=w*.07,y0=ht*.275,pw=w*.9,ph=ht*.46,fs=4*r.voltsPerDiv,span=r.spanS;
  ctx.fillStyle='#09161d';ctx.fillRect(x0,y0,pw,ph);ctx.strokeStyle='#344b56';ctx.lineWidth=1.5;
  ctx.font=`${Math.max(19,ht*.027)}px monospace`;
  for(let j=0;j<=10;j++) {
   const xx=x0+pw*j/10;ctx.beginPath();ctx.moveTo(xx,y0);ctx.lineTo(xx,y0+ph);ctx.stroke();
   if(j%2===0){ctx.textAlign='center';ctx.fillStyle='#93acb6';ctx.fillText((span*j/10).toFixed(1),xx,y0+ph+ht*.031);}
  }
  for(let j=0;j<=8;j++) {
   const v=fs-j*r.voltsPerDiv;
   const yy=y0+ph*(1-v/fs)/2;ctx.beginPath();ctx.moveTo(x0,yy);ctx.lineTo(x0+pw,yy);ctx.stroke();
   if(j%4===0){ctx.textAlign='right';ctx.fillText(v.toFixed(1),x0-9,yy);}
  }
  // Cursor motion changes the readout and overlay, not the held raw waveform.
  if(buffer!==traceBuffer||buffer.length!==traceLength||span!==traceSpan||fs!==traceRange) {
   const trace=traceCanvas.getContext('2d');trace.clearRect(0,0,w,ht);
   trace.save();trace.beginPath();trace.rect(x0,y0,pw,ph);trace.clip();
   for(const [channel,color] of [['A','#ffbc68'],['B','#6dd7ef']]) {
    trace.strokeStyle=color;trace.lineWidth=2.8;trace.beginPath();let begun=false;
    for(const p of buffer) {
     const x=x0+p.t/span*pw,y=y0+ph*(1-p[channel]/fs)/2;
     if(!begun){trace.moveTo(x,y);begun=true;}else trace.lineTo(x,y);
    }
    trace.stroke();
   }
   trace.restore();traceBuffer=buffer;traceLength=buffer.length;traceSpan=span;traceRange=fs;
  }
  ctx.drawImage(traceCanvas,0,0);
  ctx.save();ctx.beginPath();ctx.rect(x0,y0,pw,ph);ctx.clip();
  ctx.strokeStyle='#eeeecc';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x0+r.cursorS/span*pw,y0);ctx.lineTo(x0+r.cursorS/span*pw,y0+ph);ctx.stroke();
  ctx.restore();ctx.textAlign='right';ctx.fillStyle='#a9c0c8';ctx.fillText('s',w*.994,y0+ph+ht*.03);
  ctx.textAlign='left';ctx.fillText('V',w*.015,ht*.245);
  ctx.textAlign='left';ctx.fillStyle='#c6d3cd';ctx.font=`${Math.max(21,ht*.037)}px monospace`;
  ctx.fillText(`A ${r.brakeA?'BRAKED':'FREE'}  B ${r.brakeB?'BRAKED':'FREE'}  ${r.connected?'LINK ON':'LINK OFF'}`,w*.024,ht*.825,w*.954);
  ctx.fillText(`SET A ${signed(r.setA)}° B ${signed(r.setB)}°`,w*.024,ht*.888,w*.954);
  ctx.fillText(`aA ${r.armMm.toFixed(1)} mm  aB ${r.armBMm.toFixed(1)} mm`,w*.024,ht*.956,w*.954);
  screen.texture.needsUpdate=true;screenBuffer=buffer;screenLength=buffer.length;screenKey=key;screenRevision++;
 }
 let spring=null,lastMechanicalKey=null;
 function springCurve() {
  const ends=L.pivots.map((p,i)=>{const a=state.armMm+(i?state.armOffset:0);return state.connected?
   new THREE.Vector3(p[0]+a*Math.sin(state.y[i]),p[1]-42,p[2]-a*Math.cos(state.y[i])):
   new THREE.Vector3(p[0],p[1]+30,p[2]-a-26);});
  const dir=ends[1].clone().sub(ends[0]).normalize(),normal=new THREE.Vector3(-dir.z,0,dir.x).normalize();
  const binormal=new THREE.Vector3().crossVectors(dir,normal).normalize(),points=[];
  if(state.connected) {
   ends[0].addScaledVector(dir,33+state.mountTravelMm/2);
   ends[1].addScaledVector(dir,-33-state.mountTravelMm/2);
  }
  for(let i=0;i<=250;i++) {
   const t=i/250,u=Math.max(0,Math.min(1,(t-.05)/.90));
   const radius=(t>.05&&t<.95)?6*Math.min(1,u*35,(1-u)*35):0;
   const v=ends[0].clone().lerp(ends[1],t).addScaledVector(normal,radius*Math.cos(36*2*Math.PI*u));
   v.addScaledVector(binormal,radius*Math.sin(36*2*Math.PI*u));points.push(v);
  }
  // Fine ~0.30 mm wire and 12 mm coils, not a massive decorative spring.
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),500,.15,6,false);
 }
 let maxPenetration=0;
 function sync() {
  const r=read();drawScreen(r);parking.position.z=L.pivots[0][2]-state.armMm-26;
  for(const {id,k,pitch} of knobs) {
   const value=id==='arm'?state.armMm-L.arm.min:id==='cursor'?state.cursor:
    id==='span'?state.spanIndex*.1:id==='range'?state.rangeIndex*.1:id==='source'?state.source*.1:state[id]-G.angle.min;
   h.spin(k,Math.PI/2-2*Math.PI*value/pitch);
  }
  amber.color.set(state.connected?'#cf9338':'#637079');
  pendulums.forEach((p,i)=>{
   p.rotation.y=-state.y[i];collars[i].position.z=-state.armMm-(i?state.armOffset:0);
   brakes[i].rotation.y=state[i?'brakeB':'brakeA']?0:-.55;
   vanes[i].rotation.y=-state.y[i];
  });
  const pins=L.pivots.map((p,i)=>{const a=state.armMm+(i?state.armOffset:0);
   return new THREE.Vector3(p[0]+a*Math.sin(state.y[i]),p[1]-42,p[2]-a*Math.cos(state.y[i]));});
  const axis=pins[1].clone().sub(pins[0]).normalize();
  mounts.forEach((mount,i)=>{
   mount.position.copy(pins[i]);mount.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),axis.clone().multiplyScalar(i?-1:1));
   mountSliders[i].position.x=20+state.mountTravelMm/2;
  });
  h.spin(loadKnob,-Math.PI/2+2*Math.PI*state.loadCount/11);
  pan.position.set(loadX,loadY,105-(state.connected?0:state.mountTravelMm)/2);
  foils.forEach((foil,i)=>foil.position.set(
   i<state.loadCount?loadX:loadX+25,loadY,
   i<state.loadCount?pan.position.z+.325+i*.05:201.275+i*5));
  referenceWheel.rotation.y=state.source>=8?-(state.source-8)*Math.PI/2:0;
  // Cursor-only actions leave the mechanical geometry and its shadows unchanged.
  const mechanicalKey=[state.armMm,state.connected,state.y[0],state.y[1],state.mountTravelMm,state.brakeA,state.brakeB,state.loadCount].join(',');
  if(mechanicalKey!==lastMechanicalKey) {
   loadCables.forEach((cable,i)=>{
    const inward=axis.clone().multiplyScalar(i?-1:1);
    const end=pins[i].clone().addScaledVector(inward,33+state.mountTravelMm/2);
    end.y-=18;
    const guide=pins[i].clone().addScaledVector(inward,65);guide.y-=18;
    loadEyes[i].position.copy(end);loadEyes[i].visible=!state.connected;
    loadGuides[i].position.copy(guide);loadGuides[i].visible=!state.connected;
    loadGuides[i].quaternion.copy(mounts[i].quaternion);
    const x=loadX+(i?20:-20);
    const points=[end,guide,new THREE.Vector3(guide.x,loadY,guide.z),
     new THREE.Vector3(guide.x,loadY,505),new THREE.Vector3(x,loadY,511),
     new THREE.Vector3(loadX+(i?6:-6),loadY,pan.position.z+27)];
    cable.geometry.dispose();
    cable.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),80,.35,6,false);
    cable.visible=!state.connected;
   });
   flexureLeaves.forEach((leaves,i)=>leaves.forEach(({mesh,sign})=>{
    const end=mountSliders[i].position.x;
    const pts=[];
    for(let j=0;j<=24;j++) {
     const t=j/24,blend=t*t*(3-2*t);
     pts.push(new THREE.Vector3(8+(end-8)*blend,0,sign*(20-15*t)));
    }
    mesh.geometry.dispose();mesh.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),32,.18,4,false);
   }));
   const geo=springCurve();if(!spring)spring=stage.mesh(root,geo,wire);else {spring.geometry.dispose();spring.geometry=geo;}
   for(const light of shadowLights)light.shadow.needsUpdate=true;
   lastMechanicalKey=mechanicalKey;
  }
  const centers=L.pivots.map((p,i)=>{const len=i?LB.length:L.length;return [p[0]+len*Math.sin(state.y[i]),p[2]-len*Math.cos(state.y[i])];});
  const gaps=[centers[0][0]-L.bobRadius-f.left-10,f.right-10-centers[1][0]-L.bobRadius,
   centers[0][1]-L.bobRadius-L.floorTop,centers[1][1]-L.bobRadius-L.floorTop,
   Math.hypot(centers[1][0]-centers[0][0],centers[1][1]-centers[0][1],state.depth)-2*L.bobRadius,
   ...knobs.map(({k})=>k.position.z-3.5-(2.3+.5)),22.5-21,6-1.5-.75,
   ...mountSliders.flatMap(s=>[s.position.x-2-12,28-s.position.x-2])];
  maxPenetration=Math.max(maxPenetration,-Math.min(...gaps),0);
 }
 const baseRender=stage.render;let lastFrameKey=null;sync();
 return {...stage,render(view){
  sync();
  const key=JSON.stringify([view,lastMechanicalKey,screenRevision,state.angleA,state.angleB,
   state.source,state.spanIndex,state.rangeIndex,state.cursor]);
  if(key!==lastFrameKey){baseRender(view);lastFrameKey=key;}
 },audit(){return {
  max_recorded_penetration:maxPenetration,clearance_mm:clearance(L),
  knob_face_gap_mm:Math.min(...knobs.map(({k})=>k.position.z-3.5-2.8)),
  optical_vane_radial_gap_mm:1.5,optical_vane_detector_gap_mm:3.75,
  flexure_stop_clearance_mm:Math.max(0,6-Math.abs(state.mountTravelMm)/2),
  flexure_guide_radial_clearance_mm:.5,
  collar_rod_clearance_mm:Math.min(collarBore.x-rodSection[0]/2,-rodSection[1]/2-collarBore.front,collarBore.back-rodSection[1]/2),
  collar_ruler_slot_clearance_mm:Math.min(rulerY-collarBore.front,rulerSlotBack-rulerY),
  knob_ridge_instances:knobs.reduce((n,{ridgeBatch})=>n+ridgeBatch.count,0),
  ruler_bearing_gap_mm:f.top+3-Math.max(...L.pivots.map(p=>p[2]))-24,
  pan_base_gap_mm:pan.position.z-.3-66.5,
  foil_support_gap_mm:0,
  scope:'Computed bob/frame, bob/floor, bob/bob, rotating knob/bezel, optical vane/rim/detector and sliding collar/rod/ruler clearances in mm. Fixed housing joints, bearing and spring-pin contacts are intentional.'
 };}};
}
