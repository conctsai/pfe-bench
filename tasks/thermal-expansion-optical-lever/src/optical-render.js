import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {OPT, opticalLayout} from './optical-geometry.js';
import {makeArrayHardware} from './optical-array-render.js';
import {arrayLayout} from './optical-array-geometry.js';
import {dynamicPlaten,renderedPlateHeight} from './support-render.js';
import {makeFootRules,makePitchMount} from './optical-metrology-render.js';
import {METROLOGY} from './optical-metrology.js';
import {opticalNativeFields} from './optical-native-fields.js';

export function makeOpticalRenderer(canvas, state, renderSize, nativeValues) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m, box, cylinder, mesh, panel, texture} = stage;
 const hw = hardware(stage);
 const L = state.sample.referenceLengthMm, b = state.calibration.baselineMm;
 const p = opticalLayout(L, b, state.controls.distanceMm);
 const isArray=state.instrument.thermalMode==='end-sink-array';
 const copper = stage.mat('#b57d49', .73, .29), navy = stage.mat('#365666', .45, .4);
 const red = stage.mat('#b73725', .15, .4), ceramic = stage.mat('#e4deca', .1, .7);
 box(root, [1600,520,24], [110,40,-12], m.bench);
 let platen=null;const platenBolts=[];
 if(isArray) {
  const left=arrayLayout(L,b,state.controls.distanceMm).datumLeftX;
  platen=dynamicPlaten(stage,root,state.geometry.platen,stage.mat('#41484c',.02,.8));
  for(const x of [left+10,735])for(const y of [-105,185])platenBolts.push(stage.bolt(root,[x,y,29],4));
 } else {
  box(root, [1420,400,28], [110,40,14], m.black);
  for (const x of [-535,735]) for (const y of [-105,185]) stage.bolt(root, [x,y,29], 4);
 }
 // Two rails and a rack constrain the optical station to translation in X.
 for (const y of [45,155]) cylinder(root, 4, 1280, [OPT.mirrorX+600,y,34], m.steel, 'x');
 for (let d=0; d<=1220; d+=10) box(root,[2,6,3],[OPT.mirrorX+d,12,30],m.metal);

 // Vertical copper specimen; its lower end is the fixed length datum.
 if(!isArray)box(root,[36,42,22],[p.rodX,OPT.mirrorY,39],ceramic);
 const rod = cylinder(root,OPT.rodRadiusMm,state.geometry.rod.length,state.geometry.rod.centre,copper);
 const initialLength = state.geometry.rod.length;
 // The annular cap and copper end form one coplanar contact surface.
 const cap = stage.ring(root,OPT.rodRadiusMm,OPT.capRadiusMm,2,state.geometry.cap.centre,m.steel,'z');
 const furnaceLength = L-80, furnaceZ = OPT.anchorZ+L/2;
 if(!isArray) {
  stage.ring(root,10,30,furnaceLength,[p.rodX,OPT.mirrorY,furnaceZ],navy,'z');
  for (const sign of [-1,1]) {
   const z = furnaceZ+sign*(furnaceLength/2-7);
   stage.ring(root,9,32,12,[p.rodX,OPT.mirrorY,z],ceramic,'z');
   box(root,[46,18,9],[p.rodX,OPT.mirrorY+30,z],m.black);
  }
  cylinder(root,5,furnaceLength,[p.rodX,OPT.mirrorY+38,furnaceZ],m.black);
  hw.print(root,'180 W',[31,10],[p.rodX,OPT.mirrorY-30.05,furnaceZ],'#edf0dc','y');
  hw.cable(root,[[p.rodX-5,OPT.mirrorY-5,p.pivotZ-22],
   [p.rodX-38,135,p.pivotZ-30],[p.rodX-42,180,85],[-275,185,40],
   [-245,-25,58],[-245,-34,70]],m.rubber,1.1);
  hw.cable(root,[[p.rodX+24,100,110],[p.rodX+50,65,85],[-200,-36,70]],m.rubber,2);
 }
 const arrayHardware=isArray?makeArrayHardware(stage,state):null;

 // Original steel posts are unchanged. The array uses low-CTE glass-ceramic
 // posts and platen; the bound treats each slender post as a separate fin.
 const postMaterial=isArray?stage.mat('#d4d1c5',.02,.76):m.steel;
 const supportMeshes=[];
 for (const point of state.geometry.rearFeet) {
  const post=cylinder(root,4.5,p.pivotZ-43,[point[0],point[1],(p.pivotZ+37)/2],postMaterial);
  const mount=box(root,[20,isArray?10:18,12],[point[0],point[1],34],isArray?postMaterial:m.metal);
  const bearing=cylinder(root,6,3,[point[0],point[1],p.pivotZ-1.5],isArray?postMaterial:m.black);
  supportMeshes.push({post,mount,bearing});
 }
 const lever = new THREE.Group(); lever.position.set(...p.pivot); root.add(lever);
 function strut(parent,a,c,r=1.4,material=isArray?postMaterial:m.metal) {
  const va=new THREE.Vector3(...a), vc=new THREE.Vector3(...c), delta=vc.clone().sub(va);
  const o=cylinder(parent,r,delta.length(),va.clone().add(vc).multiplyScalar(.5).toArray(),material);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());
  return o;
 }
 const halfSpan=state.calibration.footSeparationMm/2;
 const localFeet=[[0,-halfSpan,0],[0,halfSpan,0],[-b,0,0]];
 for (const [x,y] of localFeet) {
  if(isArray && x===-b) {
   // A glass-ceramic thermal break at the original gravity-loaded third foot;
   // not a new clamp. Same contact datum, rigid baseline and lever motion.
   cylinder(lever,.1,4,[x,y,2],ceramic);
   const cone=new THREE.ConeGeometry(1.7,2,24);cone.rotateX(-Math.PI/2);
   mesh(lever,cone,postMaterial,[x,y,5]);
  } else {
   const cone=new THREE.ConeGeometry(1.7,6,24); cone.rotateX(-Math.PI/2);
   mesh(lever,cone,isArray?postMaterial:m.steel,[x,y,3]);
  }
 }
 for (const y of [-halfSpan,halfSpan]) {
  strut(lever,[-b,0,6],[0,y,6]);
  strut(lever,[0,y,6],[0,y,18]);
 }
 strut(lever,[0,-halfSpan,18],[0,halfSpan,18]);
 const footRules=isArray?makeFootRules(stage,lever,state):null;
 // Glass-ceramic hanger and mirror substrate in the array; reflective coating
 // and the non-datum spherical stop head are not structural thermal columns.
 box(lever,[1.3,36,32],[-1.05,0,0],isArray?postMaterial:m.black);
 const mirror=box(lever,[.8,32,28],[-.4,0,0],stage.mat('#d9e9ef',.3,.18));
 if(isArray)mirror.userData.component='dynamic-mirror';
 mesh(lever,new THREE.SphereGeometry(2,24,16),m.steel,[-b,0,6]);
 const maxTheta=Math.asin(OPT.maxLiftMm/b);
 const stopZ=p.pivotZ+OPT.maxLiftMm+6*Math.cos(maxTheta)+2;
 box(root,[6,8,2],[p.rodX,OPT.mirrorY,stopZ+1],m.black);
 box(root,[3,36,2],[p.rodX,OPT.mirrorY+20,stopZ+1],m.black);
 const stopStemBottom=furnaceZ+furnaceLength/2-10;
 cylinder(root,1.8,stopZ-stopStemBottom,
  [p.rodX,OPT.mirrorY+38,(stopZ+stopStemBottom)/2],m.metal);

 // Calibration plates are ordinary on-instrument markings, never answers.
 box(root,[112,28,1],[p.lengthPlate[0],-16,28.55],m.white);
 hw.print(root,state.engraving.length,[102,10],[p.lengthPlate[0],-10,29.1]);
 hw.print(root,state.engraving.reference,[83,8],[p.lengthPlate[0],-22,29.1]);
 box(root,[90,17,1],[p.baselinePlate[0],22,28.55],m.white);
 hw.print(root,isArray?state.engraving.tripod:state.engraving.baseline,[79,10],[p.baselinePlate[0],22,29.1]);
 const railTexture=texture(4096,256,c=>{
  c.fillStyle='#eeeade'; c.fillRect(0,0,4096,256);
  c.fillStyle=c.strokeStyle='#17232b'; c.textAlign='center'; c.textBaseline='middle'; c.font='44px sans-serif';
  for(let d=0;d<=1200;d+=10) {
   const x=(d+15)/1230*4096, major=d%100===0;
   c.lineWidth=major?4:2; c.beginPath(); c.moveTo(x,8); c.lineTo(x,major?116:65); c.stroke();
   if(major)c.fillText(String(d),x,188);
  }
 });
 const railFace=panel(root,[1230,32],[OPT.mirrorX+600,-60,28.6],railTexture)
  ??mesh(root,new THREE.PlaneGeometry(1230,32),m.white,[OPT.mirrorX+600,-60,28.6]);
 if(railFace)railFace.castShadow=false;
 hw.print(root,'D / mm',[46,10],[OPT.mirrorX+620,-91,28.65],'#e4e9e8');

 hw.housing(root,[204,110,52],p.console,navy,6);
 const target=hw.dialKnob(root,p.targetPivot,14); stage.register('target',target,['turn']);
 const power=cylinder(root,8,8,p.powerPivot,red); stage.register('power',power,['press']);
 hw.print(root,'I / O',[23,8],[-306,-113,81.1],'#edf0dc');
 hw.print(root,'°C',[37,8],[-172,-113,81.1],'#edf0dc');
 for(const tick of state.engraving.targetTicks) {
  const a=2*Math.PI*OPT.targetTravelTurns*(tick.position01-.5);
  hw.print(root,String(tick.temperatureC),[9,6],[-172+23*Math.sin(a),-83+23*Math.cos(a),81.1],'#edf0dc');
 }
 const temperatureTexture=texture(768,352,()=>{});
 const temperaturePanel=panel(root,[60,28],p.temperatureFace,temperatureTexture)
  ??mesh(root,new THREE.PlaneGeometry(60,28),m.white,p.temperatureFace);
 if(temperaturePanel)temperaturePanel.castShadow=false;
 const lamp=cylinder(root,2.4,1,[-211,-108,81.6],red);
 lamp.material=red.clone(); lamp.material.emissive=new THREE.Color('#ec2c14');
 let lastTemperature;
 function updateTemperature() {
  const text=state.readout.thermometer.digitalText;
  const channel=state.readout.thermometer.channelText;
  const key=isArray?channel+'|'+text:text;
  if(!temperatureTexture || key===lastTemperature)return;
  lastTemperature=key;
  const c=temperatureTexture.canvas.getContext('2d');
  c.fillStyle='#263c37';c.fillRect(0,0,768,352);
  c.fillStyle='#c9ddbc';c.fillRect(14,14,740,324);
  c.fillStyle='#1c3128';c.textBaseline='middle';c.textAlign='left';
  c.font='44px sans-serif';c.fillText(isArray?'CH '+channel:'T',38,62);
  c.font='174px monospace';c.fillText(text,38,208);
  c.font='62px sans-serif';c.fillText('°C',650,218);
  temperatureTexture.texture.needsUpdate=true;
 }

 const carriage=new THREE.Group(); carriage.position.set(p.screenX,OPT.mirrorY,0); root.add(carriage);
 box(carriage,[70,204,12],[0,-8,40],navy);
 if(!isArray) {
  cylinder(carriage,4,p.pivotZ-52,[20,35,(p.pivotZ+40)/2],m.steel);
  box(carriage,[17,43,10],[11.5,18,p.pivotZ-62],m.black);
 }
 const distance=hw.dialKnob(carriage,[0,-58,53],14);stage.register('distance',distance,['turn']);
 hw.print(carriage,'D',[10,7],[0,-78,46.1],'#edf0dc');
 box(carriage,[1.2,61,1],[0,-112,30],red);
 const indexShape=new THREE.Shape();indexShape.moveTo(0,-144);indexShape.lineTo(-4,-134);indexShape.lineTo(4,-134);indexShape.closePath();
 mesh(carriage,new THREE.ShapeGeometry(indexShape),red,[0,0,30.1]);
 const screen=new THREE.Group(); screen.position.set(0,0,p.pivotZ);
 screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1),new THREE.Vector3(-1,0,0)));
 carriage.add(screen);
 const pitchMount=isArray?makePitchMount(stage,carriage,screen,p.pivotZ,state):null;
 function rulerShape(width,height) {
  const sh=new THREE.Shape(),lo=-45-height/2,hi=-45+height/2;
  sh.moveTo(-width/2,lo);sh.lineTo(width/2,lo);sh.lineTo(width/2,hi);sh.lineTo(-width/2,hi);sh.closePath();
  const aperture=new THREE.Path();aperture.absarc(0,0,METROLOGY.laserApertureMm,0,Math.PI*2,true);sh.holes.push(aperture);return sh;
 }
 if(isArray) {
  const backing=new THREE.ExtrudeGeometry(rulerShape(68,134),{depth:3,bevelEnabled:false,curveSegments:32});backing.translate(0,0,-3);
  const board=mesh(screen,backing,m.black);board.userData.component='receiver-board';
 } else box(screen,[68,134,3],[0,-45,-1.5],m.black);
 const rulerTexture=texture(1024,2080,c=>{
  const W=1024,H=2080,px=u=>(u+32)/64*W,py=s=>(s+20)/130*H;
  c.fillStyle='#f4efd9';c.fillRect(0,0,W,H);
  c.fillStyle=c.strokeStyle='#18262b';c.textAlign='center';c.textBaseline='middle';c.font='52px sans-serif';
  c.fillText('mm',px(17),py(-15));
  for(let s=OPT.scaleMinMm;s<=OPT.scaleMaxMm;s++) {
   const major=s%10===0;
   c.lineWidth=major?4:2;c.beginPath();c.moveTo(px(s===0?-9:-1),py(s));
   c.lineTo(px(major?12:s%5===0?9:5),py(s));c.stroke();
   if(major)c.fillText(String(s),px(23),py(s));
  }
 });
 let ruler;
 if(isArray) {
  const g=new THREE.ShapeGeometry(rulerShape(64,130),32),pos=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)+32)/64,(pos.getY(i)+110)/130);
  const material=rulerTexture?new THREE.MeshBasicMaterial({map:rulerTexture.texture,side:THREE.DoubleSide,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}):m.white;
  ruler=mesh(screen,g,material,[0,0,.005]);ruler.userData.component='receiver-face';
 } else ruler=panel(screen,[64,130],[0,-45,.005],rulerTexture);
 if(ruler)ruler.castShadow=false;
 cylinder(carriage,4,32,[isArray?METROLOGY.laserSetbackMm+16.05:18,0,p.pivotZ],m.black,'x');
 cylinder(carriage,.75,.05,[isArray?METROLOGY.laserSetbackMm+.025:-.03,0,p.pivotZ],m.ink,'x');
 const spotMaterial=new THREE.MeshBasicMaterial({color:'#ef2915'});
 const spot=mesh(screen,new THREE.CircleGeometry(.36,40),spotMaterial,[0,0,.05]);
 spot.castShadow=false;spot.userData.ignoreRay=true;
 const glowMaterial=new THREE.MeshBasicMaterial({color:'#ff5323',transparent:true,opacity:.22,depthWrite:false});
 const glow=mesh(screen,new THREE.CircleGeometry(.8,40),glowMaterial,[0,0,.04]);
 glow.castShadow=false;glow.userData.ignoreRay=true;
 const beamGeometry=new THREE.BufferGeometry();
 beamGeometry.setAttribute('position',new THREE.Float32BufferAttribute(new Array(12).fill(0),3));
 const beam=new THREE.LineSegments(beamGeometry,new THREE.LineBasicMaterial({color:'#e74724',transparent:true,opacity:.45}));
 beam.userData.ignoreRay=true;root.add(beam);
 const nativeReadback=isArray?opticalNativeFields({stage,rawRead:nativeValues,renderSize,p,lever,carriage,screen,
  rules:state.geometry.footRules}):null;

 function render(view) {
  arrayHardware?.update();
  if(platen) {
   platen.update(state.geometry.platen);
   for(const bolt of platenBolts)bolt.position.z=renderedPlateHeight(state.geometry.platen,bolt.position.x,bolt.position.y)+1;
   supportMeshes.forEach((objects,i)=>{
    const g=state.geometry.rearSupports[i];
    for(const key of ['post','mount','bearing']) {
     objects[key].position.set(...g[key].centre);
     objects[key].scale.z=g[key].length/(key==='post'?p.pivotZ-43:key==='mount'?12:3);
    }
   });
  }
  rod.position.set(...state.geometry.rod.centre);rod.scale.z=state.geometry.rod.length/initialLength;
  cap.position.set(...state.geometry.cap.centre);
  if(isArray) {
   rod.quaternion.fromArray(state.geometry.rod.quaternion);cap.quaternion.fromArray(state.geometry.cap.quaternion);
   lever.position.set(...state.geometry.mirror.centre);lever.quaternion.fromArray(state.geometry.mirror.quaternion);
  } else lever.rotation.y=state.geometry.mirror.angleRad;
  carriage.position.x=state.geometry.screen.centre[0];
  pitchMount?.update();
  hw.spin(target,Math.PI/2-state.controls.targetAngleRad);
  hw.spin(distance,-state.controls.distanceAngleRad);
  power.position.z=p.powerPivot[2]-(state.controls.power?2:0);
  lamp.material.emissiveIntensity=state.readout.heaterOn?1.4:.01;
  updateTemperature();
  const s=state.readout.scale.spotMm;
  spot.position.y=glow.position.y=-s;
  const M=state.geometry.mirror.centre, S=state.geometry.screen.centre;
  const a=beamGeometry.attributes.position;
  if(isArray) {
   const r=state.geometry.ray;spot.position.x=glow.position.x=-(r.spot[1]-S[1]);
   a.setXYZ(0,...r.source);a.setXYZ(1,...r.hit);a.setXYZ(2,...r.hit);a.setXYZ(3,...r.spot);
  } else {a.setXYZ(0,...S);a.setXYZ(1,...M);a.setXYZ(2,...M);a.setXYZ(3,S[0],S[1],S[2]-s);}
  a.needsUpdate=true;beamGeometry.computeBoundingSphere();
  stage.render(view);
  nativeReadback?.rendered(view);
 }
 function audit() {
  root.updateWorldMatrix(true,true);
  const foot=lever.localToWorld(new THREE.Vector3(-b,0,0));
  const face=mirror.localToWorld(new THREE.Vector3(.4,0,0));
  const spotWorld=spot.getWorldPosition(new THREE.Vector3());
  const renderedEnd=new THREE.Vector3(0,0,initialLength/2);rod.localToWorld(renderedEnd);
  const rodTop=isArray?renderedEnd.z:rod.position.z+initialLength*rod.scale.z/2;
  const contactPlaneGap=isArray?foot.clone().sub(renderedEnd).dot(new THREE.Vector3(...state.geometry.rod.axis)):foot.z-rodTop;
  const index=target.localToWorld(target.children.at(-1).position.clone());
  const dx=index.x-target.position.x, dy=index.y-target.position.y;
  const radius=Math.hypot(dx,dy);
  const arrayReport=arrayHardware?.audit();
  if(arrayReport)arrayReport.ductToLeverVerticalClearanceMm=new THREE.Box3().setFromObject(lever).min.z-arrayReport.maxDuctZMm;
  return {
   renderedTargetDirection:[dx/radius,dy/radius],
   max_recorded_penetration:Math.max(0,-contactPlaneGap),
   renderedRodEndMM:rodTop,thirdFootZMM:foot.z,contactGapMM:Math.max(0,contactPlaneGap),
   ...(isArray?{capContactPlaneGapMm:contactPlaneGap,
    renderedAnchorMM:rod.localToWorld(new THREE.Vector3(0,0,-initialLength/2)).toArray(),
    renderedRodAxis:new THREE.Vector3(0,0,1).applyQuaternion(rod.quaternion).toArray(),
    renderedMirrorNormal:new THREE.Vector3(1,0,0).applyQuaternion(lever.quaternion).toArray(),
    renderedRearFeet:localFeet.slice(0,2).map(v=>lever.localToWorld(new THREE.Vector3(...v)).toArray()),
    renderedSupportTops:supportMeshes.map(o=>o.bearing.position.z+1.5*o.bearing.scale.z),
    rayIntersectionMM:[...state.geometry.ray.hit],laserDatumMM:[...state.geometry.ray.source]}:{}),
   renderedBaselineMM:foot.distanceTo(isArray?new THREE.Vector3(...state.geometry.mirror.centre):new THREE.Vector3(...p.pivot)),
   renderedMirrorCentreMM:face.toArray(),
   renderedDistanceMM:carriage.position.x-face.x,
   renderedScaleMM:isArray?-screen.worldToLocal(spotWorld.clone()).y:p.pivotZ-spotWorld.z,
   ...(isArray?{renderedSpotWorldMM:spotWorld.toArray(),renderedVerticalDropMM:p.pivotZ-spotWorld.z,
    footRules:footRules.audit(),receiver:pitchMount.audit()}:{}),
   capLateralClearanceMM:isArray?state.contact.capLateralClearanceMm:OPT.capRadiusMm-Math.abs(foot.x-p.rodX),
   remainingTravelMM:state.contact.remainingTravelMm,
   ...(arrayReport?{array:arrayReport}:{}),
  };
 }
 return {...stage,render,audit,
  ...(nativeReadback?{readNative:nativeReadback.read,nativeReadAudit:nativeReadback.audit}:{})};
}
