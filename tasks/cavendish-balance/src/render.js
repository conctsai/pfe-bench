import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,sourceRadius,carrierLimits} from './geometry.js';
import {mechanicalPose,opticalMM,calibration} from './physics.js';

const pose=(target,zoom,vertical=65,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const balanceView=s=>{const p=layout(s.variant),bench=s.variant==='bench';return pose([p.pivot[0],p.pivot[1],p.pivot[2]+(bench?75:44)],bench?2.35:3.0,30,22);};
export const plateView=s=>{const p=layout(s.variant);return pose(p.plate,5.5,80,0);};
export const recorderView=s=>{const p=layout(s.variant);return pose(p.face,s.variant==='bench'?3.4:4.0,77,0);};
export const controlsView=s=>{const p=layout(s.variant);return pose([p.face[0],p.controls.source[1]+12,p.console.top+5],3.1,72,0);};
export const opticalView=s=>{const p=layout(s.variant);return pose([p.pivot[0]+p.opticalLength,p.pivot[1],p.pivot[2]+10],6.8,12,90);};

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage;
 const p=layout(state.variant),isModule=state.variant==='module',R=sourceRadius(state.variant);
 const navy=stage.mat(isModule?'#dce4df':'#23465a',.38,.43);
 const cream=stage.mat('#e8e4d5',.1,.65),bronze=stage.mat('#947149',.72,.32);
 const gold=stage.mat('#b79247',.72,.28),red=stage.mat('#a53a32',.2,.55);
 const green=stage.mat('#206b59',.12,.56);
 const glass=stage.mat('#c4dce1',.05,.17);glass.transparent=true;glass.opacity=.14;glass.depthWrite=false;
 const label=(text,size,pos,color='#263c47',axis='z')=>h.print(root,text,size,pos,color,axis);
 const displays=[];
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1100,12,32],[590,309,-7],m.black);
 for(const x of [90,1090])box(root,[25,570,10],[x,0,-33],m.black);
 h.housing(root,[p.console.size[0],p.console.size[1],p.console.size[2]-2],[p.console.center[0],p.console.center[1],p.console.center[2]-1],navy,10);
 box(root,[p.console.size[0]-10,p.console.size[1]-10,2],[p.console.center[0],p.console.center[1],p.console.top-1],cream);
 if(!isModule)h.housing(root,[270,264,20],[p.pivot[0],p.pivot[1],18],navy,8);
 label(isModule?'CB-420':'CB-650',
  [isModule?330:382,12],[isModule?684:p.face[0],isModule?169:-29,p.console.top+.2]);

 const balance=new THREE.Group();balance.position.set(...p.pivot);root.add(balance);
 const localZ=z=>z-p.pivot[2];
 const floor=p.pivot[2]-p.cellHalfZ-p.wall;
 cylinder(balance,p.pierRadius,floor-p.deckZ,[0,0,localZ((floor+p.deckZ)/2)],m.black);
 ring(balance,p.rotorInner+.5,R+10,3,[0,0,localZ(p.rotorBottom-3)],m.metal,'z');
 const carrier=new THREE.Group();balance.add(carrier);
 ring(carrier,p.rotorInner,R+12,p.rotorThickness,[0,0,localZ(p.rotorBottom+p.rotorThickness/2)],m.black,'z');
 const orbit=R+G.sourceStop.orbitOffset;
 const pad=2*Math.asin((G.sourceStop.movingRadius+G.sourceStop.fixedRadius)/(2*orbit));
 const [azA,azB]=carrierLimits(state.variant);
 box(carrier,[8,4,p.rotorThickness],[R+12,0,localZ(p.rotorBottom+p.rotorThickness/2)],m.black);
 cylinder(carrier,G.sourceStop.movingRadius,p.rotorThickness,[orbit,0,localZ(p.rotorBottom+p.rotorThickness/2)],gold);
 for(const a of [azA*Math.PI/180-pad,azB*Math.PI/180+pad]) {
  const height=p.rotorBottom+p.rotorThickness+1-p.deckZ;
  cylinder(balance,G.sourceStop.fixedRadius,height,[orbit*Math.cos(a),orbit*Math.sin(a),localZ(p.deckZ+height/2)],red);
 }
 for(const sign of [-1,1]) {
  const postBottom=p.rotorBottom+p.rotorThickness,postTop=p.pivot[2]-p.sourceRadius;
  cylinder(carrier,isModule?6:8,postTop-postBottom,[sign*R,0,localZ((postBottom+postTop)/2)],m.metal);
  mesh(carrier,new THREE.SphereGeometry(p.sourceRadius,64,40),bronze,[sign*R,0,0]);
  // Solid collar belongs to the sphere/post rigid subassembly.
  ring(carrier,4,9,2,[sign*R,0,-p.sourceRadius+1],m.black,'z');
 }
 const azimuth=texture(1024,1024,c=>{
  c.fillStyle='#dedacc';c.fillRect(0,0,1024,1024);c.translate(512,512);
  c.strokeStyle='#253a44';c.fillStyle='#253a44';c.textAlign='center';c.textBaseline='middle';
  for(let d=0;d<360;d+=5){const a=d*Math.PI/180;c.lineWidth=d%30?2:4;c.beginPath();
   c.moveTo(442*Math.cos(a),-442*Math.sin(a));c.lineTo((d%30?466:482)*Math.cos(a),-(d%30?466:482)*Math.sin(a));c.stroke();}
  for(const [text,d] of [['A',carrierLimits(state.variant)[0]],['90',90],['B',carrierLimits(state.variant)[1]]]){
   const a=d*Math.PI/180;c.font='bold 44px sans-serif';c.fillText(text,408*Math.cos(a),-408*Math.sin(a));}
 });
 const disk=panel(root,[2*(R+36),2*(R+36)],[p.pivot[0],p.pivot[1],p.deckZ+.25],azimuth);
 if(disk)disk.castShadow=false;
 // Real closed air cell around the probes; split roof has a small fibre hole.
 box(balance,[2*(p.cellHalfX+p.wall),2*(p.cellHalfY+p.wall),p.wall],[0,0,-p.cellHalfZ-p.wall/2],m.black);
 for(const sign of [-1,1]) {
  box(balance,[p.wall,2*(p.cellHalfY+p.wall),2*p.cellHalfZ],[sign*(p.cellHalfX+p.wall/2),0,0],glass);
  box(balance,[2*p.cellHalfX,p.wall,2*p.cellHalfZ],[0,sign*(p.cellHalfY+p.wall/2),0],glass);
  box(balance,[p.cellHalfX,2*(p.cellHalfY+p.wall),p.wall],[sign*(p.cellHalfX+4)/2,0,p.cellHalfZ+p.wall/2],glass);
  box(balance,[4,p.cellHalfY, p.wall],[0,sign*(p.cellHalfY+4)/2,p.cellHalfZ+p.wall/2],glass);
  for(const side of [-1,1])box(balance,[3,3,2*(p.cellHalfZ+p.wall)],
   [sign*(p.cellHalfX+p.wall/2),side*(p.cellHalfY+p.wall/2),0],m.metal);
 }
 const swing=new THREE.Group();balance.add(swing);
 cylinder(swing,p.rodRadius,2*p.a,[0,0,0],m.metal,'x');
 for(const sign of [-1,1])mesh(swing,new THREE.SphereGeometry(p.probeRadius,40,28),gold,[sign*p.a,0,0]);
 box(swing,[1,8,12],[-.5,0,10],m.steel);
 cylinder(swing,1.5,9,[0,0,3],m.black);
 for(const pin of mechanicalPose(0,90,state.variant).pins)cylinder(balance,1.5,28,[pin[0],pin[1],-5],m.black);
 // A native 32 micrometre diameter fibre, not an exaggerated spring.
 cylinder(balance,.016,p.towerTop-16-(p.pivot[2]+16),[0,0,(p.towerTop-16-p.pivot[2]+16)/2],m.steel);
 if(isModule) {
  cylinder(root,12,p.towerTop-p.deckZ,[p.pivot[0],p.pivot[1]+111,(p.towerTop+p.deckZ)/2],navy);
  box(root,[32,132,12],[p.pivot[0],p.pivot[1]+53,p.towerTop-7],navy);
  ring(root,R+31,R+35,3,[p.pivot[0],p.pivot[1],p.deckZ+30],m.metal,'z');
 } else {
  for(const sign of [-1,1])cylinder(root,7,p.towerTop-p.deckZ,[p.pivot[0]+sign*126,p.pivot[1],(p.towerTop+p.deckZ)/2],m.metal);
  box(root,[266,25,13],[p.pivot[0],p.pivot[1],p.towerTop-6.5],navy);
 }
 cylinder(root,7,17,[p.pivot[0],p.pivot[1],p.towerTop-13],gold);
 if(isModule) {
  const headLabel=label('TORSION FIBRE',[96,9],[p.pivot[0],p.pivot[1]+53,p.towerTop-.85]);
  if(headLabel)headLabel.rotation.z=Math.PI/2;
 } else label('CB-1',[170,10],[p.pivot[0],p.pivot[1],p.towerTop+.15]);
 label('X',[191,10],[p.pivot[0],p.pivot[1]+112,p.deckZ+.7]);
 // Straight, calibrated optical path: normal incidence via a beamsplitter.
 const [px,py,pz]=p.pivot,sx=px+p.opticalLength,sz=pz+10;
 const screenBase=isModule?p.deckZ:30;
 if(!isModule) {
  h.housing(root,[92,144,18],[sx,py,21],navy,5);
  box(root,[p.opticalLength-140,18,10],[(px+140+sx)/2,py+24,18],m.metal);
  label('OPTICAL BASELINE  L = '+p.opticalLength+' mm',[260,10],[(px+140+sx)/2,py+24,23.2]);
 }
 for(const sign of [-1,1]) {
  cylinder(root,4,sz-p.screenHeight/2-screenBase,[sx,py+sign*(p.screenWidth/2+6),(sz-p.screenHeight/2+screenBase)/2],m.metal);
  box(root,[7,5,p.screenHeight+10],[sx,py+sign*(p.screenWidth/2+2.5),sz],navy);
  box(root,[7,p.screenWidth+10,5],[sx,py,sz+sign*(p.screenHeight/2+2.5)],navy);
 }
 const ruler=texture(1024,Math.round(1024*p.screenHeight/p.screenWidth),c=>{
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle='#e9efdf';c.fillRect(0,0,w,hh);
  c.fillStyle='#293f48';c.textAlign='center';c.textBaseline='middle';c.font='bold 37px sans-serif';
  c.fillText('TRANSMISSION TARGET',w/2,hh*.10);
  c.font='30px sans-serif';c.fillText('s / mm   ·   CCD 0.001 mm',w/2,hh*.91);
  const x=v=>w*(.5+v/p.screenWidth),y=hh*(.5+7/p.screenHeight);
  c.strokeStyle='#293f48';c.lineWidth=2;c.beginPath();c.moveTo(x(-30),y);c.lineTo(x(30),y);c.stroke();
  for(let mm=-30;mm<=30;mm++){
   const major=mm%5===0;c.lineWidth=major?2:1;c.beginPath();c.moveTo(x(mm),y);c.lineTo(x(mm),y+(major?hh*.08:hh*.04));c.stroke();
   if(mm%10===0){c.font='29px monospace';c.fillText(String(mm),x(mm),y+hh*.14);}
  }
  c.strokeStyle='#b37669';c.lineWidth=1;c.beginPath();c.moveTo(x(0),hh*.28);c.lineTo(x(0),hh*.54);c.stroke();
  c.font='28px sans-serif';c.fillStyle='#405e65';c.fillText('L = '+p.opticalLength+' mm',w/2,hh*.22);
 });
 const target=panel(root,[p.screenWidth,p.screenHeight],[sx+.05,py,sz],ruler,'x');
 if(target)target.castShadow=false;
 const beamMat=new THREE.LineBasicMaterial({color:'#269d55',transparent:true,opacity:.72});
 const beam=(points)=>{
  const obj=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(v=>new THREE.Vector3(...v))),beamMat);
  obj.userData.ignoreRay=true;root.add(obj);return obj;
 };
 const splitterX=sx-68;
 beam([[splitterX,py-19,sz],[splitterX,py,sz],[px,py,sz]]);
 const outgoing=beam([[px,py,sz],[sx,py,sz]]);
 const luminous=new THREE.MeshBasicMaterial({color:'#32ed58',side:THREE.DoubleSide});
 const spot=mesh(root,new THREE.CircleGeometry(.35,32),luminous,[sx+.18,py,sz]);spot.rotation.y=Math.PI/2;spot.castShadow=false;spot.userData.ignoreRay=true;
 const haloMat=new THREE.MeshBasicMaterial({color:'#79ea6c',side:THREE.DoubleSide,transparent:true,opacity:.22,depthWrite:false});
 const halo=mesh(root,new THREE.CircleGeometry(.95,32),haloMat,[sx+.12,py,sz]);halo.rotation.y=Math.PI/2;halo.castShadow=false;halo.userData.ignoreRay=true;
 cylinder(root,9,34,[splitterX,py-37,sz],navy,'y');
 cylinder(root,5.7,2,[splitterX,py-19,sz],green,'y');
 const splitter=box(root,[7,1,11],[splitterX,py,sz],glass);splitter.rotation.z=Math.PI/4;
 cylinder(root,3,sz-7-screenBase,[splitterX,py,(sz-7+screenBase)/2],m.metal);
 cylinder(root,3,sz-10-screenBase,[splitterX,py-37,(sz-10+screenBase)/2],m.metal);
 label('CLASS 1  •  532 nm',[88,8],[splitterX,py-39,sz+9.5]);
 let ccdSocket;
 if(isModule) {
  ccdSocket=h.terminal(root,[p.face[0]+130,p.face[1]+61,p.console.top],m.black);
 } else {
  const socket=new THREE.Group();
  socket.position.set(p.face[0]+130,p.console.center[1]+p.console.size[1]/2,p.console.top-10);
  socket.rotation.x=-Math.PI/2;root.add(socket);
  h.terminal(socket,[0,0,0],m.black);
  ccdSocket=[socket.position.x,socket.position.y+12,socket.position.z];
 }
 h.cable(root,[[sx,py+45,sz-30],[sx+12,py+45,screenBase+15],ccdSocket],m.rubber,1.8);
 // The screen renders exactly the quantized values returned by world.read().
 const faceWidth=isModule?310:382,faceHeight=91;
 box(root,[faceWidth+9,faceHeight+9,4],[p.face[0],p.face[1],p.face[2]-1],m.black);
 const lcd=texture(1536,Math.round(1536*faceHeight/faceWidth),()=>{});
 if(lcd) {
  const screen=panel(root,[faceWidth,faceHeight],[p.face[0],p.face[1],p.face[2]+1.05],lcd);
  screen.castShadow=false;
  displays.push({tex:lcd,draw:c=>{
   const d=state.display,w=c.canvas.width,hh=c.canvas.height;
   const signed=v=>(v<0?'−':'+')+Math.abs(v).toFixed(3);
   c.fillStyle='#102c35';c.fillRect(0,0,w,hh);c.textAlign='left';c.textBaseline='middle';
   c.fillStyle='#a9c9c5';c.font=`${hh*.079}px sans-serif`;
   c.fillText('s / mm',w*.035,hh*.11);
   c.fillStyle='#d7f4a1';c.font=`600 ${hh*.215}px monospace`;
   c.fillText(d.overload?'OVER':signed(d.s_mm),w*.032,hh*.29,w*.42);
   c.fillStyle='#d9eae0';c.font=`${hh*.078}px monospace`;
   c.fillText('SOURCE '+d.carrier_deg.toFixed(2)+' deg',w*.035,hh*.47);
   c.fillStyle='#91b7b9';c.font=`${hh*.057}px sans-serif`;
   c.fillText('0.001 mm',w*.035,hh*.57);
   c.strokeStyle='#527477';c.lineWidth=2;c.beginPath();c.moveTo(w*.476,hh*.07);c.lineTo(w*.476,hh*.93);c.stroke();
   c.fillStyle='#d3e4dc';c.font=`${hh*.075}px monospace`;
   c.fillText('t '+d.time_s.toFixed(1)+' s',w*.51,hh*.11);
   c.fillStyle='#8fb6ba';c.font=`${hh*.065}px sans-serif`;

  }});
 }
 const plateW=isModule?195:238,plateH=134;
 if(!isModule)for(const dx of [-plateW/2+10,plateW/2-10])for(const dy of [-plateH/2+10,plateH/2-10])
  cylinder(root,4,p.plate[2]-4,[p.plate[0]+dx,p.plate[1]+dy,(p.plate[2]-4)/2],m.black);
 box(root,[plateW+5,plateH+5,isModule?3:4],[p.plate[0],p.plate[1],p.plate[2]-(isModule?1.5:2)],m.metal);
 const engraved=texture(1200,Math.round(1200*plateH/plateW),c=>{
  const w=c.canvas.width,hh=c.canvas.height,cal=calibration(state.variant);
  c.fillStyle='#eee7cc';c.fillRect(0,0,w,hh);c.strokeStyle='#81704c';c.lineWidth=4;c.strokeRect(12,12,w-24,hh-24);
  c.fillStyle='#283c46';c.textBaseline='middle';c.textAlign='left';c.font=`bold ${hh*.075}px sans-serif`;
  c.fillText('CB-1',w*.04,hh*.085,w*.92);
  const lines=[
   'a = '+cal.a_mm.toFixed(1)+' mm    b = '+cal.b_mm.toFixed(1)+' mm',
   'm = '+cal.m_kg.toFixed(5)+' kg  (each probe)',
   'I = '+cal.I_kg_m2.toExponential(5)+' kg m²',
   'L = '+cal.L_mm.toFixed(1)+' mm  (mirror → target)',
   'G = 6.67430 × 10⁻¹¹ m³ kg⁻¹ s⁻²',

  ];
  c.font=`${hh*.061}px sans-serif`;lines.forEach((text,i)=>c.fillText(text,w*.043,hh*(.205+i*.085),w*.914));
 });
 const plate=panel(root,[plateW,plateH],[...p.plate.slice(0,2),p.plate[2]+.03],engraved);
 if(plate) {
  plate.castShadow=false;
  // Engraving is a surface decal: avoid distant depth-buffer z-fighting
  // without moving the calibration plate or changing any native length.
  plate.material.polygonOffset=true;
  plate.material.polygonOffsetFactor=-1;
  plate.material.polygonOffsetUnits=-2;
 }
 // Public controls use actual mesh surfaces; no invisible hit boxes.
 const cp=p.controls.source,top=p.console.top;
 const dialTex=texture(512,512,c=>{
  c.clearRect(0,0,512,512);c.translate(256,256);c.strokeStyle='#263c47';c.fillStyle='#263c47';
  for(let i=0;i<60;i++){const a=i*Math.PI/30;c.lineWidth=i%5?1.5:3;c.beginPath();
   c.moveTo(197*Math.cos(a),197*Math.sin(a));c.lineTo((i%5?213:228)*Math.cos(a),(i%5?213:228)*Math.sin(a));c.stroke();}
 });
 const dial=panel(root,[64,64],[cp[0],cp[1],top+.16],dialTex);
 if(dial){dial.material.transparent=true;dial.material.depthWrite=false;dial.castShadow=false;}
 cylinder(root,24,3.5,[cp[0],cp[1],top+1.75],m.metal);
 cylinder(root,22,2,[cp[0],cp[1],cp[2]-6.5],m.black);
 cylinder(root,6,9,[cp[0],cp[1],top+6],m.steel);
 const sourceKnob=h.dialKnob(root,cp,G.knob.radius);stage.register('source',sourceKnob,['turn']);
 label('φ / deg',[113,8],[cp[0],cp[1]-39,top+.2]);
 label('°',[146,7],[cp[0]+8,cp[1]-52,top+.2]);
 function button(id,pos,material,text) {
  cylinder(root,12,3,[pos[0],pos[1],top+1.5],m.metal);
  cylinder(root,5,3,[pos[0],pos[1],top+4.5],m.black);
  const cap=cylinder(root,9,4,pos,material);stage.register(id,cap,['press']);
  label(text,[84,9],[pos[0],pos[1]-22,top+.2]);
 }
 button('kick',p.controls.kick,gold,'PULSE +');
 button('record',p.controls.record,green,'t₀');
 if(!isModule)h.cable(root,[[p.console.center[0]-p.console.size[0]/2,p.controls.source[1],48],
  [485,p.controls.source[1],35],[p.pivot[0]+122,p.pivot[1]-95,35],[p.pivot[0]+70,p.pivot[1]-62,p.deckZ+10]],m.rubber,3);
 function sync() {
  carrier.rotation.z=state.pose.carrierDeg*Math.PI/180;
  h.spin(sourceKnob,-2*Math.PI*state.winding.source+Math.PI/2);
  swing.rotation.z=state.pose.theta;
  const displacement=opticalMM(state.pose.theta,state.variant);
  spot.position.y=py+displacement;halo.position.y=py+displacement;
  outgoing.geometry.attributes.position.setXYZ(1,sx,py+displacement,sz);
  outgoing.geometry.attributes.position.needsUpdate=true;outgoing.geometry.computeBoundingSphere();
  for(const d of displays) {d.draw(d.tex.canvas.getContext('2d'));d.tex.texture.needsUpdate=true;}
 }
 const baseRender=stage.render;
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return readDisplay.physicsReport();}};
}
