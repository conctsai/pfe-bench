import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {OPT, opticalLayout} from './optical-geometry.js';

export function makeOpticalRenderer(canvas, state, renderSize) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m, box, cylinder, mesh, panel, texture} = stage;
 const hw = hardware(stage);
 const L = state.sample.referenceLengthMm, b = state.calibration.baselineMm;
 const p = opticalLayout(L, b, state.controls.distanceMm);
 const copper = stage.mat('#b57d49', .73, .29), navy = stage.mat('#365666', .45, .4);
 const red = stage.mat('#b73725', .15, .4), ceramic = stage.mat('#e4deca', .1, .7);
 box(root, [1600,520,24], [110,40,-12], m.bench);
 box(root, [1420,400,28], [110,40,14], m.black);
 for (const x of [-535,735]) for (const y of [-105,185]) stage.bolt(root, [x,y,29], 4);
 // Two rails and a rack constrain the optical station to translation in X.
 for (const y of [45,155]) cylinder(root, 4, 1280, [OPT.mirrorX+600,y,34], m.steel, 'x');
 for (let d=0; d<=1220; d+=10) box(root,[2,6,3],[OPT.mirrorX+d,12,30],m.metal);

 // Vertical copper specimen; its lower end is the fixed length datum.
 box(root,[36,42,22],[p.rodX,OPT.mirrorY,39],ceramic);
 const rod = cylinder(root,OPT.rodRadiusMm,state.geometry.rod.length,state.geometry.rod.centre,copper);
 const initialLength = state.geometry.rod.length;
 // The annular cap and copper end form one coplanar contact surface, without
 // overlapping end faces (which would hide the tip in z-fighting artifacts).
 const cap = stage.ring(root,OPT.rodRadiusMm,OPT.capRadiusMm,2,state.geometry.cap.centre,m.steel,'z');
 const furnaceLength = L-80, furnaceZ = OPT.anchorZ+L/2;
 stage.ring(root,10,30,furnaceLength,[p.rodX,OPT.mirrorY,furnaceZ],navy,'z');
 for (const sign of [-1,1]) {
  const z = furnaceZ+sign*(furnaceLength/2-7);
  stage.ring(root,9,32,12,[p.rodX,OPT.mirrorY,z],ceramic,'z');
  box(root,[46,18,9],[p.rodX,OPT.mirrorY+30,z],m.black);
 }
 cylinder(root,5,furnaceLength,[p.rodX,OPT.mirrorY+38,furnaceZ],m.black);
 hw.print(root,'180 W',[31,10],[p.rodX,OPT.mirrorY-30.05,furnaceZ],'#edf0dc','y');
 // Rod thermocouple and furnace wiring terminate on the controller.
 hw.cable(root,[[p.rodX-5,OPT.mirrorY-5,p.pivotZ-22],
  [p.rodX-38,135,p.pivotZ-30],[p.rodX-42,180,85],[-275,185,40],
  [-245,-25,58],[-245,-34,70]],m.rubber,1.1);
 hw.cable(root,[[p.rodX+24,100,110],[p.rodX+50,65,85],[-200,-36,70]],m.rubber,2);

 // Ambient-temperature pillars support the two rear knife feet.
 for (const point of state.geometry.rearFeet) {
  cylinder(root,4.5,p.pivotZ-43,[point[0],point[1],(p.pivotZ+37)/2],m.steel);
  box(root,[20,18,12],[point[0],point[1],34],m.metal);
  cylinder(root,6,3,[point[0],point[1],p.pivotZ-1.5],m.black);
 }
 const lever = new THREE.Group(); lever.position.set(...p.pivot); root.add(lever);
 function strut(parent,a,c,r=1.4,material=m.metal) {
  const va=new THREE.Vector3(...a), vc=new THREE.Vector3(...c), delta=vc.clone().sub(va);
  const o=cylinder(parent,r,delta.length(),va.clone().add(vc).multiplyScalar(.5).toArray(),material);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());
  return o;
 }
 const localFeet=[[0,-30,0],[0,30,0],[-b,0,0]];
 for (const [x,y] of localFeet) {
  const cone=new THREE.ConeGeometry(1.7,6,24); cone.rotateX(-Math.PI/2);
  mesh(lever,cone,m.steel,[x,y,3]);
 }
 for (const y of [-30,30]) {
  strut(lever,[-b,0,6],[0,y,6]);
  strut(lever,[0,y,6],[0,y,18]);
 }
 strut(lever,[0,-30,18],[0,30,18]);
 // Dropped bracket places the REFLECTING FACE centre on the rear-foot axis.
 box(lever,[1.3,36,32],[-1.05,0,0],m.black);
 const mirror=box(lever,[.8,32,28],[-.4,0,0],stage.mat('#d9e9ef',.3,.18));
 mesh(lever,new THREE.SphereGeometry(2,24,16),m.steel,[-b,0,6]);
 // Upper stop catches that spherical head at h=2 mm, not an artificial clamp.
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
 hw.print(root,state.engraving.baseline,[79,10],[p.baselinePlate[0],22,29.1]);
 const railTexture=texture(4096,256,c=>{
  c.fillStyle='#eeeade'; c.fillRect(0,0,4096,256);
  c.fillStyle=c.strokeStyle='#17232b'; c.textAlign='center'; c.textBaseline='middle'; c.font='44px sans-serif';
  for(let d=0;d<=1200;d+=10) {
   const x=(d+15)/1230*4096, major=d%100===0;
   c.lineWidth=major?4:2; c.beginPath(); c.moveTo(x,8); c.lineTo(x,major?116:65); c.stroke();
   if(major)c.fillText(String(d),x,188);
  }
 });
 const railFace=panel(root,[1230,32],[OPT.mirrorX+600,-60,28.6],railTexture);
 if(railFace)railFace.castShadow=false;
 hw.print(root,'D / mm',[46,10],[OPT.mirrorX+620,-91,28.65],'#e4e9e8');

 // Native heater console: measured rod temperature is NOT the setpoint.
 hw.housing(root,[204,110,52],p.console,navy,6);
 const target=hw.dialKnob(root,p.targetPivot,14); stage.register('target',target,['turn']);
 const power=cylinder(root,8,8,p.powerPivot,red); stage.register('power',power,['press']);
 hw.print(root,'I / O',[23,8],[-306,-113,81.1],'#edf0dc');
 hw.print(root,'SET °C',[37,8],[-172,-113,81.1],'#edf0dc');
 for(const tick of state.engraving.targetTicks) {
  const a=2*Math.PI*OPT.targetTravelTurns*(tick.position01-.5);
  hw.print(root,String(tick.temperatureC),[9,6],[-172+23*Math.sin(a),-83+23*Math.cos(a),81.1],'#edf0dc');
 }
 const temperatureTexture=texture(768,352,()=>{});
 const temperaturePanel=panel(root,[60,28],p.temperatureFace,temperatureTexture);
 if(temperaturePanel)temperaturePanel.castShadow=false;
 const lamp=cylinder(root,2.4,1,[-211,-108,81.6],red);
 lamp.material=red.clone(); lamp.material.emissive=new THREE.Color('#ec2c14');
 let lastTemperature;
 function updateTemperature() {
  const text=state.readout.thermometer.digitalText;
  if(!temperatureTexture || text===lastTemperature)return;
  lastTemperature=text;
  const c=temperatureTexture.canvas.getContext('2d');
  c.fillStyle='#263c37';c.fillRect(0,0,768,352);
  c.fillStyle='#c9ddbc';c.fillRect(14,14,740,324);
  c.fillStyle='#1c3128';c.textBaseline='middle';c.textAlign='left';
  c.font='44px sans-serif';c.fillText('T',38,62);
  c.font='174px monospace';c.fillText(text,38,208);
  c.font='62px sans-serif';c.fillText('°C',650,218);
  temperatureTexture.texture.needsUpdate=true;
 }

 // Rack-and-pinion carriage, 50 mm translation per handwheel revolution.
 const carriage=new THREE.Group(); carriage.position.set(p.screenX,OPT.mirrorY,0); root.add(carriage);
 box(carriage,[70,204,12],[0,-8,40],navy);
 cylinder(carriage,4,p.pivotZ-52,[20,35,(p.pivotZ+40)/2],m.steel);
 // Mount entirely behind the ruler's back (x >= 3); never cover a graduation.
 box(carriage,[17,43,10],[11.5,18,p.pivotZ-62],m.black);
 const distance=hw.dialKnob(carriage,[0,-58,53],14);stage.register('distance',distance,['turn']);
 hw.print(carriage,'D',[10,7],[0,-78,46.1],'#edf0dc');
 box(carriage,[1.2,61,1],[0,-112,30],red);
 const indexShape=new THREE.Shape();indexShape.moveTo(0,-144);indexShape.lineTo(-4,-134);indexShape.lineTo(4,-134);indexShape.closePath();
 mesh(carriage,new THREE.ShapeGeometry(indexShape),red,[0,0,30.1]);

 // Screen coordinates: u=-world Y, v=world Z, normal toward the mirror (-X).
 const screen=new THREE.Group(); screen.position.set(0,0,p.pivotZ);
 screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1),new THREE.Vector3(-1,0,0)));
 carriage.add(screen);
 box(screen,[68,134,3],[0,-45,-1.5],m.black);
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
 const ruler=panel(screen,[64,130],[0,-45,.005],rulerTexture);
 if(ruler)ruler.castShadow=false;
 // An on-axis collimator shines through the small s=0 aperture. Its reflected
 // spot lands below that aperture; no digital or mechanical length readout.
 cylinder(carriage,4,32,[18,0,p.pivotZ],m.black,'x');
 cylinder(carriage,.75,.05,[-.03,0,p.pivotZ],m.ink,'x');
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

 function render(view) {
  rod.position.set(...state.geometry.rod.centre);rod.scale.z=state.geometry.rod.length/initialLength;
  cap.position.set(...state.geometry.cap.centre);
  lever.rotation.y=state.geometry.mirror.angleRad;
  carriage.position.x=state.geometry.screen.centre[0];
  // dialKnob's index starts along +X; the temperature ticks start at +Y.
  hw.spin(target,Math.PI/2-state.controls.targetAngleRad);
  hw.spin(distance,-state.controls.distanceAngleRad);
  power.position.z=p.powerPivot[2]-(state.controls.power?2:0);
  lamp.material.emissiveIntensity=state.readout.heaterOn?1.4:.01;
  updateTemperature();
  const s=state.readout.scale.spotMm;
  spot.position.y=glow.position.y=-s;
  const M=state.geometry.mirror.centre, S=state.geometry.screen.centre;
  const a=beamGeometry.attributes.position;
  a.setXYZ(0,...S);a.setXYZ(1,...M);a.setXYZ(2,...M);a.setXYZ(3,S[0],S[1],S[2]-s);
  a.needsUpdate=true;beamGeometry.computeBoundingSphere();
  stage.render(view);
 }
 function audit() {
  root.updateWorldMatrix(true,true);
  const foot=lever.localToWorld(new THREE.Vector3(-b,0,0));
  const face=mirror.localToWorld(new THREE.Vector3(.4,0,0));
  const spotWorld=spot.getWorldPosition(new THREE.Vector3());
  const rodTop=rod.position.z+initialLength*rod.scale.z/2;
  const index=target.localToWorld(target.children.at(-1).position.clone());
  const dx=index.x-target.position.x, dy=index.y-target.position.y;
  const radius=Math.hypot(dx,dy);
  return {
   renderedTargetDirection:[dx/radius,dy/radius],
   max_recorded_penetration:Math.max(0,rodTop-foot.z),
   renderedRodEndMM:rodTop,thirdFootZMM:foot.z,contactGapMM:Math.max(0,foot.z-rodTop),
   renderedBaselineMM:foot.distanceTo(new THREE.Vector3(...p.pivot)),
   renderedMirrorCentreMM:face.toArray(),
   renderedDistanceMM:carriage.position.x-face.x,
   renderedScaleMM:p.pivotZ-spotWorld.z,
   capLateralClearanceMM:OPT.capRadiusMm-Math.abs(foot.x-p.rodX),
   remainingTravelMM:state.contact.remainingTravelMm,
  };
 }
 return {...stage,render,audit};
}
