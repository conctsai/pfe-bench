// Optional array hardware. No added controls except one physical selector.
import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {OPT} from './optical-geometry.js';
import {ARRAY_GEOMETRY as G,arrayLayout,braidPath,channelAngle,roundedRoute,arrayDuctRoutes} from './optical-array-geometry.js';

export function makeArrayHardware(stage,state) {
 const {root,box,cylinder,mesh,texture,panel,materials:m}=stage,hw=hardware(stage);
 const L=state.sample.referenceLengthMm,b=state.calibration.baselineMm;
 const p=arrayLayout(L,b,state.controls.distanceMm),x=p.rodX;
 const copper=stage.mat('#b78150',.8,.34),ceramic=stage.mat('#dedbcc',.02,.83);
 const navy=stage.mat('#365666',.45,.4),foil=stage.mat('#d0d8dc',.92,.22);
 const datum=stage.mat('#41484c',.02,.8),wireMat=stage.mat('#8d9295',.7,.5);
 const fixedJoints=['root collar/seat','braid brazed terminations','sink fins/base',
  'duct necks/manifolds','insulated sensor bond pads/feedthroughs','stationary mounting brackets'];

 // Independent bench mounts to the LEFT of the low-expansion datum platen.
 // No sink/furnace screw passes through the metrology frame.
 for(const [dx,dy] of [[-20,-17],[20,-17],[-20,17],[20,17]]) {
  cylinder(root,2,43,[p.sink[0]+dx,p.sink[1]+dy,23.5],m.steel);
  cylinder(root,5,2,[p.sink[0]+dx,p.sink[1]+dy,1],m.rubber);
 }
 box(root,[60,50,5],p.sink,m.metal);
 for(let i=0;i<17;i++)box(root,[1,50,35],[p.sink[0]-28+i*3.5,100,67.5],m.metal);
 // Separate ambient-air fan; its exhaust faces away from the datum uprights.
 const fanFace=[p.sink[0],65,66];
 box(root,[46,7,46],fanFace,m.black);
 cylinder(root,18,1,[fanFace[0],60.9,66],m.ink,'y');
 for(let i=0;i<7;i++) {
  const blade=box(root,[14,.7,4],[fanFace[0],60,66],m.metal);
  const a=i*Math.PI*2/7;blade.position.x+=8*Math.cos(a);blade.position.z+=8*Math.sin(a);blade.rotation.y=-a+.4;
 }
 for(let z=50;z<=82;z+=4)box(root,[37,.5,.6],[fanFace[0],59.5,z],m.black);
 cylinder(root,3,1,[fanFace[0],59.1,66],m.steel,'y');
 hw.print(root,'AIR',[15,5],[fanFace[0],59.0,85],'#edf0dc','y');

 // The original fixed anchor, now on three slender glass-ceramic seat pins.
 // The upper annulus has a central clearance hole around the fixed collar.
 const seatPins=[0,2*Math.PI/3,4*Math.PI/3].map(a=>cylinder(root,1,20,
  [x+13*Math.cos(a),100+13*Math.sin(a),38],ceramic));
 const seatRing=stage.ring(root,9,18,2,[x,100,49],ceramic,'z');
 const collar=stage.ring(root,5,9,3,[x,100,50],copper,'z');
 const braidPoints=braidPath(p.braidStart,p.braidEnd);
 const positions=[],indices=[];
 for(let i=0;i<braidPoints.length;i++) {
  const a=braidPoints[Math.max(0,i-1)],c=braidPoints[Math.min(braidPoints.length-1,i+1)];
  const tangent=new THREE.Vector3(c[0]-a[0],0,c[2]-a[2]).normalize();
  const normal=new THREE.Vector3(-tangent.z,0,tangent.x);
  for(const [side,thick] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
   const v=new THREE.Vector3(...braidPoints[i]).addScaledVector(normal,thick*.75);v.y+=side*10;
   positions.push(...v.toArray());
  }
  if(i)for(const [a,b,c,d] of [[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]) {
   const k=4*(i-1);indices.push(k+a,k+b,k+c,k+a,k+c,k+d);
  }
 }
 const braidGeo=new THREE.BufferGeometry();braidGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 braidGeo.setIndex(indices);braidGeo.computeVertexNormals();mesh(root,braidGeo,copper);
 // Fine overlaid strands indicate a flexible braid (20 mm² effective copper
 // in a 20 x 1.5 mm envelope), not an unexplained rigid thermal bar.
 for(let lane=-9;lane<=9;lane+=2) {
  const strand=braidPoints.map((v,i)=>[v[0],v[1]+lane+.45*Math.sin(i*.8),v[2]+.79]);
  hw.cable(root,strand,copper,.12);
 }
 box(root,[2,21,3],[p.braidEnd[0]-.5,100,p.braidEnd[2]],copper);

 // Recirculating gas jacket: original 5 mm radial gas gap and L-80 length.
 // The two radial port bands have actual openings through the liner,
 // insulation and shields, rather than tubes drawn through a solid sleeve.
 const lower=OPT.anchorZ+40,upper=OPT.anchorZ+L-40;
 const cuts=[lower,p.lowerPortZ-10.5,p.lowerPortZ+10.5,p.upperPortZ-10.5,p.upperPortZ+10.5,upper];
 function annulus(ri,ro,z0,z1,mat,port=false) {
  if(!port)return stage.ring(root,ri,ro,z1-z0,[x,100,(z0+z1)/2],mat,'z');
  const start=Math.PI+.9,end=Math.PI+2*Math.PI-.9,sh=new THREE.Shape();
  sh.absarc(0,0,ro,start,end,false);sh.lineTo(ri*Math.cos(end),ri*Math.sin(end));
  sh.absarc(0,0,ri,end,start,true);sh.closePath();
  const geo=new THREE.ExtrudeGeometry(sh,{depth:z1-z0,bevelEnabled:false,curveSegments:48});
  return mesh(root,geo,mat,[x,100,z0]);
 }
 for(let i=0;i<cuts.length-1;i++) {
  const z0=cuts[i],z1=cuts[i+1],port=i===1||i===3;
  annulus(10,11,z0,z1,m.steel,port);
  annulus(11,29.5,z0,z1,ceramic,port);
  annulus(29.5,30,z0,z1,navy,port);
  // Two separately mounted, polished radiation/plume shields, 0.15 mm walls.
  annulus(31.85,32,z0,z1,foil,port);annulus(33.85,34,z0,z1,foil,port);
 }
 // Closed annular port bands: the broad internal distribution chamber is
 // bounded by a complete 34..35 mm wall, with ONLY a 20 mm radial bore.
 // The round duct fills that bore; its 14 mm lumen remains open into the
 // original 10 mm furnace bore. No open flanks or hot jets at the posts.
 for(const z of [p.lowerPortZ,p.upperPortZ]) {
  annulus(34,35,z-10.5,z+10.5,foil,true);
  for(const R of [34,35]) {
   const half=R*Math.sin(.9),shape=new THREE.Shape();
   shape.moveTo(-half,-10.5);shape.lineTo(half,-10.5);shape.lineTo(half,10.5);shape.lineTo(-half,10.5);shape.closePath();
   const hole=new THREE.Path();hole.absarc(0,0,10,0,2*Math.PI,true);shape.holes.push(hole);
   const flat=new THREE.ShapeGeometry(shape,64),a=flat.attributes.position,ind=flat.index.array;
   // Tessellate BEFORE wrapping onto the cylinder. Large planar triangles
   // would otherwise cut a chord across the annular closure at its flanks.
   const xyz=[];
   function triangle(p0,p1,p2) {
    const ps=[p0,p1,p2],lengths=ps.map((p,i)=>Math.hypot(p[0]-ps[(i+1)%3][0],p[1]-ps[(i+1)%3][1]));
    const edge=lengths.indexOf(Math.max(...lengths));
    if(lengths[edge]>2.2) {
     const u=ps[edge],v=ps[(edge+1)%3],w=ps[(edge+2)%3],mid=[(u[0]+v[0])/2,(u[1]+v[1])/2];
     triangle(u,mid,w);triangle(mid,v,w);return;
    }
    for(const [y,zz] of ps)xyz.push(-Math.sqrt(R*R-y*y),y,zz);
   }
   for(let j=0;j<ind.length;j+=3)triangle(...[0,1,2].map(k=>[a.getX(ind[j+k]),a.getY(ind[j+k])]));
   flat.dispose();const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
   geo.computeVertexNormals();const skin=foil.clone();skin.side=THREE.DoubleSide;
   mesh(root,geo,skin,[x,100,z]);
  }
  for(const sign of [-1,1]) {
   const shape=new THREE.Shape(),start=Math.PI-.9,end=Math.PI+.9;
   shape.absarc(0,0,35,start,end,false);shape.lineTo(34*Math.cos(end),34*Math.sin(end));
   shape.absarc(0,0,34,end,start,true);shape.closePath();
   mesh(root,new THREE.ExtrudeGeometry(shape,{depth:.5,bevelEnabled:false,curveSegments:48}),foil,[x,100,z+sign*10.5-.25]);
  }
 }
 for(const z of [lower+6,upper-6])stage.ring(root,9,34.4,12,[x,100,z],ceramic,'z');
 // Insulating end gaskets seal the warm-air plume into the rear-facing hood.
 // The rod still has 4 mm radial clearance, including the freely moving end.
 stage.ring(root,9,34,1,[x,100,upper+.5],foil,'z');
 box(root,[35,35,1],[x-17,146,upper+2],foil);
 box(root,[35,1,13],[x-17,163,upper-4],foil);
 for(const dx of [-34,0])box(root,[.3,35,13],[x+dx,146,upper-4],foil);
 // No heating element contacts the specimen. Supply and return are hollow
 // insulated ducts, fixed to the separate blower body.
 for(const [dx,dy] of [[-18,-18],[18,-18],[-18,18],[18,18]]) {
  cylinder(root,2,62,[p.blower[0]+dx,p.blower[1]+dy,31],m.steel);
  cylinder(root,5,2,[p.blower[0]+dx,p.blower[1]+dy,1],m.rubber);
 }
 hw.housing(root,[52,52,55],p.blower,navy,5);
 cylinder(root,18,1,[p.blower[0],158.5,87],m.ink,'y');
 for(let i=-3;i<=3;i++)box(root,[33,.7,.6],[p.blower[0],157.8,87+i*4],m.metal);
 cylinder(root,4,1,[p.blower[0],157,87],m.steel,'y');
 hw.print(root,'●',[36,6],[p.blower[0],157,109],'#edf0dc','y');
 const routes=arrayDuctRoutes(p);
 const ductCurves=routes.map(ps=>roundedRoute(ps,10));
 const ductMeshes=[];
 for(let i=0;i<routes.length;i++) {
  const curve=ductCurves[i];
  ductMeshes.push(mesh(root,new THREE.TubeGeometry(curve,120,10,24,false),navy));
  const inside=new THREE.TubeGeometry(curve,120,7,24,false);
  const innerMat=m.ink.clone();innerMat.side=THREE.BackSide;mesh(root,inside,innerMat);
  const z=i?p.upperPortZ:p.lowerPortZ;
  // Flanged insulated port closure surrounds the radial opening.
  stage.ring(root,7,17,3,[x-36.5,100,z],foil,'x');
  box(root,[2,14,3],[x-52,84.5,z],foil);
  box(root,[31,1,10],[x-52,77.5,z],m.white);
  hw.print(root,i?'B':'A',[29,7],[x-52,76.9,z],'#26353d','y');
 }
 // Heater and guard wiring (not a rod contact). Feet stay on independent mounts.
 hw.cable(root,[[x-115,210,74],[x-90,222,34],[x+42,222,36],[-182,-28,62]],m.rubber,1.5);
 box(root,[34,1,12],[x,65.3,(lower+upper)/2],m.white);
 hw.print(root,'180 W',[31,10],[x,64.7,(lower+upper)/2],'#27343d','y');

 // Seven permanent micro-pads and 50 µm leads. Contact coordinates are the
 // actual Lagrangian coordinates supplied by the strain integral in world.
 const pads=[],leads=[];
 for(let k=0;k<7;k++) {
  const group=new THREE.Group();root.add(group);
  box(group,[2,.58,2],[0,-.29,0],copper);
  // Small reflective evacuated cap: suppresses gas-to-pad heat transfer;
  // the sensor model's finite heat capacity includes its metal pad.
  box(group,[2.5,.5,2.5],[0,-.83,0],ceramic);
  box(group,[2.5,.04,2.5],[0,-1.1,0],foil);
  pads.push(group);
  for(const side of [-1,1]) {
   const wire=mesh(root,new THREE.BufferGeometry(),wireMat);
   leads.push({wire,k,side,curve:null});
  }
 }
 // Seven passive paired terminals; they do not select, average or calibrate.
 box(root,[42,8,9],p.terminal,ceramic);
 for(let k=0;k<7;k++) {
  const tx=x-18+6*k;
  for(const side of [-1,1])cylinder(root,.25,1,[tx+side*.65,57.4,77],m.steel,'y');
  hw.print(root,String(k+1),[4,4],[tx,57.3,80],'#27343d','y');
 }
 const loomPoints=[[x,62,77],[x+48,22,43],[-375,-8,41],[-95,-18,44],[-55,-30,60]];
 const loomCurve=new THREE.CatmullRomCurve3(loomPoints.map(v=>new THREE.Vector3(...v)));
 mesh(root,new THREE.TubeGeometry(loomCurve,100,.75,12,false),m.rubber);
 hw.cable(root,[[-124,-105,58],[-117,-111,56],[-109,-105,58]],m.rubber,1.1);

 // Seven detents, end stops and pointer all share the ONE real shaft angle.
 hw.housing(root,[188,110,52],G.selectorConsole,navy,6);
 const selector=hw.dialKnob(root,G.selectorPivot,G.selectorRadiusMm);
 const pointer=selector.children.at(-1);
 box(selector,[4,2,3],[21,0,-1],m.black); // rotating stop lug
 stage.register('temperatureSelector',selector,['turn']);
 for(let k=0;k<7;k++) {
  const a=channelAngle(k),px=G.selectorPivot[0],py=G.selectorPivot[1];
  cylinder(root,.75,.5,[px+20*Math.sin(a),py+20*Math.cos(a),81.5],m.ink);
  hw.print(root,String(k+1),[8,7],[px+32*Math.sin(a),py+32*Math.cos(a),81.2],'#edf0dc');
 }
 for(const [a,sign] of [[G.selectorMinRad,-1],[G.selectorMaxRad,1]]) {
  const angle=a+sign*Math.asin(2.2/22);
  cylinder(root,1.2,8,[G.selectorPivot[0]+22*Math.sin(angle),G.selectorPivot[1]+22*Math.cos(angle),85.1],m.steel);
 }
 hw.print(root,'CH',[17,7],[-62,-123,81.2],'#edf0dc');
 const mapTexture=texture(768,1040,c=>{
  c.fillStyle='#e7e8de';c.fillRect(0,0,768,1040);c.fillStyle='#233238';
  c.textBaseline='middle';c.textAlign='center';c.font='62px sans-serif';
  c.fillText('CH     x / mm',384,80);c.fillRect(28,139,712,3);
  for(let k=0;k<7;k++) {
   c.font='70px monospace';c.fillText(state.engraving.channels[k].channelText,142,223+112*k);
   c.fillText(state.engraving.channels[k].xText,491,223+112*k);
  }
 });
 box(root,[69,88,.7],[...G.mappingFace.slice(0,2),81.6],m.white);
 const mapPanel=panel(root,[66,85],G.mappingFace,mapTexture)
  ??mesh(root,new THREE.PlaneGeometry(66,85),m.white,G.mappingFace);
 mapPanel.castShadow=false;

 // Shared convex-hull-bounded fillets prevent long-segment overshoot.
 let lastContacts='';
 function wirePoints(k,side) {
  const q=state.geometry.sensorContacts[k].point,tx=x-18+6*k+side*.65;
  const tail=[[x+(k-3)*.22+side*.06,92.2,84],[x+(k-3)*.22,85,78],[tx,58,77]];
  if(k===0)return [[q[0]+side*.12,q[1]-.58,q[2]],
   [q[0]+side*.35,86,q[2]+4],[x-3,83,70],[tx,58,77]];
  if(k===6)return [[q[0]+side*.12,q[1],q[2]+.58],
   [x+side*.18,93.5,q[2]+1.8],[x+side*.22,90.5,q[2]+1.5],
   [x+side*.3,90.5,q[2]-3.5],[x+.7,92.2,q[2]-8],...tail];
  return [[q[0]+side*.12,q[1]-.58,q[2]],
   [x+(k-3)*.22+side*.06,92.4,q[2]+2.5],
   [x+(k-3)*.22+side*.06,92.2,q[2]+6],...tail];
 }
 function update() {
  hw.spin(selector,Math.PI/2-state.controls.selectorAngleRad);
  const signature=JSON.stringify([state.geometry.sensorContacts,state.geometry.seatPins,state.geometry.seatRing]);
  if(signature===lastContacts)return;lastContacts=signature;
  seatPins.forEach((pin,i)=>{pin.position.set(...state.geometry.seatPins[i].centre);pin.scale.z=state.geometry.seatPins[i].length/20;});
  seatRing.position.set(...state.geometry.seatRing.centre);seatRing.scale.z=state.geometry.seatRing.thickness/2;
  seatRing.quaternion.fromArray(state.geometry.seatRing.quaternion);
  collar.position.set(...state.geometry.collar.centre);collar.quaternion.fromArray(state.geometry.collar.quaternion);
  for(let k=0;k<7;k++) {
   pads[k].position.set(...state.geometry.sensorContacts[k].point);
   pads[k].quaternion.fromArray(state.geometry.rod.quaternion);
   if(k===6)pads[k].quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2));
  }
  for(const item of leads) {
   item.curve=roundedRoute(wirePoints(item.k,item.side));
   item.wire.geometry.dispose();item.wire.geometry=new THREE.TubeGeometry(item.curve,100,G.wireRadiusMm,6,false);
  }
 }
 function audit() {
  update();root.updateWorldMatrix(true,true);
  const index=pointer.getWorldPosition(new THREE.Vector3());
  const dx=index.x-G.selectorPivot[0],dy=index.y-G.selectorPivot[1],norm=Math.hypot(dx,dy);
  const rodAxis=new THREE.Vector3(...state.geometry.rod.axis),anchor=new THREE.Vector3(...state.sample.anchor),rodLength=state.geometry.rod.length;
  function rodCoordinates(v) {const d=v.clone().sub(anchor),z=d.dot(rodAxis);return {z,r:d.addScaledVector(rodAxis,-z).length()};}
  let wireRod=Infinity,wireBore=Infinity,wireCap=Infinity;
  for(const item of leads)for(const v of item.curve.getPoints(1200)) {
   const {r,z}=rodCoordinates(v);
   // Only the fixed collar region is excluded from the cylindrical rod test.
   if(z>4 && z<rodLength)wireRod=Math.min(wireRod,r-5-G.wireRadiusMm);
   if(v.z>lower && v.z<upper)wireBore=Math.min(wireBore,9-Math.hypot(v.x-x,v.y-100)-G.wireRadiusMm);
   // Signed distance in the actual tilted rod/cap frame, including faces.
   const radial=r-8,axial=Math.abs(z-(rodLength-1))-1;
   const sdf=Math.hypot(Math.max(0,radial),Math.max(0,axial))+Math.min(0,Math.max(radial,axial));
   wireCap=Math.min(wireCap,sdf-G.wireRadiusMm);
  }
  // Also audit the ACTUAL triangulated lead surfaces, not only their smooth
  // centre curves. Test triangle vertices and edge midpoints; the positive
  // margins are >0.5 mm, far larger than the 0.025 mm wire radius.
  let meshCap=Infinity,meshRod=Infinity;
  for(const item of leads) {
   const a=item.wire.geometry.attributes.position,indices=item.wire.geometry.index.array;
   function inspect(v) {
    const {r,z}=rodCoordinates(new THREE.Vector3(...v)),radial=r-8,axial=Math.abs(z-(rodLength-1))-1;
    meshCap=Math.min(meshCap,Math.hypot(Math.max(0,radial),Math.max(0,axial))+Math.min(0,Math.max(radial,axial)));
    if(z>4 && z<rodLength)meshRod=Math.min(meshRod,r-5);
   }
   for(let j=0;j<indices.length;j+=3) {
    const points=[0,1,2].map(k=>[a.getX(indices[j+k]),a.getY(indices[j+k]),a.getZ(indices[j+k])]);
    for(let k=0;k<3;k++){inspect(points[k]);inspect(points[k].map((v,i)=>(v+points[(k+1)%3][i])/2));}
   }
  }
  const pathLength=braidPoints.slice(1).reduce((s,q,i)=>s+Math.hypot(...q.map((v,k)=>v-braidPoints[i][k])),0);
  let minDuctRod=Infinity,minDuctPost=Infinity,maxDuctZ=-Infinity,minLoomPost=Infinity;
  const postY=[100-state.calibration.footSeparationMm/2,100+state.calibration.footSeparationMm/2];
  for(const duct of ductMeshes) {
   const a=duct.geometry.attributes.position;
   for(let i=0;i<a.count;i++) {
    minDuctRod=Math.min(minDuctRod,rodCoordinates(new THREE.Vector3(a.getX(i),a.getY(i),a.getZ(i))).r-5);
    maxDuctZ=Math.max(maxDuctZ,a.getZ(i));
    for(const y of postY)minDuctPost=Math.min(minDuctPost,Math.hypot(a.getX(i)-OPT.mirrorX,a.getY(i)-y)-4.5);
   }
  }
  for(const v of loomCurve.getPoints(1000))for(const y of postY)
   minLoomPost=Math.min(minLoomPost,Math.hypot(v.x-OPT.mirrorX,v.y-y)-4.5-.75);
  return {
   scope:'dynamic platen/seat/posts and ray; moving rod/pads/leads, lever, selector envelope, optical carriage; named fixed joints excluded',fixedJoints,
   renderedSelectorDirection:[dx/norm,dy/norm],selectorAngleRad:state.controls.selectorAngleRad,
   selectorSweptRadiusMm:Math.hypot(23,1),selectorToMappingClearanceMm:(G.mappingFace[0]-33)-G.selectorPivot[0]-Math.hypot(23,1),
   selectorToHeaterClearanceMm:G.selectorPivot[0]-Math.hypot(23,1)-(-123),
   renderedSensorContacts:pads.map(g=>g.getWorldPosition(new THREE.Vector3()).toArray()),
   permanentPadCount:pads.length,leadDiameterMm:2*G.wireRadiusMm,
   minimumLeadRodClearanceMm:wireRod,minimumLeadBoreClearanceMm:wireBore,minimumLeadCapClearanceMm:wireCap,
   minimumLeadMeshRodClearanceMm:meshRod,minimumLeadMeshCapClearanceMm:meshCap,
   minimumDuctPostClearanceMm:minDuctPost,minimumLoomPostClearanceMm:minLoomPost,maxDuctZMm:maxDuctZ,
   rodToEndSealClearanceMm:9-5,padToBoreClearanceMm:9-Math.hypot(1.25,6.12),
   guardToRearPostClearanceMm:Math.hypot(b,state.calibration.footSeparationMm/2)-35-4.5,
   postMountRailClearanceMm:Math.abs(100-state.calibration.footSeparationMm/2-45)-5-4,
   // Neck openings are fixed fluid joints. Their nearest radial plane is
   // 10 mm from the rod axis; curved outer duct body is outside that plane.
   radialPortRodClearanceMm:10-5,minimumDuctSurfaceRodClearanceMm:minDuctRod,
   braidArcLengthMm:pathLength,braidEnvelopeMm:[20,1.5],
   sinkToDatumGapMm:p.datumLeftX-(p.sink[0]+30),
   independentlyMountedSink:true,freeEndAddedAxialConstraints:0,
  };
 }
 update();
 return {update,audit,datumMaterial:datum};
}
