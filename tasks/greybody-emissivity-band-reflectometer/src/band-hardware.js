import {THREE} from '../shared/stage.js';
import {B} from './band-geometry.js';
import {specularWallPoint, DIFFUSE_CAPTURE} from './band-physics.js';

export function buildBandOptics(stage,h) {
 const {root,box,cylinder,ring,mesh,materials:m,texture,panel}=stage;
 const teal=stage.mat('#284e58',.4,.42), gold=stage.mat('#cfac58',.72,.3);
 const grey=stage.mat('#656763',.06,.93), cream=stage.mat('#e5dfcb',.12,.68);
 const print=(s,size,p,color='#243c43',parent=root,axis='z')=>h.print(parent,s,size,p,color,axis);
 const [cx,cy,cz]=B.sphereCenter, z0=B.portZ-B.liftMax;
 const travel=B.slideTravel,span=travel+72,railLength=B.railEnd-B.railStart;
 // Carriage bearings are intentional rail contacts, not free-pickable objects.
 box(root,[railLength+38,108,18],[630,115,59],teal);
 for(const y of [78,152]) {
  cylinder(root,5,railLength,[630,y,76],m.steel,'x');
  for(const x of [B.railStart,B.railEnd]) box(root,[14,20,24],[x,y,70],m.metal);
 }
 cylinder(root,3,railLength,[630,185,77],m.metal,'x');
 cylinder(root,16,34,[B.railEnd+24,185,77],teal,'x');
 const carriage=new THREE.Group();root.add(carriage);
 for(const y of [-37,37])box(carriage,[span,18,12],[-travel/2,y,88],teal);
 for(const x of [-travel-10,10])for(const y of [-37,37])box(carriage,[24,18,10],[x,y,80],m.metal);
 const lift=new THREE.Group();carriage.add(lift);
 for(const y of [-29,29])box(lift,[span,10,8],[-travel/2,y,z0-8],m.metal);
 for(const x of [-travel-20,20]) {
  cylinder(carriage,6,28,[x,0,105],teal);
  cylinder(lift,3,25,[x,0,z0-20.5],m.steel);
 }
 const markers=[];
 for(const station of B.stations) {
  const x=-station.x,standard=station.id==='GOLD';
  ring(lift,18.1,22,5,[x,0,z0-2.5],m.black,'z');
  const material=standard?gold:stage.mat(station.id==='SAMPLE'?'#657b73':station.tau?'#78a8a4':`hsl(48, 8%, ${28+55*station.rho}%)`,station.specular?.85:.06,station.specular?.08:.93);
  if(station.tau||station.id==='SAMPLE'){material.transparent=true;material.opacity=station.id==='SAMPLE'?.70:1-.65*station.tau;}
  cylinder(lift,18,4,[x,0,z0-2],material);
  const marker=new THREE.Group();marker.position.set(x,0,z0);lift.add(marker);markers.push(marker);
  box(lift,[46,10,1],[x,-27.5,z0-3.4],cream);
  print(standard?'Au':station.id==='SAMPLE'?'SAMPLE':station.tau?'ρ '+station.rho.toFixed(2)+' τ '+station.tau.toFixed(2):station.id+' / ρ '+station.rho.toFixed(2),[44,7],[x,-27.5,z0-2.8],'#253b3b',lift);
  if(standard) {
   box(lift,[...B.goldTag.size,1],[x,B.goldTag.centerY,z0-3.4],cream);
   for(let i=0;i<3;i++)print(B.bands[i].id+' ρ '+B.bands[i].goldRho.toFixed(3),[51,5],[x,B.goldTag.rowsY[i],z0-2.8],'#253b3b',lift);
  }
  for(const y of [-20,20])stage.bolt(lift,[x+20,y,z0-3],2);
 }
 // The encoder pointer is attached to the same platen as the coupons.
 const ruler=texture(1280,150,c=>{
  c.fillStyle='#e9e5d7';c.fillRect(0,0,1280,150);c.fillStyle='#253c42';c.strokeStyle='#253c42';
  c.textAlign='center';c.textBaseline='middle';
  for(let x=0;x<=travel;x+=12){const u=(7+x)/(travel+14)*1280;c.lineWidth=x%48?2:3;c.beginPath();
   c.moveTo(u,0);c.lineTo(u,x%48?37:66);c.stroke();if(x%48===0){c.font='40px sans-serif';c.fillText(x,u,110);}}
 });
 box(root,[travel+14,20,2],[cx+travel/2,50,79],m.metal);panel(root,[travel+14,20],[cx+travel/2,50,80.1],ruler);
 box(carriage,[1,21,2],[0,-65,82],stage.mat('#ad4936'));
 print('X / mm',[58,10],[630,30,78]);
 // Fixed-X, linked-Z black cavity. Neither the lip nor the body occupies the
 // translating coupon/beam envelope. Its mouth is below the underside of a disk.
 const collector=new THREE.Group();collector.position.set(cx,cy,z0-5.5);root.add(collector);
 ring(collector,B.collectorRadius,19,1,[0,0,-.5],m.metal,'z');
 const cone=new THREE.ConeGeometry(B.collectorRadius,B.collectorDepthMM,64,1,true);
 const black=stage.mat('#151c1a',.05,.95);black.side=THREE.DoubleSide;
 const funnel=mesh(collector,cone,black,[0,0,-B.collectorDepthMM/2]);
 funnel.rotation.x=-Math.PI/2;
 ring(collector,17.8,20,37,[0,0,-19.5],teal,'z');
 cylinder(collector,20,4,[0,0,-40],m.black,'z');
 for(const y of [-23,23])box(collector,[12,3,16],[0,y,-29],m.metal);
 h.cable(root,[[cx+22,cy,z0-35],[720,182,81],[805,190,73],[1090,26,116]],m.rubber,1.5);
 // A contact collar at the physical sample plane, with a dark, non-transmitting gasket.
 const bottomOuter=Math.sqrt((B.radius+B.shellMM)**2-(cz-B.portZ)**2);
 ring(root,B.portRadius,bottomOuter,1,[cx,cy,B.portZ+.5],m.metal,'z');
 ring(root,B.portRadius,20,.6,[cx,cy,B.portZ+.3],m.rubber,'z');
 // Sphere shell with actual source/detector holes and an open planar sample port.
 const ep=B.entryPoint.map((v,i)=>v-B.sphereCenter[i]);
 const direction=[-Math.sin(B.incidenceRad),0,Math.cos(B.incidenceRad)];
 const trapPoint=specularWallPoint(),tn=trapPoint.map((v,i)=>(v-B.sphereCenter[i])/B.radius);
 function hole(p) {
  const v=p.map((a,i)=>a-ep[i]), d=v.reduce((s,a,i)=>s+a*direction[i],0);
  const entry=v.reduce((s,a)=>s+a*a,0)-d*d<6.8**2 && p[2]>45;
  const td=p.reduce((s,v,i)=>s+v*tn[i],0);
  const trap=td>70&&p.reduce((s,v)=>s+v*v,0)-td*td<B.trapRadius**2;
  return entry||trap||(p[0]>65&&Math.hypot(p[1],p[2])<6.8);
 }
 function shell(radius,material) {
  const n=128,k=80,max=Math.acos((B.portZ-cz)/radius),positions=[];
  const pt=(i,j)=>{const t=max*i/k,a=2*Math.PI*j/n;return [radius*Math.sin(t)*Math.cos(a),radius*Math.sin(t)*Math.sin(a),radius*Math.cos(t)];};
  for(let i=0;i<k;i++)for(let j=0;j<n;j++){
   const a=pt(i,j),b=pt(i+1,j),c=pt(i+1,j+1),d=pt(i,j+1);
   const center=a.map((v,l)=>(v+b[l]+c[l]+d[l])/4);
   if([a,b,c,d,center].some(hole))continue;
   positions.push(...a,...b,...c,...a,...c,...d);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(positions.map(x=>x/radius),3));
  mesh(root,geo,material,B.sphereCenter);
 }
 const inside=stage.mat('#b69753',.45,.58);inside.side=THREE.BackSide;
 shell(90,inside);shell(93,cream);
 // Tangential guillotine: the neutral disk moves beside the aperture, not through
 // the sphere shell. A light-tight black rear cavity catches escaped radiation.
 const trap=new THREE.Group();trap.position.set(...trapPoint);
 trap.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(...tn));root.add(trap);
 ring(trap,B.trapRadius,22,3,[0,0,3],m.metal,'z');
 ring(trap,B.trapRadius,21,4,[0,0,8],teal,'z');
 box(trap,[106,44,2],[22,0,39],m.black);
 for(const y of [-23,23])box(trap,[106,2,34],[22,y,23],teal);
 for(const x of [-32,76])box(trap,[2,48,34],[x,0,23],teal);
 const cap=new THREE.Group();trap.add(cap);
 cylinder(cap,B.capRadius,1,[0,0,5.5],grey);
 box(cap,[22,3,1],[11,0,5.5],m.metal);
 for(const y of [-21,21])box(trap,[104,2,2],[22,y,5.5],m.steel);
 cylinder(trap,2,105,[22,19,12],m.metal,'x');
 print('ESCAPE / Ø36',[51,8],[22,0,40.2],'#e6e8da',trap);
 const capRuler=texture(720,180,c=>{
  c.fillStyle='#e5e7dc';c.fillRect(0,0,720,180);c.fillStyle='#253c42';c.strokeStyle='#253c42';
  c.textAlign='center';c.textBaseline='middle';
  for(let x=0;x<=42;x+=3){const u=(x+3)/48*720;c.beginPath();c.moveTo(u,0);c.lineTo(u,x%6?40:70);c.stroke();
   if(x%6===0){c.font='40px sans-serif';c.fillText(x,u,122);}}
 });
 panel(trap,[48,12],[43,-16,11],capRuler);
 // The raised pointer attaches beyond the flange rim; its entire swept path clears it.
 box(cap,[1,1,6],[22,0,8.5],m.metal);
 box(cap,[1,16,1],[22,-8,12],m.metal);
 box(cap,[1,5,1],[22,-16,12],stage.mat('#ad4936'));
 mesh(root,new THREE.TorusGeometry(93.15,1.3,10,128),m.metal,B.sphereCenter);
 for(const x of [cx-64,cx+64]) {
  box(root,[22,66,18],[x,232,10],teal);cylinder(root,7,220,[x,232,123],m.metal);
  box(root,[20,68,12],[x,203,231],teal);
 }
 // Detector port and first-bounce baffle (sample cannot directly illuminate the detector).
 ring(root,5,14,10,[cx+91,cy,cz],m.metal,'x');
 cylinder(root,13,40,[cx+116,cy,cz],teal,'x');
 cylinder(root,6,1,[cx+90,cy,cz],m.black,'x');
 cylinder(root,11,1,[cx+72,cy,cz-(cz-B.portZ)*.2],gold,'x');
 box(root,[16,2,2],[cx+80,cy+9,cz-(cz-B.portZ)*.2],gold);
 print('IR DETECTOR',[60,8],[cx+115,cy,cz+14]);
 // The complete incident optical train is tilted by exactly the incidence angle.
 const optics=new THREE.Group();optics.position.set(cx,cy,B.portZ);optics.rotation.y=-B.incidenceRad;root.add(optics);
 const t=B.entryRayMM;
 ring(optics,5,14,12,[0,0,t],m.metal,'z');
 ring(optics,5,9,29,[0,0,t+20.5],teal,'z');
 ring(optics,5,9,14,[0,0,235],teal,'z');
 // 6% pick-off plate directs a share of the SAME filtered, shuttered source to M.
 const splitter=box(optics,[9,9,.6],[0,0,210],gold);splitter.rotation.x=-Math.PI/4;
 cylinder(optics,8,22,[0,28,210],teal,'y');
 ring(optics,4,8,4,[0,15,210],m.metal,'y');
 // Dark shutter slides across the incident bundle BEFORE the pick-off.
 ring(optics,4,12,2,[0,0,223],m.black,'z');
 cylinder(optics,2,37,[13,12,223],m.steel,'y');
 const shutter=new THREE.Group();optics.add(shutter);
 cylinder(shutter,B.shutterRadius,1,[0,0,225],m.black);
 box(shutter,[14,4,1],[7,0,225],m.metal);
 const wheel=new THREE.Group();wheel.position.set(-24,0,248);optics.add(wheel);
 const shape=new THREE.Shape();shape.absarc(0,0,B.wheelRadius,0,2*Math.PI,false);
 for(let i=0;i<3;i++) {
  const a=-i*2*Math.PI/3, x=24*Math.cos(a),y=24*Math.sin(a),p=new THREE.Path();
  p.absarc(x,y,7,0,2*Math.PI,true);shape.holes.push(p);
 }
 const wg=new THREE.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false,curveSegments:48});wg.translate(0,0,-1);mesh(wheel,wg,m.black);
 const filterColors=['#476776','#626776','#636d64'];
 for(let i=0;i<3;i++) {
  const a=-i*2*Math.PI/3,x=24*Math.cos(a),y=24*Math.sin(a);
  ring(wheel,7,8,2.5,[x,y,0],gold,'z');cylinder(wheel,6.95,.5,[x,y,0],stage.mat(filterColors[i],.45,.25));
  print(B.bands[i].id,[10,4],[29*Math.cos(a),29*Math.sin(a),1.4],'#f5e7bf',wheel);
 }
 cylinder(optics,8,10,[-24,0,241],teal);stage.bolt(wheel,[0,0,1.5],3);
 box(optics,[53,8,6],[-24,0,234],m.metal);
 // Continuously driven 50% duty chopper, lock-in signals are cycle-averaged differences.
 const chopper=new THREE.Group();chopper.position.set(14,0,280);optics.add(chopper);
 cylinder(chopper,4,2,[0,0,0],m.metal);
 for(let i=0;i<B.chopperSectors;i++) {
  const sh=new THREE.Shape(),a=i*2*Math.PI/B.chopperSectors;
  sh.moveTo(0,0);sh.absarc(0,0,22,a,a+Math.PI/B.chopperSectors,false);sh.closePath();
  mesh(chopper,new THREE.ExtrudeGeometry(sh,{depth:.8,bevelEnabled:false,curveSegments:20}),m.black,[0,0,-.4]);
 }
 ring(optics,23,25,2,[14,0,280],m.metal,'z');cylinder(optics,7,8,[14,0,274],teal);
 ring(optics,5,9,19,[0,0,263.5],teal,'z');
 cylinder(optics,21,52,[0,0,322],teal);
 for(let i=0;i<6;i++)ring(optics,20.5,27,2,[0,0,298+8*i],m.metal,'z');
 box(optics,[44,1,14],[0,-28,321],m.black);
 print('SiC / IR',[40,9],[0,-28.6,321],'#edf0dc',optics,'y');
 // The cantilever supports the off-axis filter bearing, without intercepting the beam.
 box(root,[70,66,20],[520,215,10],teal);
 box(root,[12,16,359],[520,215,199.5],teal);
 box(root,[48,18,10],[538,215,379],teal);box(root,[12,104,10],[556,165,379],teal);
 h.cable(root,[[566,117,480],[512,213,410],[494,240,74],[405,35,81],[401,25,116]],m.rubber,2.3);
 h.cable(root,[[cx+139,cy,cz],[814,270,248],[1140,280,184],[1140,26,116],[1046,29,116]],m.rubber,2);
 let maximum=0;
 function sync(state) {
  carriage.position.set(cx+state.slideMM,cy,0);lift.position.z=state.liftMM;
  wheel.rotation.z=state.filterDeg*Math.PI/180;shutter.position.y=state.shutterMM;
  chopper.rotation.z=state.chopperPhaseRad;
  cap.position.x=state.capMM;
  collector.position.z=z0-5.5+state.liftMM;
 }
 function audit(state) {
  root.updateWorldMatrix(true,true);
  const faces=markers.map(g=>g.getWorldPosition(new THREE.Vector3()).toArray());
  const gap=B.portZ-faces[0][2], transit=state.slideMM>1e-8&&!B.stations.some(s=>Math.abs(state.slideMM-s.x)<1e-8);
  const clearances={railNear:carriage.position.x-travel-36-B.railStart,
   railFar:B.railEnd-(carriage.position.x+36),sampleToSeal:gap,
   liftLow:lift.position.z,liftHigh:12-lift.position.z,
   locatingKey:transit?gap-10:gap,filterStopArcLow:B.wheelRadius*state.filterDeg*Math.PI/180,
   filterStopArcHigh:B.wheelRadius*(240-state.filterDeg)*Math.PI/180,
   filterRim:B.wheelRadius-B.filterPitchRadius-B.filterRadius,
   shutterLow:shutter.position.y,shutterHigh:22-shutter.position.y,couponSeparation:B.stationPitch-44,
   goldTagToBezel:B.goldTag.centerY-B.goldTag.size[1]/2-22,frontTagToBezel:27.5-5-22,
   capLow:cap.position.x,capHigh:42-cap.position.x,capToFlange:5-4.5,
   capToSideWall:22-B.capRadius,capToRear:38-6,capToEndWall:75-(cap.position.x+22.5),
   capPointerStemToFlange:cap.position.x+21.5-21,capPointerToFlange:11.5-10,
   collectorToBezel:faces[0][2]-5-(collector.position.z),
   collectorToPlatenBeam:24-20,collectorToRail:37-20-5,
   collectorToBase:collector.position.z-42-68};
  maximum=Math.max(maximum,0,...Object.values(clearances).map(x=>-x));
  const spec=specularWallPoint(gap);
  return {units:'mm',design:B.design,elapsedS:state.elapsedS,sphereCenter:B.sphereCenter,
   goldFace:faces[0],sampleFace:faces[B.stations.findIndex(s=>s.id==='SAMPLE')],portCenter:[cx,cy,B.portZ],sampleGapMM:gap,
   renderedSlideMM:carriage.position.x-cx,renderedLiftMM:lift.position.z,
   renderedFilterDeg:wheel.rotation.z*180/Math.PI,renderedShutterMM:shutter.position.y,
   renderedCapMM:cap.position.x,escapePortCenter:trapPoint,
   collectorMouth:[cx,cy,collector.position.z],
   entryPoint:B.entryPoint,specularWallPoint:spec,
   mirrorToEntranceClearanceMM:Math.hypot(...spec.map((v,i)=>v-B.entryPoint[i]))-B.entranceRadius-B.beamRadius,
   lambertianSeatedCapture:DIFFUSE_CAPTURE,clearancesMM:clearances,
   max_recorded_penetration:maximum,
   scope:'Drive limits, carriage envelope, coupon/seal contact, locating key, filter rim, cap housing and complete pointer sweep. Fixed mounts, threaded drives and rail bearings are intentional contacts.'};
 }
 return {sync,audit};
}
