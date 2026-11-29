import {THREE,createStage,cameraFor} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor} from './geometry.js';
import {translatingSolids,stationarySolids} from './physics.js';
import {batchRigidMeshes} from './rigid-batches.js';
export {meterView,railView,standardView} from './geometry.js';
const TAU=2*Math.PI;
const signed=(x,n=2)=>`${x<0?'−':'+'}${Math.abs(x).toFixed(n)}`;

function drawRawLCD(c,m){
 const w=c.canvas.width,h=c.canvas.height;c.fillStyle='#10242b';c.fillRect(0,0,w,h);
 const text=(s,x,y,size,color='#d7eee7')=>{c.font=`${size*h}px monospace`;c.fillStyle=color;c.textAlign='left';c.textBaseline='middle';c.fillText(s,x*w,y*h);};
 text(`${m.inputMode} / ±${m.rangeMV} mV / ${m.status}`,.025,.045,.035);
 text(`clock ${m.clockS.toFixed(3)} s`,.57,.045,.035);
 if(!m.power){text('OFF',.40,.43,.10);return;}
 const colors=['#ffe1a0','#82d8ef','#b8df9b'];
 const fields=['voltageMV','witnessMV'],labels=['U','W'];
 fields.forEach((field,j)=>text(`${labels[j]} ${signed(m[field])}`,.025+j*.325,.13,.044,colors[j]));
 const q=m.cursor;
 text(q.timeS===null?'CURSOR ---- s':`CURSOR ${q.timeS.toFixed(4)} s`,.025,.212,.044);
 fields.forEach((field,j)=>text(q.timeS===null?`${labels[j]} ----`:`${labels[j]} ${signed(q[field])}`,
  .025+j*.325,.29,.044,colors[j]));
 text(`x ${m.positionMM.toFixed(1)} → ${m.targetMM.toFixed(1)} mm`,.025,.365,.03);
 text(`${m.speedMMS.toFixed(1)} mm/s | ${m.gateS.toFixed(1)} s`,.56,.365,.03);
 const x=.10*w,y=.435*h,ww=.86*w,hh=.375*h,span=m.rangeMV;
 c.fillStyle='#091c23';c.fillRect(x,y,ww,hh);c.strokeStyle='#38545c';c.lineWidth=1;
 for(let i=0;i<=4;i++){const yy=y+hh*i/4;c.beginPath();c.moveTo(x,yy);c.lineTo(x+ww,yy);c.stroke();text((span*(1-i/2)).toFixed(0),.012,.435+.375*i/4,.025);}
 for(let i=0;i<=6;i++){const xx=x+ww*i/6;c.beginPath();c.moveTo(xx,y);c.lineTo(xx,y+hh);c.stroke();text((m.gateS*i/6).toFixed(1),.075+.86*i/6,.855,.025);}
 c.save();c.beginPath();c.rect(x,y,ww,hh);c.clip();
 fields.forEach((field,j)=>{
  c.strokeStyle=colors[j];c.lineWidth=2.5;c.beginPath();
  (m.record?.trace??[]).forEach((p,i)=>{const xx=x+ww*p.timeS/m.gateS,yy=y+hh/2-hh/2*p[field]/span;
   if(i)c.lineTo(xx,yy);else c.moveTo(xx,yy);});c.stroke();
 });
 if(q.timeS!==null){const xx=x+ww*q.timeS/m.gateS;c.strokeStyle='#83cddb';c.beginPath();c.moveTo(xx,y);c.lineTo(xx,y+hh);c.stroke();}c.restore();
 text('mV',.018,.405,.025);text('s',.95,.89,.028);
 text(`I ${signed(m.standardCurrentMA)} mA`,.025,.94,.036,'#d7eee7');
 if(m.record?.overload||m.overload)text('OVERLOAD',.62,.94,.036,'#ff8e76');
}

export function makeRenderer(canvas,state,renderSize,read) {
 const size=renderSize??[1280,720];
 const stage=createStage(canvas,{renderSize:size,buildOnly:true});
 // Single-sample rendering avoids multiplying software fragment work.
 const gl=canvas&&canvas.dataset?.ulabBuildOnly!=='1'?
  new THREE.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true}):null;
 if(gl) {
  gl.setSize(...size,false);gl.setPixelRatio(1);gl.outputColorSpace=THREE.SRGBColorSpace;
  gl.shadowMap.enabled=true;gl.shadowMap.type=THREE.BasicShadowMap;
 }
 const poseRender=stage.render;
 stage.render=view=>{poseRender(view);gl?.render(stage.scene,cameraFor(view));};
 const surfaceMaterials=[];
 stage.mat=color=>{
  const material=new THREE.MeshLambertMaterial({color});
  surfaceMaterials.push(material);return material;
 };
 for(const [name,material] of Object.entries(stage.materials))
  stage.materials[name]=stage.mat(material.color,material.metalness,material.roughness);
 const {root,box,cylinder,ring,mesh,texture,panel,materials:m}=stage;
 const shadowLights=stage.scene.children.filter(light=>light.castShadow&&light.shadow);
 for(const light of shadowLights) {
  light.shadow.mapSize.set(512,512);
  light.shadow.autoUpdate=false;
  light.shadow.needsUpdate=true;
 }
 const h=hardware(stage),L=layoutFor(state.variant),module=state.variant==='module';
 const navy=stage.mat(module?'#264f58':'#24465e',.4,.36);
 const face=stage.mat(module?'#d4ddda':'#eee6d2',.1,.64);
 const copper=stage.mat('#bd743c',.72,.30),red=stage.mat('#b44138',.15,.48);
 const gold=stage.mat('#d5b05e',.48,.39),darkCopper=stage.mat('#683c24',.4,.55);
 const green=stage.mat('#447d68',.2,.5);
 box(root,L.base.size,L.base.center,m.bench);
 box(root,[L.base.size[0]-8,9,22],[L.base.center[0],L.base.center[1]+L.base.size[1]/2-5,-6],navy);
 const body=module?L.housing:L.meter;
 h.housing(root,body.size,body.center,navy,9);
 box(root,[body.size[0]-6,body.size[1]-6,1.4],[body.center[0],body.center[1],body.top+.7],face);
 void 0;
 for(let i=0;i<9;i++)box(root,[.6,8,2],[body.center[0]+body.size[0]/2+.1,body.center[1]-47+i*13,body.top-20],m.ink);
 if(module) {
  for(const x of [315,885])cylinder(root,6,24,[x,-148,32],m.black,'y');
  cylinder(root,7,570,[600,-161,32],m.black,'x');
 }

 // The pickup, guide bores and hard stops share dimensions with physics.js.
 box(root,L.railBase.size,L.railBase.center,m.metal);
 const baseBottom=L.railBase.center[2]-L.railBase.size[2]/2, supportFloor=module?70:0;
 for(const dx of [-130,130])for(const dy of [-76,76])
  cylinder(root,9,baseBottom-supportFloor,[L.railBase.center[0]+dx,L.railBase.center[1]+dy,(baseBottom+supportFloor)/2],m.rubber);
 const rail=new THREE.Group();rail.position.set(...L.railOrigin);root.add(rail);
 for(const solid of stationarySolids(state.variant).filter(s=>!['base','reference-standard'].includes(s.id))) {
  const material=solid.id==='hard-stop'?m.black:solid.id==='return-yoke'?navy:m.steel;
  box(rail,solid.s,solid.c,material);
 }
 for(const y of G.rail.rodY)cylinder(rail,G.rail.rodRadius,228,[90,y,24],m.steel,'x');
 // Shielded servo end housing. Its contents are not free-moving scene objects.
 box(rail,[28,44,34],[-38,-75,25],navy);
 for(const x of [-20,200])for(const y of [-94,-56])stage.bolt(rail,[x,y,46.2],2.5);
 h.print(rail,'N',[27,9],[155,-44.15,54],'#9b3832','y');
 h.print(rail,'S',[27,12],[155,0,92.15],'#315579');
 for(const x of [91,219])stage.bolt(rail,[x,57,98.2],3);

 const carriage=new THREE.Group();rail.add(carriage);
 for(const a of translatingSolids(0))box(carriage,a.s,a.c,
  a.id.startsWith('coil')?copper:a.id==='saddle'?navy:a.id==='arm'?face:m.metal);
 for(const y of G.rail.rodY)ring(carriage,G.rail.boreRadius,G.rail.bearingRadius,
  G.rail.bearingLength,[0,y,G.rail.rodZ],m.metal,'x');
 for(const z of [68,69,70,71,72]) {
  box(carriage,[40,.12,.12],[0,-25,z],darkCopper);
  box(carriage,[.12,50,.12],[-20,0,z],darkCopper);
  box(carriage,[.12,50,.12],[20,0,z],darkCopper);
 }
 h.print(carriage,'▼',[7,6],[0,-93,40.12],'#ffe4a1');
 h.print(carriage,`${state.coilTurns} T  ↑`,[38,5],[0,-42.5,73.2]);
 for(const x of [-10,10])stage.bolt(carriage,[x,-75,40.2],2);

 // Native 1 mm ruler: its zero is the pickup centre at the A hard stop.
 const railFloor=L.railBase.center[2]+L.railBase.size[2]/2-L.railOrigin[2];
 box(rail,[220,3,30-railFloor],[90,-112,(30+railFloor)/2],navy);
 box(rail,[210,14,1.5],[90,-107,30.8],face);
 const rulerTex=texture(1260,84,c=>{
  c.fillStyle='#e8e3d0';c.fillRect(0,0,1260,84);c.fillStyle='#1d3945';c.strokeStyle='#1d3945';
  c.textAlign='center';c.textBaseline='bottom';
  for(let mm=0;mm<=180;mm++) {
   const x=(mm+15)*6,major=mm%10===0;c.lineWidth=major?2:1;c.beginPath();
   c.moveTo(x,0);c.lineTo(x,major?32:mm%5===0?24:15);c.stroke();
   if(mm%20===0||mm===180){c.font='25px sans-serif';c.fillText(String(mm),x,73);}
  }
  c.font='16px sans-serif';c.fillText('mm',1230,77);
 });
 panel(rail,[210,14],[90,-107,31.6],rulerTex);
 h.print(rail,'A',[12,8],[0,-107,31.7],'#ad3f35');
 h.print(rail,'B',[12,8],[180,-107,31.7],'#ad3f35');

 // Independent controller in bench form; flush encoders in the module.
 if(!module)box(root,[66,61,18],[L.controls.position[0],L.controls.position[1],15],face);
 const knobs={},ridgeBatches=[];
 function instanceRidges(knob) {
  const ridges=knob.children.slice(2,-1);
  const batch=new THREE.InstancedMesh(ridges[0].geometry,ridges[0].material,ridges.length);
  // Identical rigid solids keep their exact local poses and raycast surfaces.
  ridges.forEach((ridge,i)=>{
   ridge.updateMatrix();batch.setMatrixAt(i,ridge.matrix);knob.remove(ridge);
  });
  batch.instanceMatrix.needsUpdate=true;batch.castShadow=true;batch.receiveShadow=true;
  batch.computeBoundingBox();batch.computeBoundingSphere();knob.add(batch);ridgeBatches.push(batch);
 }
 for(const id of ['position','speed','gate',...(state.minimal?['cursor']:[])]) {
  const p=L.controls[id];
  ring(root,15.8,18,2,[p[0],p[1],p[2]+4],m.metal,'z');
  knobs[id]=h.dialKnob(root,[p[0],p[1],p[2]+10],G.knob.radius);
  instanceRidges(knobs[id]);
  stage.register(id,knobs[id],['turn']);
  const label=id==='position'?'TARGET x / mm':id==='speed'?'SPEED / mm·s⁻¹':id==='cursor'?'CURSOR t / s':'WINDOW / s';
  void 0;
 }
 const lamps={};
 for(const [id,label,color] of [['power','POWER',m.black],['arm','ARM',gold],['run','RUN / STOP',green],['direction','A ↔ B',m.black],['input','INPUT',m.black],['range','RANGE / mV',gold]]) {
  const p=L.controls[id];cylinder(root,12,3,[p[0],p[1],p[2]+3.5],m.metal);
  const cap=cylinder(root,9,5,[p[0],p[1],p[2]+7.5],color);stage.register(id,cap,['press']);
  void 0;
  const mat=stage.mat('#203b38',.1,.35);lamps[id]=mat;
  cylinder(root,2.4,1.4,[p[0]+17,p[1]+1,p[2]+3],mat);
 }

 // Actual reference components, not a specification or correction board.
 const spc=L.standard.center,baseZ=module?72:2;
 h.housing(root,[220,54,12],[spc[0],spc[1],baseZ+6],m.metal,3);
 const top=baseZ+12;
 cylinder(root,17,77,[spc[0]-51,spc[1],top+19],m.black,'x');
 class WindingCurve extends THREE.Curve {
  constructor(start,end){super();this.start=start;this.end=end;}
  getPoint(t,target=new THREE.Vector3()) {
   const angle=t*29*TAU;
   return target.set(spc[0]+this.start+t*(this.end-this.start),
    spc[1]+18*Math.cos(angle),top+19+18*Math.sin(angle));
  }
 }
 for(const [start,end] of [[-86,-54],[-48,-16]])
  mesh(root,new THREE.TubeGeometry(new WindingCurve(start,end),29*20,.5,8,false),copper);
 for(const x of [-92,-10])box(root,[5,40,39],[spc[0]+x,spc[1],top+19.5],navy);
 h.print(root,'M 100.00 mH',[79,6],[spc[0]-51,spc[1]-23,top+.2]);
 for(const [j,value] of [20,40,60,80].entries()) {
  const x=spc[0]+13+j*23;
  h.housing(root,[20,26,13],[x,spc[1]+3,top+6.5],green,2);
  h.print(root,`${value}.00`,[18,5],[x,spc[1]+11,top+13.2]);
  h.print(root,'mV',[12,4],[x,spc[1]-5,top+13.2]);
  for(const dy of [-14,14])cylinder(root,1,5,[x,spc[1]+dy,top+4],m.metal,'y');
 }
 h.cable(root,[[spc[0]-88,spc[1]-11,top+20],[spc[0]-105,spc[1]-34,top+13],
  [610,module?-165:-161,body.top+10],[L.controls.input[0],L.controls.input[1]+20,body.top+3]],red,1);
 h.cable(root,[[spc[0]-14,spc[1]+11,top+20],[spc[0]+6,spc[1]-35,top+13],
  [618,module?-170:-166,body.top+10],[L.controls.input[0]+12,L.controls.input[1]+20,body.top+3]],m.black,1);

 // Flexible pickup leads are routed out of the pole gap along the side arm.
 // Both sockets are physical hardware, not invisible control targets.
 const socketX=module?[848,884]:[920,940],socketY=module?-113:-93;
 const sockets=socketX.map((x,i)=>{
  const p=[x,socketY,body.top+3],end=h.terminal(root,p,i?m.black:red);
  h.print(root,i?'LO':'HI',[18,6],[x,socketY+13,body.top+1.6]);return end;
 });
 function leadPath(i) {
  const [ox,oy,oz]=L.railOrigin,x=state.positionMM,dx=i?12:-12,d=i*5;
  return [[ox+x+dx,oy-23,oz+73.8],[ox+x+dx,oy-39,oz+74.8],
   [ox+x+dx,oy-63,oz+70],[ox+x+dx,oy-128-d,oz+32],
   [module?625:546,module?-63-d:-77-d,module?100:45],
   [module?620:615,module?-173-d:-155-d,body.top+12],
   [sockets[i][0],module?-159-d:-144-d,body.top+18],sockets[i]];
 }
 const leads=sockets.map((_,i)=>h.cable(root,leadPath(i),i?m.rubber:red,1.05));
 // The series shunt and common-return contact are mounted clear of the rail.
 const shunt=[module?618:576,module?-128:-56,module?82:16];
 if(!module) {
  box(root,[48,35,12],[shunt[0],shunt[1],9],green);
  for(const dx of [-20,20])for(const dy of [-13,13])
   cylinder(root,2,3,[shunt[0]+dx,shunt[1]+dy,1.5],m.metal);
 }
 const mount=module?70:15;
 box(root,[14,7,5],[shunt[0]-8,shunt[1]+4,mount+3],face);
 for(const dx of [-17,1,17])stage.bolt(root,[shunt[0]+dx,shunt[1]+4,mount+5.7],2);
 box(root,[12,5,1],[shunt[0]+9,shunt[1]+4,mount+5],copper);
 h.print(root,'SHUNT 0.390 Ω',[43,5],[shunt[0],shunt[1]-9,mount+.8]);
 const motorReturn=module?
  [[L.railOrigin[0]-48,-161,42],[590,-182,82],[shunt[0]-17,shunt[1]-24,shunt[2]+5]]:
  [[217,-170,30],[250,-170,8],[520,-170,8],[540,-150,18],
   [540,-100,18],[shunt[0]-17,shunt[1]-24,shunt[2]+5]];
 h.cable(root,[[L.railOrigin[0]-48,L.railOrigin[1]-75,L.railOrigin[2]+25],
  ...motorReturn,
  [shunt[0]-17,shunt[1]+4,mount+5.7]],m.black,1.2);
 const driveY=module?-195:-180;
 h.cable(root,[[L.railOrigin[0]-48,L.railOrigin[1]-75,L.railOrigin[2]+25],
  [L.railOrigin[0]-48,-161,42],[615,driveY,body.top+12],
  [socketX[0]+10,driveY,body.top+18],[socketX[0]+10,socketY-10,body.top+3]],red,1.2);
 h.cable(root,[[shunt[0]+17,shunt[1]+4,mount+5.7],
  [shunt[0]+27,shunt[1]-25,body.top+12],[615,driveY+7,body.top+12],
  [socketX[1],driveY+7,body.top+18],sockets[1]],m.black,1.2);
 for(const [j,label] of ['W','Z'].entries()) {
  const p=[module?848+j*36:920+j*20,module?-87:-57,body.top+3];
  h.terminal(root,p,j?green:m.metal);void 0;
 }
 let cablePose=state.positionMM;
 const wiredRender=stage.render;
 stage.render=view=>{
  if(cablePose!==state.positionMM) {
   leads.forEach((lead,i)=>{const old=lead.geometry;
    lead.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leadPath(i).map(p=>new THREE.Vector3(...p))),100,1.05,10,false);
    old.dispose();});cablePose=state.positionMM;
  }
  wiredRender(view);
 };

 const sp=L.screen.center,ss=L.screen.size;
 box(root,[ss[0]+8,ss[1]+8,4],[sp[0],sp[1],sp[2]-3.7],m.black);
 box(root,[ss[0]+3,ss[1]+3,1.2],[sp[0],sp[1],sp[2]-1.1],m.metal);
 const lcd=texture(1160,Math.round(1160*ss[1]/ss[0]),()=>{});
 const lcdFace=panel(root,ss,sp,lcd);if(lcdFace)lcdFace.castShadow=false;
 const rigidBatches=[
  ...batchRigidMeshes(carriage),
  ...batchRigidMeshes(root,new Set([carriage,...leads]))
 ];
 let lastKey=null,shadowPose=null;
 function sync() {
  carriage.position.x=state.positionMM;
  for(const id of Object.keys(knobs))h.spin(knobs[id],-TAU*state.shafts[id]+Math.PI/2);
  // Light-space shadows do not change with camera or voltage-display updates.
  const pose=JSON.stringify([state.positionMM,...Object.keys(knobs).map(id=>state.shafts[id])]);
  if(pose!==shadowPose) {
   for(const light of shadowLights)light.shadow.needsUpdate=true;
   shadowPose=pose;
  }
  const light={power:state.power,arm:state.armed,run:state.running,direction:state.targetMM===180};
  for(const [id,mat] of Object.entries(lamps)) {
   mat.color.set(light[id]?'#78d9a5':'#203b38');mat.emissive.set(light[id]?'#20573b':'#000000');
  }
  const reading=read();
  const key=JSON.stringify([reading.status,reading.voltageMV,reading.positionMM,reading.targetMM,
   reading.speedMMS,reading.gateS,reading.inputMode,reading.rangeMV,reading.clockS,
   reading.standardCurrentMA,reading.cursor?.settingS]);
  if(lcd&&key!==lastKey){drawRawLCD(lcd.canvas.getContext('2d'),reading);lcd.texture.needsUpdate=true;lastKey=key;}
 }
 const baseRender=stage.render;sync();
 let lastFrameKey=null;
 const invalidate=()=>{lastFrameKey=null;};
 canvas?.addEventListener('webglcontextrestored',invalidate);
 return {...stage,render(view){
   // Physical time advances through actions, not repeated animation frames.
   const key=JSON.stringify([view,state.phase,state.t,state.power,state.armed,state.running,
    state.positionMM,state.targetMM,state.speedMMS,state.gateS,state.inputMode,
    state.rangeMV,state.cursorS,state.shafts]);
   if(key===lastFrameKey)return;
   sync();baseRender(view);lastFrameKey=key;
  },audit:()=>read.physicsReport(),
  destroy(){canvas?.removeEventListener('webglcontextrestored',invalidate);
   rigidBatches.forEach(batch=>batch.geometry.dispose());
   ridgeBatches.forEach(batch=>batch.dispose());stage.destroy();gl?.dispose();
   surfaceMaterials.forEach(material=>material.dispose());}};
}
