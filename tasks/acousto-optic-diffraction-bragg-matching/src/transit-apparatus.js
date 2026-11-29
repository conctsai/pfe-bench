import {THREE} from '../shared/stage.js';
import {T,collectorCenter,cellToWorld} from './transit-geometry.js';

export function buildTransitOptics(stage,h){
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const dark=stage.mat('#244958',.55,.4),gold=stage.mat('#c29953',.7,.3);
 const glass=stage.mat('#83c9bc',.08,.15);glass.transparent=true;glass.opacity=.25;glass.depthWrite=false;
 const bed=new THREE.Group();bed.position.set(...T.cell.origin);bed.rotation.z=T.cell.yawRad;root.add(bed);bed.name='transit.cell-frame';
 const print=(parent,t,size,p,color='#21434c',axis='z')=>h.print(parent,t,size,p,color,axis);
 box(bed,[148,540,10],[25,8,5],m.metal).name='optical.base';
 const rods=[],stops=[],bearings=[];
 for(const y of T.guide.ys){
  const g=T.guide;
  const rod=cylinder(bed,g.radius,g.length,[g.centerX,y,g.z],m.steel,'x');rod.name='guide.rod.'+y;rods.push(rod);
  for(const x of [-28,78])box(bed,[10,28,29],[x,y,24.5],dark).name='guide.pillow-block';
  for(const sign of [-1,1]){
   const x=(sign<0?T.beam.min:T.beam.max)+sign*(g.bearingLength/2+g.stopGapMm+g.stopLength/2);
   const stop=ring(bed,6.25,12,g.stopLength,[x,y,g.z],gold,'x');stop.name=`guide.${sign<0?'lower':'upper'}-stop.${y}`;stops.push(stop);
  }
 }
 // The gantry carries laser, collector and index as one rigid translation.
 // The fixed crystal is supported at the sides, above and clear of the bridge.
 const carriage=new THREE.Group();bed.add(carriage);carriage.name='beam.gantry';
 for(const y of T.guide.ys){
  const b=ring(carriage,T.guide.bore,T.guide.bearingRadius,T.guide.bearingLength,[0,y,T.guide.z],dark,'x');
  b.name='gantry.linear-bushing.'+y;bearings.push(b);
 }
 box(carriage,[28,456,8],[0,10,43],dark).name='gantry.bridge';
 for(const x of [-29,79]){
  box(bed,[8,60,103],[x,0,64.5],dark).name='cell.fixed-side-post';
  box(bed,[14,64,8],[x,0,113],m.metal);
 }
 box(bed,[116,62,6],[25,0,121],m.metal).name='cell.cross-support';
 box(bed,[58,20,9],[25,0,128.5],dark).name='cell.cradle';
 box(bed,[50,T.cell.depthMm,T.cell.heightMm],[25,0,T.cell.beamZ],glass).name='crystal.active-volume';
 box(bed,[3,12,14],[-1.5,0,T.cell.beamZ],gold).name='crystal.piezo-transducer';
 box(bed,[5,12,14],[52.5,0,T.cell.beamZ],m.rubber).name='crystal.acoustic-termination';
 print(bed,'PIEZO',[22,4],[-11,-12,135]);print(bed,'ABSORBER',[27,4],[63,13,135]);
 print(bed,'PULSED ACOUSTIC CELL',[89,6],[25,24,124.1]);
 const ruler=box(bed,T.ruler.size,T.ruler.center,m.white);ruler.name='beam.fixed-mm-scale';
 const ticks=texture(1800,420,c=>{
  c.fillStyle='#ececde';c.fillRect(0,0,1800,420);c.strokeStyle='#153843';c.fillStyle='#153843';c.textAlign='center';c.textBaseline='middle';
  for(let x=0;x<=50;x+=.5){const u=(x+5)/60*1800;c.lineWidth=x%5===0?4:2;c.beginPath();c.moveTo(u,0);c.lineTo(u,x%5===0?142:78);c.stroke();
   if(x%5===0){c.font='80px sans-serif';c.fillText(String(x),u,213);}}
  c.font='46px sans-serif';c.fillText('X / mm   •   TRANSDUCER = 0',900,354);
 });
 panel(bed,[60,14],[25,-24,134.78],ticks);
 box(carriage,[6,6,80],[0,-64,87],dark).name='index.post';
 box(carriage,[6,36,4],[0,-47,129],dark).name='index.arm';
 box(carriage,[2,3,5],[0,-33,133.5],m.steel).name='index.riser';
 box(carriage,[.25,14,1],[0,-26,136],gold).name='index.knife-edge';
 // Source points at the entry face; index/DRO refers to the beam at mid-depth.
 const phi=T.cell.yawRad,beta=Math.asin(Math.sin(phi)/T.index),d=T.cell.depthMm;
 const ly=-185,lx=-d/2*Math.tan(beta)+(ly+d/2)*Math.tan(phi);
 const laser=new THREE.Group();laser.position.set(lx,ly,T.cell.beamZ);laser.rotation.z=-phi;carriage.add(laser);
 const yr=(parent,inner,outer,length,p,mat)=>{const o=ring(parent,inner,outer,length,p,mat,'z');o.rotation.x=Math.PI/2;return o;};
 cylinder(laser,20,110,[0,0,0],m.white,'y').name='laser.tube';
 for(const y of [-35,35])yr(laser,20,24,7,[0,y,0],dark);
 cylinder(laser,21,4,[0,-55,0],dark,'y');yr(laser,4,21,5,[0,55,0],dark);
 cylinder(laser,4,.5,[0,58,0],glass,'y');
 const laserLabel=print(laser,'He-Ne 632.8 nm',[95,10],[0,0,20.2]);if(laserLabel)laserLabel.rotation.z=Math.PI/2;
 for(const y of [-220,-150]){
  box(carriage,[10,10,73],[lx,y,83.5],m.steel);box(carriage,[44,15,5],[lx,y,122.5],dark);
 }
 const cc=collectorCenter(),collector=new THREE.Group();collector.position.set(...cc);collector.rotation.z=-phi;carriage.add(collector);
 collector.name='first-order.collector';
 const lens=yr(collector,18,23,6,[0,0,0],dark);lens.name='collector.lens-mount';
 cylinder(collector,18,1.4,[0,0,0],glass,'y').name='collector.lens';
 for(const y of [0,100]){
  box(collector,[9,9,67],[0,y,-59.5],m.steel);box(collector,[46,16,6],[0,y,-23],dark);
 }
 // Native first-order aperture; the zero order terminates on an opaque mask.
 const mask=new THREE.Group();mask.position.y=100;collector.add(mask);mask.name='first-order.mask';
 const [lo,hi]=T.optical.apertureMm;
 box(mask,[lo+12,2,20],[(lo-12)/2,0,0],m.black);
 box(mask,[12-hi,2,20],[(12+hi)/2,0,0],m.black);
 for(const sign of [-1,1])box(mask,[hi-lo,2,8.6],[(lo+hi)/2,0,sign*5.7],m.black);
 box(collector,[10,5,8],[(lo+hi)/2,106,0],dark).name='first-order.pin-photodiode';
 cylinder(collector,2,.3,[(lo+hi)/2,103.3,0],m.ink,'y').name='photodiode.active-disk';
 box(collector,[46,14,1.5],[0,103,10.75],m.white).name='detector.nameplate';
 print(collector,'+1  PIN PD',[42,6],[0,103,11.56]);
 const driveLabel=print(carriage,'LASER + DIODE / COMMON X DRIVE',[125,8],[0,10,47.1]);if(driveLabel)driveLabel.rotation.z=Math.PI/2;
 box(collector,[10,8,10],[0,100,-15],dark).name='detector.standoff';
 const midPort=(lo+hi)/2;
 const pdRear=[cc[0]+midPort*Math.cos(phi)+108.5*Math.sin(phi),cc[1]-midPort*Math.sin(phi)+108.5*Math.cos(phi),140];
 const service=h.cable(carriage,[pdRear,[0,251,150],[0,280,156]],m.rubber,1.15);service.name='pd.service-coax';
 // A slack Bezier coax, not a rigid rod joining a moving and fixed endpoint.
 const joint=new THREE.Group();root.add(joint);joint.name='scope.pd-cable-joint';joint.userData.flexJoint=true;
 const end=h.terminal(joint,[760,448,88],m.blue);
 const flexMaterial=stage.mat('#24495c',.25,.6),flex=new THREE.Mesh(new THREE.BufferGeometry(),flexMaterial);root.add(flex);flex.name='pd.flex-coax';flex.castShadow=true;
 let flexX=null,flexControlPoints=[];
 function flexPoints(x){return [cellToWorld([x,280,156]),cellToWorld([x+16,318,159]),[705,450,158],end];}
 function updateFlex(x){
  if(x===flexX)return;flexX=x;flexControlPoints=flexPoints(x);
  const curve=new THREE.CubicBezierCurve3(...flexControlPoints.map(p=>new THREE.Vector3(...p)));
  const g=new THREE.TubeGeometry(curve,40,1.15,8,false);flex.geometry.dispose();flex.geometry=g;
 }
 const visual=[];
 const spotTex=texture(256,256,c=>{
  c.clearRect(0,0,256,256);const g=c.createRadialGradient(128,128,0,128,128,128);
  for(let i=0;i<=16;i++){const r=i/16;g.addColorStop(r,`rgba(255,65,39,${Math.exp(-8*r*r)*.9})`);}
  c.fillStyle=g;c.fillRect(0,0,256,256);
 });
 const footprint=panel(bed,[8*T.optical.beamSigmaMm,8*T.optical.beamSigmaMm],[0,-d/2-.004,140],spotTex,'y');
 if(footprint){footprint.name='light.gaussian-footprint';footprint.material.transparent=true;footprint.material.depthWrite=false;footprint.castShadow=false;footprint.userData.ignoreRay=true;visual.push(footprint);}
 function line(name,color){const mat=stage.mat(color,0,.5);mat.emissive=new THREE.Color(color);mat.emissiveIntensity=.35;mat.transparent=true;
  const o=cylinder(root,.13,1,[0,0,0],mat,'y');o.name=name;o.userData.ignoreRay=true;visual.push(o);return o;}
 const inputRay=line('light.incident','#f84643'),insideRay=line('light.inside','#ff684c'),pinRay=line('light.pin-collected','#f74b42');
 const rayPairs=Array.from({length:7},(_,i)=>[line('light.internal.'+i,'#f74b42'),line('light.exit.'+i,'#f74b42'),line('light.focus.'+i,'#f74b42')]);
 const waveMaterial=[];
 for(let i=0;i<100;i++){
  const mat=stage.mat('#2b9abc',.05,.4);mat.transparent=true;mat.depthWrite=false;
  const mesh=box(bed,[.38,11.8,13.8],[(i+.5)*.5,0,140],mat);mesh.name='acoustic.envelope-slice';mesh.userData.ignoreRay=true;
  mesh.castShadow=false;visual.push(mesh);waveMaterial.push(mesh);
 }
 function segment(o,a,b,power){
  const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);
  o.position.copy(av.add(bv).multiplyScalar(.5));o.scale.set(1,delta.length(),1);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  o.visible=power>1e-5;o.material.opacity=Math.min(.85,.10+.75*Math.sqrt(Math.max(0,power)));
 }
 function world(x,y,z=140){return cellToWorld([x,y,z]);}
 function update(display,beamMm){
  carriage.position.x=beamMm;updateFlex(beamMm);
  if(footprint){footprint.position.x=beamMm-d/2*Math.tan(beta);footprint.visible=display.laser;}
  const entry=[beamMm-d/2*Math.tan(beta),-d/2],mid=[beamMm,0];
  const front=[beamMm+lx+58*Math.sin(phi),ly+58*Math.cos(phi)];
  segment(inputRay,world(...front),world(...entry),display.laser?1:0);
  segment(insideRay,world(...entry),world(...mid),display.laser?1:0);
  for(let i=0;i<display.scene.orders.length;i++){
   const o=display.scene.orders[i],exit=[beamMm+o.exit[0],o.exit[1]],at=[beamMm+o.lens[0],o.lens[1]];
   const focus=[beamMm+cc[0]+100*Math.sin(phi)+o.focusX*Math.cos(phi),cc[1]+100*Math.cos(phi)-o.focusX*Math.sin(phi)];
   segment(rayPairs[i][0],world(...mid),world(...exit),o.powerMw);
   segment(rayPairs[i][1],world(...exit),world(...at),o.powerMw);
   const lensU=(o.lens[0]-cc[0])*Math.cos(phi)-(o.lens[1]-cc[1])*Math.sin(phi);
   const endV=o.m===1?103.15:99,endU=lensU+(o.focusX-lensU)*endV/100;
   const endpoint=[beamMm+cc[0]+endV*Math.sin(phi)+endU*Math.cos(phi),cc[1]+endV*Math.cos(phi)-endU*Math.sin(phi)];
   segment(rayPairs[i][2],world(...at),world(...(o.m===1?focus:endpoint)),o.powerMw);
   if(o.m===1)segment(pinRay,world(...focus),world(...endpoint),o.powerMw);
  }
  display.scene.envelope.forEach((a,i)=>{const o=waveMaterial[i];o.visible=a.amplitude>.005;o.material.opacity=.40*a.amplitude*a.amplitude;});
 }
 return {bed,carriage,rods,stops,bearings,ruler,visual,flex,service,flexPoints,
  get flexControlPoints(){return flexControlPoints;},update};
}
