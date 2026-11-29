// Mechanical dimensions in mm, Z up; hydraulic calculations use SI.
const freeze = o => { if(o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 g:9.80665, rho:998.2,
 headResolutionMm:.1, massResolutionG:.1, timeResolutionS:.01,
 coefficientTolerance:.015,
 gatePitch:.25, carriagePitchMm:25,
 railMinMm:170, railMaxMm:600,
 pumpM3s:100e-6,
 collector:{innerWidth:210,innerDepth:145,wall:3,floorZ:44,rimZ:144},
 layouts:{
  bench:{
   kind:'rectangular', tank:[245,65], innerWidth:100, innerDepth:100,
   areaM2:.01, holeMm:5, nozzle:[311,65,250], headMaxMm:320, // holeMm is legacy nominal; bench uses its actual insert
   base:{size:[1080,520,24],center:[580,15,-12]},
   console:{size:[286,205,80],center:[871,-126,47]},
   screen:[871,-102,88.3], controlsZ:94,
   gate:[350,-40,217], rail:[694,-211,53],
   railY:65, initialHeadMm:280, initialCarriageMm:295
  },
  module:{
   kind:'cylindrical', tank:[330,65], innerRadius:40,
   areaM2:Math.PI*.04**2, holeMm:4, nozzle:[374,65,238], headMaxMm:300,
   base:{size:[940,455,30],center:[650,10,9]},
   console:{size:[402,175,46],center:[702,-123,85]},
   screen:[772,-100,109.3], controlsZ:115,
   gate:[417,-35,206], rail:[458,-83,66],
   railY:65, initialHeadMm:258, initialCarriageMm:290
  }
 }
});
export const layout = variant => G.layouts[variant];
export const holeArea = variant => Math.PI*(layout(variant).holeMm/2000)**2;
export const collectorCapacityM3 = () => G.collector.innerWidth*G.collector.innerDepth*(G.collector.rimZ-G.collector.floorZ)*1e-9;
export const FRONT = freeze({horizontal:13,vertical:24,zoom:.92,target:[585,20,257]});

// The same mechanical dimensions are used by meshes and the clearance audit.
export const MECH = freeze({
 knobRadius:18, knobSweptRadius:Math.hypot(18+.55,.6), knobFront:4.7, knobBack:3.5,
 gateSupportOffsetY:7.5,
 buttonRadius:9.5, bezelInnerRadius:10, bezelOuterRadius:12, buttonStrokeMm:1,
 platformSize:[218,147,3], platformZ:38.5,
 railRadius:5, railZ:{bench:18,module:31},
 loadCellHeight:1, loadCellZ:40.5,
 bearingInnerRadius:5.2, bearingOuterRadius:6, bearingLength:28,
 surfaceThicknessMm:0
});
export const buttonCenters = variant => variant==='module'
 ? [[535,-78],[590,-78],[535,-130],[590,-130],[562,-180]]
 : [-100,-50,0,50,100].map(x=>[layout(variant).console.center[0]+x,-190]);
export const solidBox = (center,size) => ({center:[...center],size:[...size]});
// Signed SAT clearance; inside overlapping boxes its negative is the exact
// minimum separating translation in mm. Outside, it is an axis gap, not a norm.
export function boxClearance(a,b) {
 return Math.max(...a.center.map((x,i)=>Math.abs(x-b.center[i])-(a.size[i]+b.size[i])/2));
}
// Exact continuous translation/size sweep: the upper envelope of six affine
// separating planes attains its minimum at an endpoint or a line intersection.
export function sweptBoxClearance(a0,a1,b0,b1=b0) {
 const lines=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]) {
  const at=p=>sign*(p[0].center[axis]-p[1].center[axis])-(p[0].size[axis]+p[1].size[axis])/2;
  const v0=at([a0,b0]),v1=at([a1,b1]);lines.push([v0,v1-v0]);
 }
 const candidates=[0,1];
 for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++) {
  const den=lines[i][1]-lines[j][1];
  if(Math.abs(den)>1e-14){const u=(lines[j][0]-lines[i][0])/den;if(u>0&&u<1)candidates.push(u);}
 }
 let clearance=Infinity,at=0;
 for(const u of candidates){const c=Math.max(...lines.map(([v,d])=>v+d*u));if(c<clearance){clearance=c;at=u;}}
 return {clearance,at};
}
// Circle/extruded-box clearance for an axis-aligned finite cylinder. The radial
// signed distance is exact, including when the centre is inside the rectangle.
export function cylinderBoxClearance(cylinder,box) {
 const {center,radius,length,axis}=cylinder, cross=[0,1,2].filter(i=>i!==axis);
 const q=cross.map(i=>Math.abs(center[i]-box.center[i])-box.size[i]/2);
 const radial=Math.hypot(Math.max(q[0],0),Math.max(q[1],0))+Math.min(Math.max(...q),0)-radius;
 const axial=Math.abs(center[axis]-box.center[axis])-(length+box.size[axis])/2;
 return Math.max(radial,axial);
}

export function receiverSolids(variant,carriageMm) {
 const L=layout(variant),x=L.nozzle[0]+carriageMm,y=L.railY,C=G.collector;
 const parts={platform:solidBox([x,y,MECH.platformZ],MECH.platformSize),floor:solidBox([x,y,C.floorZ-1.5],[216,151,3])};
 for(const side of [-1,1]) {
  parts['side'+side]=solidBox([x+side*106.5,y,94],[3,145,100]);
  parts['wall'+side]=solidBox([x,y+side*74,94],[216,3,100]);
  parts['rimX'+side]=solidBox([x+side*107.5,y,C.rimZ-2],[5,155,4]);
  parts['rimY'+side]=solidBox([x,y+side*75,C.rimZ-2],[220,5,4]);
 }
 const bottom=MECH.railZ[variant]+MECH.bearingOuterRadius,top=MECH.platformZ-MECH.platformSize[2]/2;
 if(top>bottom)for(const dx of [-65,65])for(const side of [-1,1])
  parts[`support${dx}/${side}`]=solidBox([x+dx,y+side*54,(top+bottom)/2],[16,8,top-bottom]);
 return parts;
}
function fixedSolids(variant) {
 const L=layout(variant),[x,y]=L.tank,floor=L.nozzle[2]-25,top=L.nozzle[2]+L.headMaxMm+18;
 const width=variant==='bench'?108:86;
 const fixed={bed:solidBox(L.base.center,L.base.size),console:solidBox(L.console.center,L.console.size),
  reservoir:solidBox([x,y,(floor+top)/2],[width,width,top-floor]),
  cradle:solidBox([x,y,floor-5],[width+12,width+12,10]),
  backboard:solidBox([L.nozzle[0]+285,166,196],[612,6,236])};
 if(variant==='module')fixed.pedestal=solidBox([x,y,(floor+14)/2],[112,126,floor-34]);
 else for(const dx of [-43,43])for(const dy of [-43,43])fixed[`leg${dx}/${dy}`]=solidBox([x+dx,y+dy,(floor-10)/2],[10,10,floor-10]);
 for(const d of [10,560])fixed['boardPost'+d]=solidBox([L.nozzle[0]+d,170,40],[9,15,80]);
 for(const d of [60,710])fixed['railStop'+d]=solidBox([L.nozzle[0]+d,y,MECH.railZ[variant]/2],[15,145,MECH.railZ[variant]]);
 return fixed;
}

// Real contacts inside bolted subassemblies are not pair-tested as collisions.
// Hollow guide interfaces are instead tested against their actual bore radii.
// Boxes are exact for the receiver and blade; rounded housings and rotating
// knurling use enclosing profiles, giving conservative clearance guarantees.
export function createClearanceTracker(variant,diameterMm=layout(variant).holeMm) {
 const L=layout(variant),C=G.collector,M=MECH,fixed=fixedSolids(variant),d=diameterMm;
 const report={max_recorded_penetration:0,penetration_units:'mm',motion_sweeps:0,level_samples:0,
  current_clearance_mm:{},minimum_recorded_clearance_mm:{},worst_penetration:null,
  geometry_method:'continuous box SAT; exact cylinder/box radial distance; hollow-guide and liquid-boundary constraints'};
 let previous=null;
 function record(name,current,minimum=current,witness=null) {
  if(!Number.isFinite(current)||!Number.isFinite(minimum))throw Error('Non-finite geometric clearance: '+name);
  report.current_clearance_mm[name]=current;
  report.minimum_recorded_clearance_mm[name]=Math.min(report.minimum_recorded_clearance_mm[name]??Infinity,minimum);
  const penetration=Math.max(0,-minimum);
  if(penetration>report.max_recorded_penetration) {
   report.max_recorded_penetration=penetration;
   report.worst_penetration={pair:name,penetration_mm:penetration,...witness};
  }
 }
 const knob=(p)=>({center:[p[0],p[1]+(M.knobBack-M.knobFront)/2,p[2]],axis:1,radius:M.knobSweptRadius,length:M.knobFront+M.knobBack});
 function recordMotion(s) {
  const to={carriageMm:s.carriageMm,gate:s.gate},from=previous??to;
  if(previous&&(to.carriageMm!==from.carriageMm||to.gate!==from.gate))report.motion_sweeps++;
  const before=receiverSolids(variant,from.carriageMm),after=receiverSolids(variant,to.carriageMm);
  const blade=g=>solidBox([L.nozzle[0]+(variant==='bench'?-3:.7),L.nozzle[1],L.nozzle[2]+4.5+g*d],[1.2,d+5,d+9]);
  before.blade=blade(from.gate);after.blade=blade(to.gate);
  const flange=variant==='bench'?solidBox([L.nozzle[0]-1.4,L.nozzle[1],L.nozzle[2]],[1.8,24,24]):solidBox([L.nozzle[0]-5,L.nozzle[1],L.nozzle[2]],[10,24,24]);
  const valveBack=variant==='bench'?{valveBack:solidBox([L.nozzle[0]-7.85,L.nozzle[1],L.nozzle[2]],[8.3,24,24])}:{};
  for(const [part,a1] of Object.entries(after))for(const [obstacle,b] of Object.entries({...fixed,flange,...valveBack})) {
   const a0=before[part],sweep=sweptBoxClearance(a0,a1,b);
   record(`${part}/${obstacle}`,boxClearance(a1,b),sweep.clearance,{from,to,fraction:sweep.at,action_index:s.action_index});
  }
  // Rail/receiver cross-section is fixed during the X-only carriage motion.
  // The closest axial point (possibly inside a long move) is checked as well.
  for(const side of [-1,1]) {
   const rail={center:[L.nozzle[0]+385,L.railY+side*54,M.railZ[variant]],axis:0,radius:M.railRadius,length:666};
   for(const [part,a1] of Object.entries(after))if(part!=='blade') {
    const a0=before[part],dx=a1.center[0]-a0.center[0];
    const u=dx?Math.max(0,Math.min(1,(rail.center[0]-a0.center[0])/dx)):0;
    const middle=solidBox(a0.center.map((v,i)=>v+(a1.center[i]-v)*u),a0.size);
    const cur=cylinderBoxClearance(rail,a1);
    record(`${part}/rail${side}`,cur,Math.min(cur,cylinderBoxClearance(rail,a0),cylinderBoxClearance(rail,middle)),{from,to,fraction:u});
   }
  }
  // Sleeve bores follow the rods, but their exterior must clear the bed and
  // fixed end stops over the entire carriage stroke (not just its endpoints).
  for(const dx of [-65,65])for(const side of [-1,1]) {
   const make=carriage=>({center:[L.nozzle[0]+carriage+dx,L.railY+side*54,M.railZ[variant]],axis:0,radius:M.bearingOuterRadius,length:M.bearingLength});
   const c0=make(from.carriageMm),c1=make(to.carriageMm);
   for(const [name,b] of Object.entries(fixed)) {
    const move=c1.center[0]-c0.center[0];
    const u=move?Math.max(0,Math.min(1,(b.center[0]-c0.center[0])/move)):0;
    const middle=make(from.carriageMm+(to.carriageMm-from.carriageMm)*u);
    const current=cylinderBoxClearance(c1,b);
    record(`bearing${dx}/${side}/${name}`,current,Math.min(current,cylinderBoxClearance(c0,b),cylinderBoxClearance(middle,b)),{from,to,fraction:u});
   }
  }
  record('bearing/railBore',M.bearingInnerRadius-M.railRadius);
  record('bearing/platformUnderside',M.platformZ-M.platformSize[2]/2-M.railZ[variant]-M.bearingOuterRadius);
  record('loadCell/platform',M.loadCellZ-M.loadCellHeight/2-M.platformZ-M.platformSize[2]/2);
  record('loadCell/receiverFloor',C.floorZ-3-M.loadCellZ-M.loadCellHeight/2);
  for(const [id,p] of [['gateWheel',L.gate],['carriageWheel',L.rail]]) {
   const k=knob(p);
   for(const [name,b] of Object.entries(fixed))record(`${id}/${name}`,cylinderBoxClearance(k,b));
  }
  const bracket=solidBox([L.gate[0],L.gate[1]+M.gateSupportOffsetY,L.gate[2]-16],[6,6,35]);
  const tag=solidBox([L.gate[0],L.gate[1]+1,L.gate[2]-32],[108,2,24]);
  record('gateWheel/fixedBracket',cylinderBoxClearance(knob(L.gate),bracket));
  record('gateWheel/labelPlate',cylinderBoxClearance(knob(L.gate),tag));
  record('gate/lowerStop',to.gate*d,Math.min(from.gate,to.gate)*d);
  record('gate/upperStop',(1-to.gate)*d,(1-Math.max(from.gate,to.gate))*d);
  record('receiver/leftStop',to.carriageMm-G.railMinMm,Math.min(from.carriageMm,to.carriageMm)-G.railMinMm);
  record('receiver/rightStop',G.railMaxMm-to.carriageMm,G.railMaxMm-Math.max(from.carriageMm,to.carriageMm));
  previous=to;
 }
 function recordButton(id,strokeMm=0) {
  const ids=['pump','timer','reset','tare','empty'],index=ids.indexOf(id);
  if(index<0)throw Error('Unknown geometric button');
  const [x,y]=buttonCenters(variant)[index],z=L.screen[2],bottom=z+1.5-strokeMm;
  // Coaxial cap and annular bezel, with a finite 1 mm axial stroke.
  const axial=bottom-(z+2);
  const radial=M.bezelInnerRadius>0?M.bezelInnerRadius-M.buttonRadius:-(M.bezelOuterRadius+M.buttonRadius);
  record(`${id}/bezel`,Math.max(axial,radial),undefined,{stroke_mm:strokeMm});
  record(`${id}/panel`,bottom-(z-.3));
  const cap=solidBox([x,y,z+4-strokeMm],[2*M.buttonRadius,2*M.buttonRadius,5]);
  const display=solidBox([L.screen[0],L.screen[1],z+1],[(variant==='module'?236:248)+8,110,3]);
  record(`${id}/displayBezel`,boxClearance(cap,display));
  record(`${id}/strokeStop`,M.buttonStrokeMm-strokeMm);
 }
 function recordLevels(s) {
  const head=s.headM*1000,depth=s.catchM3/(C.innerWidth*C.innerDepth*1e-9);
  const skin=M.surfaceThicknessMm/2;
  report.level_samples++;
  record('sourceLevel/zeroStop',head);
  record('sourceLevel/overflowStop',L.headMaxMm-head);
  record('sourceLevel/rimUnderside',L.headMaxMm+15.5-head-skin);
  record('receiverLevel/floor',depth);
  record('receiverLevel/rim',C.rimZ-C.floorZ-depth-(depth>.02?skin:0),undefined,{head_mm:head,receiver_depth_mm:depth,time_s:s.t});
 }
 for(const id of ['pump','timer','reset','tare','empty'])recordButton(id);
 return {report,recordMotion,recordLevels,recordButton};
}
