import {CH,chBlade,chReceiverSolids} from './constant-head-geometry.js';
import {solidBox,boxClearance,sweptBoxClearance,cylinderBoxClearance} from './geometry.js';

export function createConstantHeadTracker() {
 const R=CH.receiver,S=CH.splitter,W=CH.waste;
 const wz=x=>W.rightZ+W.slope*(x-W.rightX);
 const apron=solidBox([(W.leftX+W.rightX)/2,(W.frontY+W.backY)/2,(wz(W.leftX)-W.thickness+W.rightZ)/2],
  [W.rightX-W.leftX,W.backY-W.frontY,W.rightZ-wz(W.leftX)+W.thickness]);
 const report={max_recorded_penetration:0,penetration_units:'mm',motion_sweeps:0,level_samples:0,
  current_clearance_mm:{},minimum_recorded_clearance_mm:{},worst_penetration:null,
  geometry_method:'continuous blade SAT; exact rotating vane support extents; hollow chamber, button and liquid constraints'};
 function record(name,current,minimum=current,witness={}) {
  if(!Number.isFinite(current)||!Number.isFinite(minimum))throw Error('Non-finite clearance: '+name);
  report.current_clearance_mm[name]=current;
  report.minimum_recorded_clearance_mm[name]=Math.min(report.minimum_recorded_clearance_mm[name]??Infinity,minimum);
  const penetration=Math.max(0,-minimum);
  if(penetration>report.max_recorded_penetration){report.max_recorded_penetration=penetration;report.worst_penetration={pair:name,penetration_mm:penetration,...witness};}
 }
 const fixed={bed:CH.base,console:CH.console,
  source:solidBox([250,70,455],[148,108,360]),
  flange:solidBox([319,70,300],[10,24,24]),
  funnelEnvelope:solidBox([624,70,185],[226,161,30]),
  chamber:solidBox(S.center,[66,64,48]),wasteApron:apron,...chReceiverSolids()};
 for(const [name,part] of Object.entries(chReceiverSolids())) {
  record('wasteApron/'+name,boxClearance(apron,part));
  for(const x of [461,588]) {
   const top=wz(x)-W.thickness;
   record(`wastePost${x}/`+name,boxClearance(solidBox([x,152,top/2],[4,4,top]),part));
   record(`wasteArm${x}/`+name,boxClearance(solidBox([x,143.5,top-1],[4,21,2]),part));
  }
 }
 record('wasteApron/spoutHorizontal',R.center[0]-R.spoutMm/2-W.rightX);
 record('wasteApron/spoutVertical',R.spoutZ-W.rightZ);
 let previous=null;
 const extent=(angle,axis)=>{
  const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  return axis==='x'?c*S.vaneSize[0]/2+s*S.vaneSize[2]/2:s*S.vaneSize[0]/2+c*S.vaneSize[2]/2;
 };
 function recordMotion(s) {
  const to={gate:s.gate,feed:s.feedMlS,angle:s.diverterAngleDeg},from=previous??to;
  if(previous&&Object.keys(to).some(k=>to[k]!==from[k]))report.motion_sweeps++;
  const before=chBlade(from.gate),after=chBlade(to.gate);
  for(const [name,obstacle] of Object.entries(fixed)) {
   const sweep=sweptBoxClearance(before,after,obstacle);
   record('blade/'+name,boxClearance(after,obstacle),sweep.clearance,{from,to,fraction:sweep.at});
  }
  for(const [id,p,radius] of [['gateWheel',CH.gate,18],['feedWheel',CH.feed,18],['diverterWheel',CH.diverter,16]]) {
   const k={center:[p[0],p[1]-.6,p[2]],radius:Math.hypot(radius+.55,.6),length:8.2,axis:1};
   for(const [name,obstacle] of Object.entries(fixed))record(id+'/'+name,cylinderBoxClearance(k,obstacle));
  }
  const lo=Math.min(from.angle,to.angle)*Math.PI/180,hi=Math.max(from.angle,to.angle)*Math.PI/180;
  const a=to.angle*Math.PI/180;
  // Extrema of |u cos(a)|+|v sin(a)|, including interior critical angles.
  const critical=[lo,hi];
  for(const v of [Math.atan2(S.vaneSize[2],S.vaneSize[0]),Math.atan2(S.vaneSize[0],S.vaneSize[2])])
   for(const sign of [-1,1])for(let k=-2;k<=2;k++){const x=sign*v+k*Math.PI/2;if(x>lo&&x<hi)critical.push(x);}
  for(const [axis,i] of [['x',0],['z',2]])record('vane/chamber'+axis,S.innerSize[i]/2-extent(a,axis),S.innerSize[i]/2-Math.max(...critical.map(x=>extent(x,axis))),{from,to});
  record('vane/chamberY',(S.innerSize[1]-S.vaneSize[1])/2);
  record('vane/lowerAngleStop',(to.angle+S.angleDeg)*Math.PI/180*18,(Math.min(from.angle,to.angle)+S.angleDeg)*Math.PI/180*18);
  record('vane/upperAngleStop',(S.angleDeg-to.angle)*Math.PI/180*18,(S.angleDeg-Math.max(from.angle,to.angle))*Math.PI/180*18);
  record('gate/lowerStop',to.gate*CH.holeMm,Math.min(from.gate,to.gate)*CH.holeMm);
  record('gate/upperStop',(1-to.gate)*CH.holeMm,(1-Math.max(from.gate,to.gate))*CH.holeMm);
  record('feed/needleLowerStop',to.feed/10,Math.min(from.feed,to.feed)/10);
  record('feed/needleUpperStop',(CH.feedMaxMlS-to.feed)/10,(CH.feedMaxMlS-Math.max(from.feed,to.feed))/10);
  record('receiver/spoutGap',R.spoutZ-R.rimZ);
  record('loadCell/platform',CH.loadCell.z-CH.loadCell.height/2-CH.platform.z-CH.platform.size[2]/2);
  record('loadCell/receiver',R.floorZ-3-CH.loadCell.z-CH.loadCell.height/2);
  previous=to;
 }
 function recordButton(id,stroke=0) {
  const i=CH.buttonIds.indexOf(id);if(i<0)throw Error('Unknown button');
  const z=CH.console.screen[2],bottom=z+1.5-stroke;
  record(id+'/bezel',Math.max(bottom-(z+2),10-9.5));
  record(id+'/panel',bottom-(z-.3));record(id+'/strokeStop',1-stroke);
  record(id+'/display',boxClearance(solidBox([CH.buttonX[i],CH.buttonY,z+4-stroke],[19,19,5]),solidBox([CH.console.screen[0],CH.console.screen[1],z+1],[270,128,3])));
 }
 function recordLevels(s) {
  report.level_samples++;
  const depth=s.catchM3/(R.width*R.depth*1e-9),head=s.headM*1000;
  record('sourceLevel/zero',head);record('sourceLevel/rim',CH.headMaxMm+15-head);
  record('receiverLevel/floor',depth);record('receiverLevel/rim',R.rimZ-R.floorZ-depth,undefined,{time_s:s.t});
 }
 CH.buttonIds.forEach(id=>recordButton(id));
 return {report,recordMotion,recordButton,recordLevels};
}
