// needle-period only. Mechanical dimensions in mm; physics in SI except displayed µT.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const P=freeze({
 mu0:4*Math.PI*1e-7, turns:18, radiusM:.140, separationM:.140, wirePitchMM:.7,
 currentMinA:0, currentMaxA:.30, currentPitchA:.025, currentQuantumA:.0001,
 azimuthMinDeg:-30, azimuthMaxDeg:30, azimuthPitchDeg:4,
 pressureMinPa:10, pressureMaxPa:60, pressurePitchPa:5, pressureDefaultPa:30,
 stepS:.002, brakeDrag:1e-7, voltageQuantumV:.002,scopeIntervals:800,
 opticalLengthMM:20,opticalHalfWidthMM:30,referenceAnglesDeg:[-15,0,15],
 referenceParksMM:[[-42,10,19],[-44,0,19],[-42,-10,19]],referenceActiveMM:[-25,0,19],
 coilResistanceOhm:18,inductanceH:.12,feedbackOhm:2,amplifierTauS:.08,
 thermalResistanceKPerW:12,heatCapacityJPerK:45,
 jetRadiusM:.0002, jetLeverM:.026, pulseDurationS:.16,
 table:{size:[1060,660,28],center:[580,25,-14]},
 base:{size:[374,404,28],center:[405,40,20]},
 console:{size:[314,400,102],center:[805,15,57]},
 coilCenter:[405,75,204], cradleRadius:110, cradleZ:46,
 bowlRadius:54, pointerLength:39, scaleZ:-2.7, lidZ:11, lidThickness:.8,
 gateY:38, gateBottomTop:-1, gateTopBottom:5.2,
 nozzleTip:[-44,26,3], nozzleRadius:1.4,
 timerFace:[805,132,111], currentFace:[805,25,111], angleFace:[805,-35,111],
 controls:{referenceAngle:[535,190,41],spacing:[282,-44,41],optical:[535,-44,41],current:[741,-117,115],power:[680,-103,114],reverse:[802,-115,114],
  arm:[884,-101,114],pressure:[282,-107,41],pulse:[358,-115,40],
  damper:[439,-115,40],azimuth:[535,-107,41],meter:[679,-168,115],channel:[729,77,115],
  timebase:[805,77,115],cursor:[880,77,115],offset:[676,77,115],gain:[933,77,115]}
});
export const PERIOD_FRONT=freeze({horizontal:12,vertical:49,zoom:1.02,target:[594,32,132]});
export function pointSegmentDistance(point,start,end){
 const v=end.map((x,i)=>x-start[i]),w=point.map((x,i)=>x-start[i]);
 const t=Math.max(0,Math.min(1,w.reduce((s,x,i)=>s+x*v[i],0)/v.reduce((s,x)=>s+x*x,0)));
 return Math.hypot(...w.map((x,i)=>x-t*v[i]));
}
export function referenceCarriageClearance(parks=P.referenceParksMM,active=P.referenceActiveMM){
 return Math.min(...parks.flatMap((park,i)=>parks.filter((_,j)=>i!==j)
  .map(other=>pointSegmentDistance(other,park,active)-4.2)));
}
// Full relative-rotation envelopes. Mounted joints and electrical/pneumatic ports are intentional contacts.
export function periodClearances(){
 const halfWinding=P.turns*P.wirePitchMM/2+3;
 return {
  bowl_to_winding:P.separationM*500-halfWinding-(P.bowlRadius+3),
  column_to_winding:P.separationM*500-halfWinding-14,
  pointer_to_scale:-.4-P.scaleZ,
  pointer_to_rim:P.bowlRadius-3-P.pointerLength,
  pointer_to_gate_lower:-.4-P.gateBottomTop,
  pointer_to_gate_upper:P.gateTopBottom-.4,
  vane_to_gate:P.gateY-2-Math.hypot(29,.3),
  gate_to_lid:P.lidZ-P.lidThickness/2-8,
  vane_to_lid:P.lidZ-P.lidThickness/2-4.5,
  vane_to_PSD:5-4.5,
  mirror_to_lid:P.lidZ-P.lidThickness/2-7.5,
  sleeve_to_lid:P.lidZ-P.lidThickness/2-2.5,
  sleeve_to_scale:.5-P.scaleZ,
  bridge_to_pointer:252-(204+7.5),
  bridge_column_to_bowl:62-2-(P.bowlRadius+3),
  optical_head_to_fiber:10-1.5-.18,
  calibration_head_to_fiber:15-1.5-.18,
  reference_mirror_to_fiber:25-2.1-.18,
  reference_carriage_to_cover_aperture:48-Math.max(...P.referenceParksMM.map(p=>Math.hypot(p[0],p[1])))-2.1,
  reference_carriage_sweep:referenceCarriageClearance(),
  reference_carriage_to_collimator:pointSegmentDistance([-30,-7,19],P.referenceParksMM[2],P.referenceActiveMM)-2.1,
  reference_rail_to_cover:16.5-(P.lidZ+P.lidThickness/2),
  nozzle_to_pointer:Math.hypot(P.nozzleTip[0],P.nozzleTip[1])-P.nozzleRadius-P.pointerLength,
  cradle_to_fixed_bearing:(P.cradleZ-4)-(34+3+3),
  knob_to_collar:.5
 };
}
