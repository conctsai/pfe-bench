import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,mechanicalClearance} from './geometry.js';
import {CHANNELS,MODES,contactGeometry,THERMAL_REFERENCE} from './physics.js';

// Shadow depth depends on physical geometry, not a new LCD reading or camera.
// Keep every mesh and native display texture; avoid redundant software-GPU passes.
export function createShadowRefresh(scene,rotors){
 const lights=[];
 scene.traverse(o=>{
  if(o.castShadow&&o.shadow){
   o.shadow.mapSize.set(1024,1024);o.shadow.autoUpdate=false;lights.push(o);
  }
 });
 let previous=null;
 return ()=>{
  const stamp=rotors.flatMap(o=>[...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()]).join(',');
  const changed=stamp!==previous;previous=stamp;
  if(changed)for(const light of lights)light.shadow.needsUpdate=true;
  return changed;
 };
}

// Diagnostics only: read actual mesh vertices in world coordinates. For these
// fixed Z-axis bearings, a full rotary envelope covers every intervening angle,
// including multi-turn actions whose end orientations are identical.
function rotaryEnvelope(object){
 object.updateWorldMatrix(true,true);
 const axis=object.getWorldPosition(new THREE.Vector3()),p=new THREE.Vector3();
 let rMin=Infinity,rMax=0,zMin=Infinity,zMax=-Infinity;
 object.traverse(mesh=>{
  const vertices=mesh.geometry?.attributes?.position;if(!vertices)return;
  for(let i=0;i<vertices.count;i++){
   p.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
   const r=Math.hypot(p.x-axis.x,p.y-axis.y);
   rMin=Math.min(rMin,r);rMax=Math.max(rMax,r);
   zMin=Math.min(zMin,p.z);zMax=Math.max(zMax,p.z);
  }
 });
 if(!Number.isFinite(zMin))throw Error('Motion audit needs real mesh geometry');
 return {axis,rMin,rMax,zMin,zMax};
}
function constraintBounds(objects){
 const bounds=new THREE.Box3();
 for(const object of Array.isArray(objects)?objects:[objects]){
  object.updateWorldMatrix(true,true);bounds.expandByObject(object,true);
 }
 if(bounds.isEmpty())throw Error('Empty motion constraint');
 return bounds;
}
export function createRotationMonitor(assemblies){
 let maximum=0;
 const peaks={};
 return {sample(){
  let current=0;const clearances={},envelopes=[],pairs={};
  for(const {id,rotor,floors={},ceilings={},bores={}} of assemblies){
   const moving=rotaryEnvelope(rotor),gaps={};
   for(const [name,objects] of Object.entries(floors))
    gaps[name]=moving.zMin-constraintBounds(objects).max.z;
   for(const [name,objects] of Object.entries(ceilings))
    gaps[name]=constraintBounds(objects).min.z-moving.zMax;
   for(const [name,object] of Object.entries(bores)){
    const wall=rotaryEnvelope(object);
    const radialGap=wall.rMin-moving.rMax-Math.hypot(moving.axis.x-wall.axis.x,moving.axis.y-wall.axis.y);
    gaps[name]=Math.max(radialGap,wall.zMin-moving.zMax,moving.zMin-wall.zMax);
   }
   if(!Object.keys(gaps).length)throw Error('Unconstrained moving part in audit');
   const penetration=Math.max(0,...Object.values(gaps).map(gap=>-gap));
   clearances[id]=gaps;peaks[id]=Math.max(peaks[id]??0,penetration);
   current=Math.max(current,penetration);envelopes.push({id,...moving});
  }
  // Mutual envelopes also audit neighbouring controls, not just their seats.
  for(let i=0;i<envelopes.length;i++)for(let j=0;j<i;j++){
   const a=envelopes[i],b=envelopes[j];
   const radialGap=Math.hypot(a.axis.x-b.axis.x,a.axis.y-b.axis.y)-a.rMax-b.rMax;
   const gap=Math.max(radialGap,a.zMin-b.zMax,b.zMin-a.zMax);
   pairs[`${b.id}/${a.id}`]=gap;
   const penetration=Math.max(0,-gap);
   peaks[a.id]=Math.max(peaks[a.id],penetration);peaks[b.id]=Math.max(peaks[b.id],penetration);
   current=Math.max(current,penetration);
  }
  maximum=Math.max(maximum,current);
  return {max_recorded_penetration:maximum,current_penetration:current,
   moving_clearance_mm:clearances,assembly_clearance_mm:pairs,recorded_penetration_mm:{...peaks}};
 }};
}

export function createContactMonitor(carriage,stop,deck){
 let maximum=0;
 return {sample(){
  const a=constraintBounds(carriage),b=constraintBounds(stop),f=constraintBounds(deck);
  const gaps={contact:b.min.x-a.max.x,deck:a.min.z-f.max.z};
  const current=Math.max(0,...Object.values(gaps).map(v=>-v));
  maximum=Math.max(maximum,current);
  return {current_penetration:current,max_recorded_penetration:maximum,contact_clearance_mm:gaps};
 }};
}

export function makeRenderer(canvas,state,renderSize,read){
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,texture,panel,materials:m}=stage,h=hardware(stage),L=layout(state);
 const integrated=state.variant==='module',E=L.enclosure;
 const navy=stage.mat('#234a5b',.35,.42),cream=stage.mat('#e5e3d7',.1,.64);
 const copper=stage.mat('#b77c49',.73,.28),coldBlue=stage.mat('#367b9d',.28,.42);
 const orange=stage.mat('#c56f36',.22,.52),red=stage.mat('#ab433d',.1,.55);
 const green=stage.mat('#329a71',.05,.4),foam=stage.mat('#343e43',0,.95);
 const displays=[],knobs={},lamps={},mounts={},buttons={},scannerParts=[];
 const text=(s,size,pos,color='#233c46')=>h.print(root,s,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1090,12,20],[600,283,-7],m.black);
 h.housing(root,E.size,E.center,integrated?cream:navy,9);
 const faceplate=box(root,[E.size[0]-6,E.size[1]-6,G.faceplateThickness],
  [E.center[0],E.center[1],E.top+G.faceplateThickness/2],cream);
 // The stock housing has 6 mm feet; extend them to this bench's actual Z=0.
 const extraFoot=E.center[2]-E.size[2]/2-6;
 for(const dx of [-E.size[0]/2+12,E.size[0]/2-12])for(const dy of [-E.size[1]/2+12,E.size[1]/2-12])
  if(extraFoot>0)cylinder(root,7,extraFoot,[E.center[0]+dx,E.center[1]+dy,extraFoot/2],m.rubber);
 if(integrated){
  box(root,[E.size[0]-12,2,19],[600,E.center[1]-E.size[1]/2-.3,64],navy);
  box(root,[2,374,.6],[570,22,E.top+1.9],m.metal);
  text('B10',[44,12],[265,180,E.top+2.1]);
 }else{
  text('B10',[44,12],[218,150,E.top+2.1]);
 }
 const marks=read();
 text(`C* ${marks.markC.toFixed(1)} °C   I* ${marks.markA.toFixed(2)} A`,
  [222,12],[integrated?407:365,integrated?180:150,E.top+2.1]);
 const thermalDeck=box(root,L.thermalFoot.size,L.thermalFoot.center,integrated?m.metal:navy);
 for(let i=0;i<10;i++)box(root,[1,9,2],[E.center[0]+E.size[0]/2+.2,E.center[1]-55+i*12,E.top-20],m.ink);

 function texturedFace(pos,size,draw,live=false){
  const tex=texture(1400,Math.round(1400*size[1]/size[0]),()=>{});
  if(!tex)return;
  const face=panel(root,size,pos,tex);face.castShadow=false;
  // Printed/LCD face is a decal on its real backing, not a competing metal
  // surface. Offset depth prevents far-view z-fighting at sub-mm separation.
  face.material.polygonOffset=true;face.material.polygonOffsetFactor=-1;face.material.polygonOffsetUnits=-2;
  const entry={tex,draw,last:null};
  if(live)displays.push(entry);else{draw(tex.canvas.getContext('2d'),read());tex.texture.needsUpdate=true;}
 }
 const S=L.screen.center,SS=L.screen.size;
 box(root,[SS[0]+10,SS[1]+10,5],[S[0],S[1],S[2]+2.5],m.black);
 box(root,[SS[0]+3,SS[1]+3,1],[S[0],S[1],S[2]+5.2],m.metal);
 const signed=v=>(v<0?'−':'+')+Math.abs(v).toFixed(3);
 texturedFace([S[0],S[1],S[2]+5.85],SS,(c,d)=>{
  const w=c.canvas.width,v=c.canvas.height,ink=integrated?'#daf3dd':'#163d37';
  c.fillStyle=integrated?'#152f38':'#d3e6c8';c.fillRect(0,0,w,v);
  c.textBaseline='middle';c.textAlign='left';c.fillStyle=ink;
  const put=(s,x,y,size,mono=false)=>{c.font=`${mono?'600 ':''}${v*size}px ${mono?'monospace':'sans-serif'}`;c.fillText(s,w*x,v*y);};
  if(d.hardening){
   put('Pt100 / 4W',.035,.06,.041);
   put(`${d.capturedChannel}  ${d.rawR.toFixed(3)} ohm`,.035,.18,.10,true);
   put(`SELECT ${d.channel}    HELD ${d.capturedChannel}`,.035,.275,.042,true);
   c.strokeStyle=ink;c.beginPath();c.moveTo(w*.03,v*.33);c.lineTo(w*.97,v*.33);c.stroke();
   put('TEC U / I',.035,.39,.04);put('HEATER U / I',.535,.39,.04);
   put(`${d.rawTecV.toFixed(2)} V`,.035,.50,.09,true);
   put(`${d.rawHeaterV.toFixed(2)} V`,.535,.50,.09,true);
   put(`${d.rawTecA.toFixed(3)} A`,.035,.62,.09,true);
   put(`${d.rawHeaterA.toFixed(3)} A`,.535,.62,.09,true);
   put(`SELECT ${d.mode} / HELD ${d.capturedMode}`,.035,.735,.038,true);
   put(`SET ${d.driveSetA.toFixed(2)} A ${d.coolerOn?'ON':'OFF'}`,.035,.825,.039);
   put(`SET ${d.heaterSetV.toFixed(2)} V ${d.heaterOn?'ON':'OFF'}`,.535,.825,.039);
   put(`HELD t=${d.capturedS.toFixed(1)} s`,.035,.94,.039,true);
   put(`CLOCK ${d.elapsedS.toFixed(1)} s`,.535,.94,.037,true);
   return;
  }
  put('TEC CALORIMETER',.03,.055,.042);
  ['COLD Tc / C','HOT Th / C','AMBIENT Ta / C'].forEach((s,i)=>put(s,.035+i*.33,.146,.037));
  [d.coldC,d.hotC,d.ambientC].forEach((n,i)=>put(n.toFixed(2),.035+i*.33,.248,.115,true));
  c.strokeStyle=integrated?'#50777b':'#78977c';c.lineWidth=2;
  c.beginPath();c.moveTo(w*.025,v*.326);c.lineTo(w*.975,v*.326);c.stroke();
  put('RESERVOIR THERMOMETRY',.035,.373,.038,true);
  put('TEC PORT',.035,.474,.040);put('HEATER PORT',.535,.474,.040);
  put(`${d.coolerV.toFixed(2)} V`,.035,.584,.105,true);
  put(`${d.heaterV.toFixed(2)} V`,.535,.584,.105,true);
  put(`${d.coolerA.toFixed(3)} A`,.035,.714,.105,true);
  put(`${d.heaterA.toFixed(3)} A`,.535,.714,.105,true);
  put(`SET ${d.driveSetA.toFixed(2)} A · ${d.coolerOn?'ON':'OFF'}`,.035,.815,.042);
  put(`SET ${d.heaterSetV.toFixed(2)} V · ${d.heaterOn?'ON':'OFF'}`,.535,.815,.042);
  c.fillStyle=integrated?'#284a50':'#b1cbb0';c.fillRect(0,v*.886,w,v*.114);c.fillStyle=ink;
  put('LIVE',.035,.946,.04);
  put(`t = ${d.elapsedS} s`,.73,.946,.036,true);
 },true);

 if(read().hardening){
  const Q=G.scanner;
  h.housing(root,Q.size,Q.center,navy,6);
  const surface=box(root,[100,286,1.6],[110,25,Q.top+.8],cream);
  for(const [id,names] of [['selector',CHANNELS],['meterMode',MODES]]){
   const p=Q.controls[id],k=h.dialKnob(root,p,14);
   stage.register(id,k,['turn']);knobs[id]=k;
   const mount=cylinder(root,14,3,[p[0],p[1],Q.top+3.1],m.metal);
   text(id==='selector'?'RTD':'INPUT',[89,9],[110,p[1]+35,Q.top+2]);
   const tex=texture(700,220,c=>{
    c.fillStyle='#e5e3d7';c.fillRect(0,0,700,220);c.fillStyle='#263b3e';
    c.textAlign='center';c.font='23px monospace';
    names.forEach((name,i)=>c.fillText(`${i}:${name}`,70+(i%3)*240,24+Math.floor(i/3)*43));
   });
   panel(root,[95,30],[110,p[1]-35,Q.top+2.1],tex);
   scannerParts.push({id,rotor:k,floors:{faceplate:surface,mount}});
   scannerParts.push({id:id+'Mount',rotor:mount,floors:{faceplate:surface}});
  }
  const sample=new THREE.Group();sample.position.set(...Q.controls.sample);root.add(sample);
  cylinder(sample,9,4.8,[0,0,0],m.metal);cylinder(sample,7,3,[0,0,2.6],red);
  stage.register('sample',sample,['press']);
  scannerParts.push({id:'sample',rotor:sample,floors:{faceplate:surface}});
  text('READ',[44,10],[110,-105,Q.top+2]);
  h.cable(root,[[159,130,62],[164,162,56],[175,155,98],[193,123,E.top+2]],m.rubber,2);
  for(const [i,resistance] of [100,115].entries()){
   const x=195+i*45,y=222;
   cylinder(root,18,22,[x,y,11],m.metal);
   for(const dy of [-11,11])for(const dx of [-8,8]){
    cylinder(root,3.2,2,[x+dx,y+dy,23],m.black);
    cylinder(root,1,3,[x+dx,y+dy,25.5],m.steel);
   }
   text(`R${resistance}`,[34,7],[x,y+4,22.2]);
   text(`${resistance.toFixed(3)} ohm`,[35,6],[x,y-4,22.2]);
   h.cable(root,[[x-6,y-11,24],[x-12,y-24,25],[160,181,38],[153,149,64]],m.rubber,.6);
  }
  for(const [i,name,u,a] of [[0,'ZERO',0,0],[1,'REF1',2.5,.5],[2,'REF2',10,2],
   [3,'UREF',10,0],[4,'IREF',0,2]]){
   const x=286+i*68,y=222;
   h.housing(root,[58,66,18],[x,y,15],navy,3);
   for(const dx of [-20,20])h.terminal(root,[x+dx,y-24,25],dx<0?red:m.black);
   text(name,[46,8],[x,y+20,24.2],'#f2f6e8');
   text(`${u.toFixed(3)} V`,[46,8],[x,y+6,24.2],'#f2f6e8');
   text(`${a.toFixed(4)} A`,[46,8],[x,y-7,24.2],'#f2f6e8');
   h.cable(root,[[x-20,y-24,27],[x-22,181,30],[174,183+i*2,35],[153,145-i*3,64]],m.rubber,.7);
  }
 }

 function dial(id,spec,title){
  const p=L.controls[id],z=E.top+1.9;
  const tex=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#49564f';c.lineWidth=2.2;
   for(let i=0;i<50;i++){
    const a=2*Math.PI*i/50,ro=249,ri=i%5===0?216:232;
    c.beginPath();c.moveTo(256+ri*Math.sin(a),256+ri*Math.cos(a));c.lineTo(256+ro*Math.sin(a),256+ro*Math.cos(a));c.stroke();
   }
  });
  if(tex){const q=panel(root,[G.dialRadius*2,G.dialRadius*2],[p[0],p[1],z],tex);q.material.transparent=true;q.castShadow=false;}
  mounts[id]=cylinder(root,G.knobMount.radius,G.knobMount.length,
   [p[0],p[1],E.top+G.knobMount.centerAbovePanel],m.metal);
  const k=h.dialKnob(root,p,G.knobRadius);stage.register(id,k,['turn']);knobs[id]=k;
  text(title,[84,10],[p[0],p[1]+46,E.top+2.05]);
  text(`0–${spec.max} ${spec.unit}  ·  ${spec.pitch} ${spec.unit}/rev`,[111,7.5],[p[0],p[1]-45,E.top+2.05]);
 }
 dial('drive',G.drive,'CURRENT / ITEC');dial('heater',G.heater,'HEATER / Uh');
 for(const [id,label] of [['coolerPower','TEC'],['heaterPower','HEAT']]){
  const p=L.controls[id],g=new THREE.Group();g.position.set(...p);root.add(g);
  cylinder(g,G.buttonRadius,4.8,[0,0,0],m.metal);
  cylinder(g,7.1,3,[0,0,2.6],id==='coolerPower'?coldBlue:orange);
  stage.register(id,g,['press']);buttons[id]=g;
  const lampMaterial=stage.mat('#294437',0,.5);
  lamps[id]=cylinder(root,2.8,1.1,[p[0],p[1]+17,E.top+2.2],lampMaterial);
  text(label,[37,8],[p[0],p[1]-22,E.top+2.05]);
 }

 // Dry calorimeter: the blue shell/foam is not part of the lumped cold mass.
 // A small metal core, cartridge heater and Pt100 sit under a clear cover.
 const C=L.cold,H=L.hot,B=L.bridge,T=G.thermal;
 const coldStart=root.children.length,flexible=[];
 function flexibleCable(points,color,r,weights){
  const mesh=h.cable(root,points,color,r);
  mesh.userData.route={points:points.map(p=>[...p]),weights,r};flexible.push(mesh);
  return mesh;
 }
 const glass=stage.mat('#b9dce1',0,.12);glass.transparent=true;glass.opacity=.20;glass.depthWrite=false;
 const lidZ=C[2]+(integrated?88:129),coreZ=C[2]+(integrated?50.5:97);
 if(integrated){
  box(root,[132,136,6],[C[0],C[1],C[2]+3],foam);
  for(const dy of [-59,59])box(root,[132,18,79],[C[0],C[1]+dy,C[2]+45.5],foam);
  for(const dx of [-57,57])box(root,[18,100,79],[C[0]+dx,C[1],C[2]+45.5],foam);
  box(root,T.coldModuleCore,[C[0],C[1],coreZ],m.metal);
  for(const dx of [-22,22])for(const dy of [-22,22])cylinder(root,3,40,[C[0]+dx,C[1]+dy,C[2]+26],m.white);
  const contactTop=coreZ+T.coldModuleCore[2]/2,padHeight=B[2]-T.linkThickness/2-contactTop;
  box(root,[30,T.linkWidth,padHeight],[C[0]+15,C[1],contactTop+padHeight/2],m.white);
  for(const dy of [-63,63])box(root,[136,12,5],[C[0],C[1]+dy,lidZ],coldBlue);
  for(const dx of [-62,62])box(root,[12,114,5],[C[0]+dx,C[1],lidZ],coldBlue);
  const cover=box(root,[111,113,2],[C[0],C[1],lidZ],glass);cover.castShadow=false;
 }else{
  cylinder(root,L.coldRadius,4,[C[0],C[1],C[2]+2],m.metal);
  stage.ring(root,62,66,126,[C[0],C[1],C[2]+63],coldBlue,'z');
  stage.ring(root,38,62,118,[C[0],C[1],C[2]+63],foam,'z');
  cylinder(root,T.coldBenchCore[0],T.coldBenchCore[1],[C[0],C[1],coreZ],m.metal);
  cylinder(root,10,16,[C[0],C[1],C[2]+80],copper);
  stage.ring(root,47,T.coldOuterHalfWidth,5,[C[0],C[1],lidZ],m.metal,'z');
  const cover=cylinder(root,47,2,[C[0],C[1],lidZ],glass);cover.castShadow=false;
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3;stage.bolt(root,[C[0]+58*Math.cos(a),C[1]+58*Math.sin(a),lidZ+3],2);
  }
 }
 const coldFront=C[1]-(integrated?69:66.3);
 box(root,[88,1.4,28],[C[0],coldFront,C[2]+52],coldBlue);
 h.print(root,'COLD',[80,13],[C[0],coldFront-.8,C[2]+54],'#f2f6e8','y');
 // Cartridge and temperature probe are bonded into the metal core, not the air.
 const heaterTip=[C[0]-17,C[1]-9,lidZ+15],probeTip=[C[0]+20,C[1]+8,lidZ+18];
 cylinder(root,5,lidZ-coreZ+16,[heaterTip[0],heaterTip[1],(coreZ+lidZ+16)/2],copper);
 cylinder(root,2.4,lidZ-coreZ+20,[probeTip[0],probeTip[1],(coreZ+lidZ+20)/2],m.steel);
 cylinder(root,8,6,[heaterTip[0],heaterTip[1],lidZ+4],m.rubber);
 cylinder(root,6,5,[probeTip[0],probeTip[1],lidZ+4],m.rubber);
 text('C / Pt100',[42,7],[C[0]+27,C[1]+40,lidZ+3.1]);
 if(read().hardening){
  const jacketTip=[C[0]+49,C[1]+24,lidZ+7],cartridgeTip=[heaterTip[0]-9,heaterTip[1],lidZ+13];
  cylinder(root,2.4,18,jacketTip,m.steel);
  cylinder(root,1.5,16,cartridgeTip,m.steel);
  for(const [name,tip] of [['J',jacketTip],['F',cartridgeTip]]){
   text(name,[12,7],[tip[0],tip[1]+12,lidZ+3]);
   flexibleCable([tip,[C[0]-65,C[1]+79,lidZ+20],[C[0]-95,C[1]+90,C[2]+20],
    [integrated?590:510,160,E.top-25]],m.rubber,1,[1,1,.7,0]);
  }
 }

 // Copper links contact the two ceramic faces. Clamp studs are mechanically
 // separate from the electrical terminals; the white 6 mm sandwich is visible.
 const armLength=B[0]-C[0]-(state.hardening?8.5:3);
 if(state.hardening){
  const referenceLength=24,upstream=armLength-referenceLength;
  box(root,[upstream,T.linkWidth,T.linkThickness],[C[0]+upstream/2,C[1],B[2]],copper);
  box(root,[referenceLength,T.linkWidth,T.linkThickness],[C[0]+upstream+referenceLength/2,C[1],B[2]],m.metal);
  box(root,[3,44,66],[B[0]-7,C[1],B[2]],copper);
  text(`${THERMAL_REFERENCE.conductance.toFixed(3)}`,[22,6],
   [C[0]+upstream+referenceLength/2,C[1]+9,B[2]+2.2]);
  text('W/K',[18,5],[C[0]+upstream+referenceLength/2,C[1]-3,B[2]+2.2]);
  const tip=[B[0]-7,C[1]+13,B[2]+35];
  cylinder(root,1,13,tip,m.steel);
  text('L / Pt100',[37,6],[B[0]-24,C[1]+29,B[2]+2.3]);
  flexibleCable([tip,[B[0]-25,C[1]+65,B[2]+42],
   [C[0]-90,C[1]+86,C[2]+25],[integrated?590:510,169,E.top-25]],m.rubber,.65,[1,1,.7,0]);
 }else box(root,[armLength,T.linkWidth,T.linkThickness],[C[0]+armLength/2,C[1],B[2]],copper);
 const coldParts=root.children.slice(coldStart).filter(o=>!flexible.includes(o));
 const carriage=new THREE.Group();root.add(carriage);
 for(const part of coldParts)carriage.add(part);
 const contactRotor=state.hardening?h.dialKnob(root,[C[0],-73,C[2]+30],18):null;
 let contactMount,contactBase;
 if(contactRotor){
  stage.register('contact',contactRotor,['turn']);knobs.contact=contactRotor;
  contactBase=box(root,[134,86,18],[C[0],-73,C[2]+9],navy);
  contactMount=cylinder(root,14,3,[C[0],-73,C[2]+19.5],m.metal);
  box(root,[130,2,10],[C[0],-28,C[2]+21],m.steel);
  for(const dx of [-48,48])cylinder(root,3,17,[C[0]+dx,-12,C[2]+8.5],m.steel);
  text('CONTACT / 1 mm/rev',[115,8],[C[0],-104,C[2]+19]);
  text('0.00* mm',[57,7],[C[0]+35,-79,C[2]+19]);
  texturedFace([C[0],-43,C[2]+18.1],[116,14],(c,d)=>{
   c.fillStyle='#eef0e9';c.fillRect(0,0,c.canvas.width,c.canvas.height);
   c.fillStyle='#223a40';c.textAlign='center';c.textBaseline='middle';c.font='80px monospace';
   c.fillText(`SCREW ${d.contactSetMm.toFixed(2)} mm`,700,c.canvas.height/2);
  },true);
  const scale=texture(800,480,c=>{
   c.fillStyle='#dfe4e0';c.fillRect(0,0,800,480);c.strokeStyle='#24373a';c.fillStyle='#24373a';
   c.font='34px monospace';c.textAlign='center';c.lineWidth=2;
   for(let i=0;i<=12;i++){const x=(22-i)/30*800;c.beginPath();c.moveTo(x,0);c.lineTo(x,i%2?65:110);c.stroke();if(!(i%2))c.fillText(String(i),x,175);}
   c.font='42px monospace';c.fillText('GAP / mm',400,340);
  });
  panel(root,[30,18],[C[0],C[1]-81,C[2]+28],scale);
  const pointer=box(carriage,[.35,4,1],[C[0]+7,C[1]-73,C[2]+29.5],red);
  pointer.userData.ruler=true;
 }
 box(root,[H[0]-B[0]-3,T.linkWidth,T.linkThickness],[(H[0]+B[0]+3)/2,H[1],B[2]],copper);
 if(state.hardening){
  for(const side of [-1,1])box(root,[2.4,64,62],[B[0]+side*1.8,B[1],B[2]],m.white);
  box(root,[1.2,58,58],B,foam);
 }else box(root,[6,64,62],B,m.white);
 const facePlates=[];
 for(const side of [-1,1])facePlates.push(box(root,[T.clampThickness,68,66],
  [B[0]+side*(3+T.clampThickness/2),B[1],B[2]],copper));
 if(state.hardening)for(const [i,name] of ['X','M','Y'].entries()){
  const p=[B[0]-2.5+i*2.5,B[1]+36,B[2]+13];
  cylinder(root,.7,10,p,m.steel,'y');text(name,[5,5],[p[0],B[1]+39,B[2]+34]);
  h.cable(root,[p,[B[0]+12-i*8,B[1]+53,B[2]+26],[B[0]-30,B[1]+80,B[2]-25],
   [integrated?590:510,166+i*3,E.top-25]],m.rubber,.55);
 }
 for(const dy of [-27,27])for(const dz of [-24,24]){
  cylinder(root,1.8,18,[B[0],B[1]+dy,B[2]+dz],m.steel,'x');
  for(const side of [-1,1]){
   const bolt=stage.bolt(root,[B[0]+side*6.1,B[1]+dy,B[2]+dz],3,'x');
   bolt.rotation.y=side*Math.PI/2;
  }
 }

 // Hot reservoir: massive fin base, vertical fins and an externally supplied
 // guarded fan. Four standoffs carry it above the common mounting deck.
 const baseThickness=T.baseThickness[state.variant];
 for(const dx of [-62,62])for(const dy of [-62,62]){
  const length=B[2]-baseThickness/2-H[2];
  cylinder(root,5,length,[H[0]+dx,H[1]+dy,H[2]+length/2],m.steel);
  cylinder(root,8,3,[H[0]+dx,H[1]+dy,H[2]+1.5],m.black);
 }
 box(root,[L.hotSize[0],L.hotSize[1],baseThickness],[H[0],H[1],B[2]],m.metal);
 const finHeight=L.hotSize[2]-baseThickness,fanFins=[];
 for(let i=0;i<13;i++)fanFins.push(box(root,[T.finThickness[state.variant],L.hotSize[1]-8,finHeight],
  [H[0]-66+i*11,H[1],B[2]+baseThickness/2+finHeight/2],m.metal));
 const fanZ=B[2]+L.hotSize[2]+9;
 const mountingLength=fanZ-4-(B[2]+baseThickness/2);
 for(const dx of [-56,56])for(const dy of [-56,56])cylinder(root,2.4,mountingLength,
  [H[0]+dx,H[1]+dy,B[2]+baseThickness/2+mountingLength/2],m.steel);
 for(const dx of [-57,57])box(root,[10,124,8],[H[0]+dx,H[1],fanZ],m.black);
 for(const dy of [-57,57])box(root,[104,10,8],[H[0],H[1]+dy,fanZ],m.black);
 const fanShroud=stage.ring(root,49,56,8,[H[0],H[1],fanZ],m.black,'z');
 const fan=new THREE.Group();fan.position.set(H[0],H[1],fanZ);root.add(fan);
 cylinder(fan,14,9,[0,0,0],m.black);
 for(let i=0;i<7;i++){
  const arm=new THREE.Group();fan.add(arm);arm.rotation.z=i*2*Math.PI/7;
  const blade=box(arm,[17,34,2],[0,29,0],m.black);blade.rotation.y=.3;
 }
 const fanGuards=[];
 for(const r of [20,34,49])fanGuards.push(stage.ring(root,r-.7,r+.7,1.4,[H[0],H[1],fanZ+7],m.steel,'z'));
 for(let i=0;i<3;i++){
  const guard=box(root,[106,1.5,1.5],[H[0],H[1],fanZ+7.7],m.steel);guard.rotation.z=i*Math.PI/3;
  fanGuards.push(guard);
 }
 for(const dx of [-56,56])for(const dy of [-56,56])stage.bolt(root,[H[0]+dx,H[1]+dy,fanZ+5],2.7);
 box(root,[127,2,18],[H[0],H[1]-L.hotSize[1]/2-1,B[2]],navy);
 h.print(root,'HOT',[114,11],[H[0],H[1]-L.hotSize[1]/2-2.1,B[2]],'#f0ecda','y');
 cylinder(root,2.4,23,[H[0]+65,H[1]-50,B[2]+14],m.steel);
 h.cable(root,[[H[0]+56,H[1]+57,fanZ],[H[0]+82,H[1]+73,fanZ-25],
  [H[0]+82,H[1]+88,H[2]+8],[H[0]+56,H[1]+82,H[2]+4]],m.rubber,1.6);
 text('FAN',[40,8],[H[0],H[1]+87,H[2]+3]);

 // Banana jacks and flexible leads use the shared hardware, not diagram lines.
 function sourceJack(y,color){
  if(integrated)return h.terminal(root,[609,y,E.top+2],color);
  const g=new THREE.Group();g.position.set(E.center[0]+E.size[0]/2+.5,y,E.top-27);g.rotation.y=Math.PI/2;root.add(g);
  h.terminal(g,[0,0,0],color);return [g.position.x+12,y,g.position.z];
 }
 const tcPlus=sourceJack(32,red),tcMinus=sourceJack(54,m.black);
 const hPlus=sourceJack(107,orange),hMinus=sourceJack(131,m.black);
 for(const [i,start,color] of [[0,tcPlus,red],[1,tcMinus,m.black]]){
  const end=[B[0]+(i?2:-2),B[1]-35,B[2]-17+i*6];
  cylinder(root,2.8,6,end,color,'y');
  h.cable(root,[start,[integrated?623:575,11+i*10,integrated?104:66],
   [C[0]+22,-22+i*9,C[2]+18],end],color,1.7);
 }
 for(const [i,start,color] of [[0,hPlus,orange],[1,hMinus,m.black]])
  flexibleCable([start,[C[0]-89,C[1]+28+i*10,lidZ+7],
   [C[0]-42,C[1]+8+i*8,lidZ+33],[heaterTip[0]+i*7,heaterTip[1],heaterTip[2]]],color,1.6,[0,.7,1,1]);
 flexibleCable([probeTip,[C[0]-2,C[1]+54,lidZ+34],[C[0]-90,C[1]+83,C[2]+30],
  integrated?[587,149,E.top+2]:[E.center[0]+E.size[0]/2+1,153,E.top-27]],m.rubber,1.25,[1,1,.7,0]);
 const ambient=[integrated?592:626,181,integrated?84:24];
 cylinder(root,9,5,[ambient[0],ambient[1],ambient[2]+2.5],m.black);
 cylinder(root,2,52,[ambient[0],ambient[1],ambient[2]+30],m.steel);
 cylinder(root,5,18,[ambient[0],ambient[1],ambient[2]+62],m.metal);
 for(let i=0;i<5;i++)stage.ring(root,5,5.5,.8,[ambient[0],ambient[1],ambient[2]+55+i*3],m.black,'z');
 text('Ta',[22,8],[ambient[0],ambient[1]-16,ambient[2]+3]);

 const motion=createRotationMonitor([
  {id:'drive',rotor:knobs.drive,floors:{faceplate,mount:mounts.drive}},
  {id:'heater',rotor:knobs.heater,floors:{faceplate,mount:mounts.heater}},
  {id:'driveMount',rotor:mounts.drive,floors:{faceplate}},
  {id:'heaterMount',rotor:mounts.heater,floors:{faceplate}},
  {id:'coolerPower',rotor:buttons.coolerPower,floors:{faceplate}},
  {id:'heaterPower',rotor:buttons.heaterPower,floors:{faceplate}},
  {id:'fan',rotor:fan,floors:{fins:fanFins},ceilings:{guard:fanGuards},bores:{shroud:fanShroud}},
  ...scannerParts,
  ...(contactRotor?[{id:'contact',rotor:contactRotor,floors:{mount:contactMount,base:contactBase}}]:[])
 ]);
 const contactMotion=state.hardening?createContactMonitor(carriage,facePlates[0],thermalDeck):null;
 const refreshShadows=createShadowRefresh(stage.scene,[fan,carriage,...Object.values(knobs)]);
 let lastGap=0;
 function sync(){
  const d=read(),stamp=JSON.stringify(d);
  fan.rotation.z=(state.t*2*Math.PI*31.73)%(2*Math.PI); // auxiliary fan, ~1904 rpm
  for(const item of displays)if(item.last!==stamp){item.draw(item.tex.canvas.getContext('2d'),d);item.tex.texture.needsUpdate=true;item.last=stamp;}
  h.spin(knobs.drive,-2*Math.PI*d.driveSetA/G.drive.pitch);
  h.spin(knobs.heater,-2*Math.PI*d.heaterSetV/G.heater.pitch);
  if(d.hardening){
   h.spin(knobs.selector,-2*Math.PI*d.sensorChannel/10);
   h.spin(knobs.meterMode,-2*Math.PI*d.meterMode/10);
   h.spin(knobs.contact,-2*Math.PI*d.contactSetMm/G.contact.pitch);
   const gap=contactGeometry(d.contactSetMm).gapMm;
   carriage.position.x=-gap;
   if(gap!==lastGap){
    for(const mesh of flexible){
     const {points,weights,r}=mesh.userData.route;
     const path=new THREE.CatmullRomCurve3(points.map((p,i)=>new THREE.Vector3(p[0]-gap*weights[i],p[1],p[2])));
     mesh.geometry.dispose();mesh.geometry=new THREE.TubeGeometry(path,64,r,12,false);
    }
    lastGap=gap;
   }
  }
  for(const [id,on] of [['coolerPower',d.coolerOn],['heaterPower',d.heaterOn]]){
   lamps[id].material.color.set(on?'#42c48b':'#294437');
   lamps[id].material.emissive.set(on?'#145d39':'#000000');
  }
  refreshShadows();
  motion.sample();contactMotion?.sample();
 }
 return {render(view){sync();stage.render(view);},hit:stage.hit,focus:stage.focus,
  controlPoint:stage.controlPoint,destroy:stage.destroy,
  audit(){const rotary=motion.sample(),contact=contactMotion?.sample();
   return {...rotary,...(contact?{contact_clearance_mm:contact.contact_clearance_mm,
    max_recorded_penetration:Math.max(rotary.max_recorded_penetration,contact.max_recorded_penetration),
    current_penetration:Math.max(rotary.current_penetration,contact.current_penetration)}:{}),
   render_size:[...renderSize],units:'mm',variant:state.variant,
   scope:'mm; full Z-axis rotary envelopes of both knobs against collars/faceplate, fan against fins/shroud/guard, and mutual control envelopes. Both stationary collar and power-button seats are also checked against the faceplate. Only internal rigid-assembly joints and fixed wire terminations are excluded.',
   clearance:mechanicalClearance(state.variant),
   flexible_endpoints_mm:flexible.map(mesh=>{
    const points=mesh.geometry.parameters.path.points;
    return [points[0].toArray(),points.at(-1).toArray()];
   }),
   controls:Object.fromEntries([...stage.targets].map(([id,{object}])=>{
    const b=new THREE.Box3().setFromObject(object);return [id,{min:b.min.toArray(),max:b.max.toArray()}];
   })),display:read()};}};
}
