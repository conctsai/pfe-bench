import {G,MECH,solidBox,boxClearance,sweptBoxClearance,cylinderBoxClearance,receiverSolids} from './geometry.js';
import {AP,plateExitX,plateY,gaugeY,gaugeTrackY,tipX} from './aperture.js';
const B=solidBox;
// Dimensions mirror the actual rigid fixture bodies. Hollow guide contacts and
// the sphere/bore are audited separately, not treated as filled solid boxes.
export function apertureMovingBodies(s,L=G.layouts.bench) {
 const x=plateExitX(s,L),y=plateY(s,L),gy=gaugeY(s),baseY=gaugeTrackY(s);
 const armStart=tipX(s,L)+AP.fineStemLengthMm,armEnd=L.nozzle[0]+42.5;
 const zOffset=s.spanMm/2-AP.tipRadiusMm;
 return {
  upperArm:{box:B([(armStart+armEnd)/2,gy+1.05,250+zOffset],[armEnd-armStart,2,4])},
  lowerArm:{box:B([(armStart+armEnd)/2,gy-1.05,250-zOffset],[armEnd-armStart,2,4])},
  insert:{cylinder:{center:[x-.25,y,250],radius:14,length:.5,axis:0}},
  holder:{cylinder:{center:[x+1,y,250],radius:14,length:2,axis:0}},
  tab:{box:B([x+1,y,269.5],[3,10,11])},
  carrierSleeve:{cylinder:{center:[L.nozzle[0]+5,y,278],radius:4.5,length:12,axis:1}},
  gaugeBody:{box:B([L.nozzle[0]+57,gy,258],[29,23,19])},
  gaugeBase:{box:B([L.nozzle[0]+68,baseY,242],[20,16,9])},
  fineRailA:{box:B([L.nozzle[0]+61,baseY,247.5],[2,30,2])},
  fineRailB:{box:B([L.nozzle[0]+69,baseY,247.5],[2,30,2])},
  gaugeSleeve:{cylinder:{center:[L.nozzle[0]+76,baseY,236],radius:5,length:18,axis:1}}, 
  upperShoe:{box:B([L.nozzle[0]+3.5+2*(1-s.collar),65+22*(1-s.collar),262],[3,8,4])},
  lowerShoe:{box:B([L.nozzle[0]+3.5+2*(1-s.collar),65+22*(1-s.collar),238],[3,8,4])}
 };
}
export function apertureFixedBodies(L=G.layouts.bench) {
 const f={
  tank:B([245,65,(225+588)/2],[108,108,588-225]),cradle:B([245,65,220],[120,120,10]),
  console:B([562,-140,127],[190,135,32]),pedestal:B([562,-140,56],[110,65,112]),
  specificationPanel:B([562,-208,73],[188,8,64]),
  masterPlate:B([311,-140,283],[2,40,31]),masterStand:B([307,-140,117.5],[5,9,235]),
  gateWheel:B([350,-40.6,217],[2*MECH.knobSweptRadius,8.2,2*MECH.knobSweptRadius]),
  carriageWheel:B([L.rail[0],L.rail[1]-.6,L.rail[2]],[2*MECH.knobSweptRadius,8.2,2*MECH.knobSweptRadius])
 };
 for(const y of [-89,89]) {
  f['carrierPost'+y]=B([L.nozzle[0]+(y<0?-12:12),y,136.5],[8,8,273]);
  f['carrierBracket'+y]=B([L.nozzle[0]+(y<0?-4:9),y,278],[24,4,10]);
 }
 for(const y of [-160,-55]) {
  f['gaugePost'+y]=B([L.nozzle[0]+76,y,115],[8,8,230]);
  f['gaugeBracket'+y]=B([L.nozzle[0]+76,y,236],[13,4,12]);
 }
 return f;
}
function bounds(body) {
 if(body.box)return body.box;
 const c=body.cylinder,size=[2*c.radius,2*c.radius,2*c.radius];size[c.axis]=c.length;
 return B(c.center,size);
}
const separation=(body,box)=>body.box?boxClearance(body.box,box):cylinderBoxClearance(body.cylinder,box);
export function createApertureFixtureAudit(report,L=G.layouts.bench) {
 let previous=null,previousObstacles=null;
 const fixed=apertureFixedBodies(L);
 const record=(name,cur,min=cur)=>{
  report.current_clearance_mm[name]=cur;
  report.minimum_recorded_clearance_mm[name]=Math.min(report.minimum_recorded_clearance_mm[name]??Infinity,min);
  if(-min>report.max_recorded_penetration){report.max_recorded_penetration=-min;report.worst_penetration={pair:name,penetration_mm:-min};}
 };
 return function recordState(s,carriageMm) {
  const moving=apertureMovingBodies(s,L),before=previous??moving;
  const obstacles={...fixed,...Object.fromEntries(Object.entries(receiverSolids('bench',carriageMm)).map(([k,v])=>['receiver/'+k,v]))};
  for(const [name,body] of Object.entries(moving))for(const [other,box] of Object.entries(obstacles)) {
   const current=separation(body,box);
   // AABB sweep is conservative for curved outer envelopes. All interior bore
   // and bolted subassembly pairs are excluded here and checked as contacts.
   const swept=sweptBoxClearance(bounds(before[name]),bounds(body),previousObstacles?.[other]??box,box).clearance;
   record(`fixture/${name}/${other}`,current,swept);
  }
  // Contact faces are intended but must never pass through each other.
  const holderBack=plateExitX(s,L)-AP.plateThicknessMm;
  record('fixture/insert/seat',holderBack-(L.nozzle[0]-.5));
  record('fixture/pressurePad/holder',s.collar===1?0:(1-s.collar));
  record('fixture/carrierSleeve/nearCollar',plateY(s,L)-6-(-81));
  record('fixture/carrierSleeve/farCollar',71-(plateY(s,L)+6));
  record('fixture/gaugeSleeve/nearCollar',gaugeTrackY(s)-9-(-149));
  record('fixture/gaugeSleeve/farCollar',-66-(gaugeTrackY(s)+9));
  previous=structuredClone(moving);previousObstacles=structuredClone(obstacles);
 };
}
