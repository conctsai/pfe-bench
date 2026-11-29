import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,chamberVolumeL,clearanceReport,sweptTriangleGap,sweptPairGap} from './geometry.js';

// Inspect actual world-space BufferGeometry, not a hand-entered zero or only
// current endpoint AABBs. Continuous radial/axial envelopes include every turn,
// every knurl corner, both end stops and the entire press/return stroke.
export function measureMechanicalSweeps(root,groups,contracts=[]) {
 root.updateWorldMatrix(true,true);
 const moving=new Set(),sweeps=[],cache=new Map();
 function verts(mesh) {
  if(cache.has(mesh))return cache.get(mesh);
  const a=mesh.geometry.attributes.position,v=new THREE.Vector3(),out=[];
  for(let i=0;i<a.count;i++) { v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);out.push(v.toArray()); }
  cache.set(mesh,out);return out;
 }
 function bounds(points) {
  return {min:[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))};
 }
 for(const g of groups) {
  const pivot=g.object.getWorldPosition(new THREE.Vector3());
  g.object.traverse(o=>{
   if(!o.isMesh)return;moving.add(o);
   const points=verts(o),b=bounds(points);
   sweeps.push({id:g.id,part:o.geometry.type,x:pivot.x,y:pivot.y,
    radius:Math.max(...points.map(p=>Math.hypot(p[0]-pivot.x,p[1]-pivot.y))),
    zMin:b.min[2]-(g.kind==='plunger'?Math.max(...g.travel):0)+(g.kind==='linear'?Math.min(...g.travel):0),
    zMax:b.max[2]-(g.kind==='plunger'?Math.min(...g.travel):0)+(g.kind==='linear'?Math.max(...g.travel):0)});
  });
 }
 const fixed=[];
 root.traverse(mesh=>{
  if(!mesh.isMesh||moving.has(mesh))return;
  for(let p=mesh;p;p=p.parent)if(!p.visible||p.userData.ignoreRay)return;
  const points=verts(mesh),b=bounds(points);
  fixed.push({mesh,points,b,triangles:null,name:mesh.geometry.type+' @ '+b.min.map((v,i)=>((v+b.max[i])/2).toFixed(1)).join(',')});
 });
 function triangles(rec) {
  if(rec.triangles)return rec.triangles;
  const index=rec.mesh.geometry.index, n=index?index.count:rec.points.length,out=[];
  for(let i=0;i<n;i+=3)out.push([0,1,2].map(j=>rec.points[index?index.getX(i+j):i+j]));
  return rec.triangles=out;
 }
 let minGap=Infinity,limitingPair=null,triangleTests=0,containmentTests=0;
 function record(gap,pair) { if(gap<minGap) { minGap=gap;limitingPair=pair; } }
 for(const a of sweeps)for(const rec of fixed) {
  const b=rec.b;
  const boxGap=Math.max(b.min[0]-a.x-a.radius,a.x-a.radius-b.max[0],b.min[1]-a.y-a.radius,a.y-a.radius-b.max[1],b.min[2]-a.zMax,a.zMin-b.max[2]);
  if(boxGap>0) { record(boxGap,a.id+' / '+rec.name+' (separating bound)');continue; }
  const tris=triangles(rec);
  for(const tri of tris) { record(sweptTriangleGap(a,tri),a.id+' / '+rec.name);triangleTests++; }
  // Also catch a moving solid completely buried inside a closed fixed mesh:
  // absence of surface crossings alone is not sufficient to prove clearance.
  const center=new THREE.Vector3(a.x,a.y,(a.zMin+a.zMax)/2);
  if(rec.mesh.geometry.type!=='PlaneGeometry' && [0,1,2].every(i=>center.getComponent(i)>b.min[i]&&center.getComponent(i)<b.max[i])) {
   const ray=new THREE.Ray(center,new THREE.Vector3(.817,.331,.472).normalize()),hits=[];
   let depth=Infinity;containmentTests++;
   for(const points of tris) {
    const [u,v,w]=points.map(p=>new THREE.Vector3(...p)),p=new THREE.Vector3();
    if(ray.intersectTriangle(u,v,w,false,p)) { const d=p.distanceTo(center);if(d>1e-8)hits.push(d); }
    new THREE.Triangle(u,v,w).closestPointToPoint(center,p);depth=Math.min(depth,p.distanceTo(center));
   }
   hits.sort((a,b)=>a-b);
   const unique=hits.filter((d,i)=>!i||d-hits[i-1]>1e-7);
   if(unique.length%2)record(-depth,a.id+' contained in '+rec.name);
  }
 }
 for(let i=0;i<sweeps.length;i++)for(let j=i+1;j<sweeps.length;j++)
  if(sweeps[i].id!==sweeps[j].id)record(sweptPairGap(sweeps[i],sweeps[j]),sweeps[i].id+' / '+sweeps[j].id);
 let geometryError=0;
 const contractChecks=[];
 for(const c of contracts) {
  const points=verts(c.mesh),b=bounds(points),actualCenter=b.min.map((v,i)=>(v+b.max[i])/2);
  let error=Math.hypot(...actualCenter.map((v,i)=>v-c.center[i]));
  if(c.height!==undefined)error=Math.max(error,Math.abs(b.max[2]-b.min[2]-c.height));
  if(c.size)error=Math.max(error,...c.size.map((v,i)=>Math.abs(b.max[i]-b.min[i]-v)));
  const radii=points.map(p=>Math.hypot(p[0]-c.center[0],p[1]-c.center[1]));
  if(c.radius!==undefined)error=Math.max(error,Math.abs(Math.max(...radii)-c.radius));
  if(c.boreRadius!==undefined)error=Math.max(error,Math.abs(Math.min(...radii)-c.boreRadius));
  geometryError=Math.max(geometryError,error);contractChecks.push({kind:c.kind,center:c.center,error_mm:error});
 }
 for(const g of groups) {
  const p=g.object.getWorldPosition(new THREE.Vector3());
  geometryError=Math.max(geometryError,p.distanceTo(new THREE.Vector3(...g.center)));
 }
 const penetration=Math.max(0,-minGap);
 return {
  max_recorded_penetration:penetration,penetration_units:'mm',
  minimum_signed_clearance_mm:minGap,limiting_pair:limitingPair,
  mesh_geometry_error_mm:geometryError,mesh_contracts:contractChecks,
  moving_meshes:sweeps.length,fixed_meshes:fixed.length,triangle_tests:triangleTests,containment_tests:containmentTests,
  certified_travel:groups.map(g=>({id:g.id,kind:g.kind,range:[...g.travel],units:g.kind==='rotary'?'turn':'mm'})),
  overlap_method:'continuous swept-cylinder / clipped mesh triangles; conservative signed-overlap bound; closed-solid containment',
  penetration_limit_mm:G.mechanics.penetrationLimitMm,
  release_gate_pass:penetration<G.mechanics.penetrationLimitMm && geometryError<G.mechanics.penetrationLimitMm
 };
}
export {meterView,valveView,chamberView,inletView} from './geometry.js';

export function makeRenderer(canvas,state,renderSize,read) {
 const s=createStage(canvas,{renderSize}), h=hardware(s);
 const {root,box,cylinder,ring,panel,texture,materials:m}=s, l=layoutFor(state.variant), c=l.chamber;
 const module=state.variant==='module';
 const teal=s.mat(module?'#235957':'#224357',.45,.38), ivory=s.mat('#dedfce',.12,.59);
 const brass=s.mat('#c7a560',.72,.3), green=s.mat('#318575',.2,.45), amber=s.mat('#ba7936',.3,.38);
 const red=s.mat('#983d30',.2,.5), dark=s.mat('#344047',.5,.45);
 const label=(text,size,pos,color='#20323b',axis='z')=>h.print(root,text,size,pos,color,axis);
 const displays=[], mechanicalGroups=[], meshContracts=[];
 function contract(mesh,spec) { meshContracts.push({mesh,...spec}); return mesh; }
 function boredBox(size,pos,boreRadius,material) {
  const [w,d,height]=size,shape=new THREE.Shape();
  shape.moveTo(-w/2,-d/2);shape.lineTo(w/2,-d/2);shape.lineTo(w/2,d/2);shape.lineTo(-w/2,d/2);shape.closePath();
  const hole=new THREE.Path();hole.absarc(0,0,boreRadius,0,Math.PI*2,true);shape.holes.push(hole);
  const g=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:64});g.translate(0,0,-height/2);
  return contract(s.mesh(root,g,material,pos),{kind:'bored-box',center:pos,size,boreRadius});
 }
 function face(size,pos,draw,axis='z') {
  const t=texture(1320,Math.round(1320*size[1]/size[0]),draw);
  const p=panel(root,size,pos,t,axis); if(p) p.castShadow=false;
  return t;
 }
 // Bench = independent tall chamber and pump. Module = horizontal vessel on
 // one teal low-profile chassis. Both retain full mechanical millimetres.
 if(module) h.housing(root,l.deck.size,l.deck.center,teal,13);
 else box(root,l.deck.size,l.deck.center,m.bench);
 if(!module) for(const x of [l.deck.center[0]-l.deck.size[0]/2+35,l.deck.center[0]+l.deck.size[0]/2-35])
  for(const y of [-l.deck.size[1]/2+35,l.deck.size[1]/2-35]) cylinder(root,16,12,[x,y,-30],m.rubber);
 const deckTop=l.deck.center[2]+l.deck.size[2]/2;
 // Fill the small mounting gap below the controller's stock rubber feet.
 const footGap=l.console.center[2]-l.console.size[2]/2-6-deckTop;
 if(footGap>0) for(const dx of [-l.console.size[0]/2+12,l.console.size[0]/2-12])
  for(const dy of [-l.console.size[1]/2+12,l.console.size[1]/2-12])
   cylinder(root,7,footGap,[l.console.center[0]+dx,l.console.center[1]+dy,deckTop+footGap/2],m.rubber);
 label(module?'VPS-34 / MODULE   •   COMPACT VACUUM STATION':'VPS-34 / BENCH   •   VACUUM ACQUISITION',
  [480,15],[600,-l.deck.size[1]/2-1.4,module?27:-11],module?'#dceae2':'#253740','y');

 // Chamber shell and bolted end flanges. The steel skin encloses the engraved
 // internal dimensions; external dimensions add actual wall thickness.
 ring(root,c.innerRadius,c.innerRadius+c.wall,c.length,c.center,m.metal,c.axis);
 for(const sign of [-1,1]) {
  const p=[...c.center],idx=c.axis==='x'?0:2; p[idx]+=sign*(c.length/2+6);
  cylinder(root,c.flangeRadius,12,p,m.steel,c.axis);
  const seal=[...p]; seal[idx]-=sign*6.1;
  cylinder(root,c.flangeRadius-3,2,seal,m.black,c.axis);
  for(let i=0;i<12;i++) {
   const a=i*Math.PI/6, b=[...p]; b[idx]+=sign*6.8;
   if(c.axis==='z') { b[0]+=(c.flangeRadius-11)*Math.cos(a); b[1]+=(c.flangeRadius-11)*Math.sin(a); }
   else { b[1]+=(c.flangeRadius-10)*Math.cos(a); b[2]+=(c.flangeRadius-10)*Math.sin(a); }
   s.bolt(root,b,4,c.axis);
  }
 }
 if(module) {
  for(const x of [290,446]) {
   box(root,[24,174,12],[x,78,67],m.black);
   for(const y of [12,144]) box(root,[20,18,72],[x,y,108],teal);
   ring(root,c.innerRadius+c.wall+.3,c.innerRadius+c.wall+5,16,[x,78,185],dark,'x');
  }
 } else {
  for(const x of [292,428]) for(const y of [47,163]) cylinder(root,9,50,[x,y,25],m.black);
  box(root,[240,216,12],[360,105,47],teal);
 }
 // Tangential engraved plate, a real opaque surface rather than an overlay.
 const p=l.plate.center;
 box(root,[l.plate.size[0]+8,4,l.plate.size[1]+8],[p[0],p[1]+2,p[2]],dark);
 face(l.plate.size,[p[0],p[1]-.3,p[2]],ctx=>{
  const w=ctx.canvas.width,ht=ctx.canvas.height;
  ctx.fillStyle='#e0ddc6';ctx.fillRect(0,0,w,ht);ctx.fillStyle='#253741';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`600 ${ht*.115}px sans-serif`;ctx.fillText(`VPS-34   /   ${state.variant.toUpperCase()}`,w/2,ht*.115);
  ctx.font=`600 ${ht*.21}px monospace`;ctx.fillText(`V = ${chamberVolumeL(state.variant).toFixed(3)} L`,w/2,ht*.345);
  ctx.font=`600 ${ht*.14}px monospace`;ctx.fillText('MARK  P* = 12.000 Pa',w/2,ht*.58);
  ctx.font=`${ht*.085}px sans-serif`;ctx.fillText('S PLATEAU  1–100 Pa  •  V includes ports',w/2,ht*.77);
  ctx.fillText('FULL GATE / INLET CLOSED',w/2,ht*.915);
 },'y');

 const [vx,vy,vz]=l.valveBody;
 const start=c.center[0]+(c.axis==='x'?c.length/2+12:c.innerRadius+c.wall);
 const end=l.pump.center[0]-53;
 for(const [a,b] of [[start,vx-38],[vx+38,end]]) {
  cylinder(root,16,b-a,[(a+b)/2,vy,vz],m.steel,'x');
  for(const x of [a+5,b-5]) cylinder(root,27,7,[x,vy,vz],m.metal,'x');
 }
 for(let i=0;i<10;i++) cylinder(root,19,2.4,[vx+68+i*6,vy,vz],m.metal,'x');
 // The line's calibrated restriction is inside this replaceable cartridge;
 // conductance is not spuriously inferred from the full-bore outer bellows.
 cylinder(root,24,28,[vx+150,vy,vz],brass,'x');
 for(const dx of [-13,13]) cylinder(root,27,3,[vx+150+dx,vy,vz],m.metal,'x');
 box(root,[51,25,2],[vx+150,vy,vz+25],ivory);
 label('C-LINE',[45,10],[vx+150,vy,vz+26.1]);
 const vm=G.mechanics.valve;
 boredBox([76,72,80],l.valveBody,vm.boreRadius,m.metal);
 boredBox([92,86,6],[vx,vy,vz+41],vm.boreRadius,teal);
 const gate=h.dialKnob(root,l.controls.valve,vm.knobRadius);
 const shaft=cylinder(gate,vm.shaftRadius,vm.shaftLength,[0,0,vm.shaftOffsetZ],brass);
 contract(shaft,{kind:'cylinder',center:[vx,vy,l.controls.valve[2]+vm.shaftOffsetZ],radius:vm.shaftRadius,height:vm.shaftLength});
 contract(gate.children[0],{kind:'cylinder',center:l.controls.valve,radius:vm.knobRadius,height:7});
 mechanicalGroups.push({id:'valve',object:gate,center:l.controls.valve,kind:'rotary',travel:G.mechanics.turns});
 s.register('valve',gate,['turn']);
 label('V1  ISOLATION',[87,11],[vx,vy-30,vz+44.3],'#e4eddd');
 label('4 rev  =  OPEN',[96,10],[vx,vy+34,vz+44.3],'#e4eddd');

 const [ix,iy,iz]=l.controls.inlet, im=G.mechanics.inlet;
 boredBox([60,67,16],[ix,iy,iz-14],im.boreRadius,teal);
 const supportHeight=iz-22-deckTop;
 cylinder(root,7,supportHeight,[ix,iy-20,deckTop+supportHeight/2],m.metal);
 box(root,[26,26,4],[ix,iy-20,deckTop+2],m.black);
 contract(ring(root,im.boreRadius,im.housingRadius,25,[ix,iy,iz-23],brass,'z'),
  {kind:'ring',center:[ix,iy,iz-23],radius:im.housingRadius,boreRadius:im.boreRadius,height:25});
 const inlet=h.dialKnob(root,l.controls.inlet,im.knobRadius);
 contract(cylinder(inlet,im.shaftRadius,im.shaftLength,[0,0,im.shaftOffsetZ],brass),
  {kind:'cylinder',center:[ix,iy,iz+im.shaftOffsetZ],radius:im.shaftRadius,height:im.shaftLength});
 contract(inlet.children[0],{kind:'cylinder',center:l.controls.inlet,radius:im.knobRadius,height:7});
 mechanicalGroups.push({id:'inlet',object:inlet,center:l.controls.inlet,kind:'rotary',travel:G.mechanics.turns});
 s.register('inlet',inlet,['turn']);
 label('INLET  V2',[57,9],[ix,iy-27,iz-5.7],'#e4eddd');
 label('4 rev = 100%',[56,8],[ix,iy+27,iz-5.7],'#e4eddd');
 h.cable(root,[[ix,iy,iz-32],[ix+12,iy+27,iz-36],[c.center[0]-48,c.center[1]-c.innerRadius-5,iz-28],
  [c.center[0]-32,c.center[1]-c.innerRadius+2,iz-19]],brass,5);

 // Dry-pump motor, fins, exhaust and connected foreline.
 const [px,py,pz]=l.pump.center;
 box(root,[l.pump.size[0],l.pump.size[1],16],[px,py,module?65:12],m.black);
 const pumpBaseTop=(module?65:12)+8, mountHeight=pz-41-pumpBaseTop;
 if(mountHeight>0) box(root,[60,92,mountHeight],[px-48,py,pumpBaseTop+mountHeight/2],dark);
 box(root,[76,122,82],[px-48,py,pz],teal);
 cylinder(root,40,146,[px+29,py+20,pz+29],teal,'y');
 for(let j=0;j<10;j++) cylinder(root,43,3,[px+29,py-43+j*14,pz+29],dark,'y');
 cylinder(root,46,10,[px+29,py-58,pz+29],m.black,'y');
 cylinder(root,16,vz-(pz+40),[end,vy,(vz+pz+40)/2],m.steel);
 cylinder(root,11,40,[px-48,py+42,pz+55],brass);
 label('P1  DRY PUMP',[119,13],[px,py-75,pz+3],'#deebe8','y');
 label('PLATEAU  1–100 Pa',[164,11],[px,py+98,module?76:23]);
 const gh=l.gaugeHead, chamberTop=c.center[2]+(c.axis==='z'?c.length/2+12:c.innerRadius+c.wall);
 cylinder(root,12,gh[2]-chamberTop,[gh[0],gh[1],(chamberTop+gh[2])/2],m.steel);
 cylinder(root,29,42,gh,m.metal);cylinder(root,30,6,[gh[0],gh[1],gh[2]+23],m.black);
 label('CDG 100 Pa',[58,9],[gh[0],gh[1],gh[2]+26.2],'#e6eeee');
 // Route the sensor cable behind the full valve sweep and around the motor,
 // rather than across the rotating handwheel/shaft envelope.
 h.cable(root,[[gh[0]+23,gh[1],gh[2]+10],[gh[0]+75,gh[1]+100,gh[2]-10],
  [gh[0]+130,gh[1]+140,110],[px+95,gh[1]+140,100],
  [px+95,-40,100],[l.console.center[0]+l.console.size[0]/2,-90,100]],m.rubber,3);

 // Controller uses native top-face primitives; every control is its actual
 // raised solid surface, with no invisible click target or printed proxy.
 h.housing(root,l.console.size,l.console.center,teal,8);
 box(root,[l.console.size[0]-6,l.console.size[1]-6,2],[l.console.center[0],l.console.center[1],l.console.top],ivory);
 label('ABSOLUTE PRESSURE / TIME',[l.console.size[0]-32,10],
  [l.console.center[0],l.console.center[1]+l.console.size[1]/2-13,l.console.top+1.2]);
 box(root,[l.screen.size[0]+8,l.screen.size[1]+8,4],[l.screen.center[0],l.screen.center[1],l.screen.center[2]-2.5],m.black);
 const lcd=face(l.screen.size,l.screen.center,()=>{});
 function drawLCD(ctx,r) {
  const w=ctx.canvas.width,ht=ctx.canvas.height, sx=w/1320,sy=ht/448;
  ctx.save();ctx.scale(sx,sy);ctx.fillStyle='#102d34';ctx.fillRect(0,0,1320,448);
  ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle='#91c2c5';ctx.font='23px sans-serif';
  ctx.fillText('CDG • ABSOLUTE PRESSURE',26,30);ctx.fillText(state.variant.toUpperCase()+' / VPS-34',941,30);
  ctx.fillStyle='#e0f8d6';ctx.font='bold 94px monospace';ctx.fillText(r.pressureText,27,120,570);
  ctx.font='30px sans-serif';ctx.fillText('Pa',565,131);
  ctx.font='42px monospace';ctx.fillStyle='#c9e9e2';ctx.fillText('t '+r.timeText+' s',28,213,609);
  ctx.font='25px monospace';ctx.fillText('PUMP '+(r.pump?'ON ':'OFF')+'   GATE '+r.valvePct.toFixed(1)+'%',28,290);
  ctx.fillText('INLET '+r.inletPct.toFixed(1)+'%',28,337);
  ctx.fillStyle='#d5aa64';ctx.fillRect(0,385,1320,63);ctx.fillStyle='#182f32';ctx.font='25px monospace';
  ctx.fillText(`MARK ${r.markedPa.toFixed(3)} Pa  |  τ ${r.gaugeTauS.toFixed(2)} s  |  RES 0.001 Pa / 0.01 s`,23,417,1274);
  ctx.restore();
 }
 if(lcd) displays.push({tex:lcd,draw:drawLCD,last:''});
 const buttons={};
 for(const [id,text,color] of [['pump','PUMP ON / OFF',green],['zero','CLOCK ZERO',amber]]) {
  const q=l.controls[id],bm=G.mechanics.button, bezelCenter=[q[0],q[1],q[2]+bm.bezelOffsetZ];
  contract(ring(root,bm.bezelInner,bm.bezelOuter,bm.bezelHeight,bezelCenter,m.metal,'z'),
   {kind:'ring',center:bezelCenter,radius:bm.bezelOuter,boreRadius:bm.bezelInner,height:bm.bezelHeight});
  const b=contract(cylinder(root,bm.radius,bm.height,q,color),{kind:'cylinder',center:q,radius:bm.radius,height:bm.height});
  mechanicalGroups.push({id,object:b,center:q,kind:'plunger',travel:[0,bm.strokeMm]});
  s.register(id,b,['press']);buttons[id]=b;
  label(text,[94,9],[q[0],q[1]-17,l.console.top+1.3]);
 }
 function update() {
  const r=read();h.spin(gate,-2*Math.PI*state.winding.valve);h.spin(inlet,-2*Math.PI*state.winding.inlet);
  buttons.pump.material=r.pump?green:red;
  for(const d of displays) { const key=JSON.stringify(r);if(key===d.last)continue;d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key; }
 }
 let certificate=null,recordedPenetration=0;
 function physicsReport() {
  // These meshes have fixed mounting datums. Rotation/press paths lie inside
  // the certified continuous envelope, so no camera frame can miss a collision.
  certificate??=measureMechanicalSweeps(root,mechanicalGroups,meshContracts);
  recordedPenetration=Math.max(recordedPenetration,certificate.max_recorded_penetration);
  const motion=state.mechanicalMotion, actualRanges={};
  for(const g of mechanicalGroups) {
   const values=g.kind==='rotary'?[motion.initialTurns[g.id]]:[0];
   for(const e of motion.events.filter(e=>e.id===g.id))
    values.push(...(e.kind==='turn'?[e.fromTurns,e.toTurns]:e.pathMm));
   actualRanges[g.id]=[Math.min(...values),Math.max(...values)];
  }
  const within=mechanicalGroups.every(g=>actualRanges[g.id][0]>=g.travel[0]&&actualRanges[g.id][1]<=g.travel[1]);
  return {variant:state.variant,units:'mm, L, Pa, s, L/s',volumeL:chamberVolumeL(state.variant),
   clearances:clearanceReport(state.variant),valveTravelTurns:[0,4],inletTravelTurns:[0,4],
   pressureRangePa:[0,G.pressureMaxPa],gaugeTauS:l.gaugeTauS,
   ...certificate,max_recorded_penetration:recordedPenetration,
   actual_motion_events:motion.events.length,actual_motion_ranges:actualRanges,
   actual_paths_within_certificate:within,release_gate_pass:certificate.release_gate_pass&&within};
 }
 return {
  render(view){update();s.render(view);},hit:s.hit,focus:s.focus,controlPoint:s.controlPoint,destroy:s.destroy,
  physicsReport,audit:physicsReport
 };
}
