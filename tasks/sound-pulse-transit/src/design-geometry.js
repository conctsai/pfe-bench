// New transient apparatus only. All geometry and travel are in mm, time in s.
export const G = Object.freeze({
 mouthX:-520, acousticY:-140, acousticZ:112,
 tubeInner:18, tubeOuter:22, defaultLength:960,
 minRange:200, maxRange:850, rangeRate:50,
 lateralLimit:20, lateralRate:2,
 motorSpeed:120, motorTau:.16, lead:5,
 strikerStroke:4, strikerOmega:45, returnOmega:24,
 sampleCount:8192,
});
export const TIME_MS = [.1,.2,.5,1,2,5];
export const VOLTS = [.05,.1,.2,.5,1,2];
export const CONTROLS = {
 timebase:{min:0,max:5,rate:1}, gain:{min:0,max:5,rate:1},
 cursorA:{min:-1,max:9,rate:1}, cursorB:{min:-1,max:9,rate:1},
 level:{min:.2,max:2,rate:.2},
 range:{min:G.minRange,max:G.maxRange,rate:G.rangeRate},
 lateral:{min:-G.lateralLimit,max:G.lateralLimit,rate:G.lateralRate},
};
export const FRONT = {horizontal:5,vertical:57,zoom:1.04,target:[-15,20,67]};
export const scopeView = () => ({horizontal:0,vertical:85,zoom:2.7,target:[53,195,116.2]});
export const sourceView = () => ({horizontal:0,vertical:78,zoom:3.2,target:[-439,151,92.3]});
export const tubeView = s => ({horizontal:-8,vertical:38,zoom:1.18,target:[G.mouthX+s.lengthMm/2,-141,95]});
export const lengthView = s => ({horizontal:0,vertical:78,zoom:3.5,target:[G.mouthX+s.lengthMm-107,-271,25.1]});
export const railView = () => ({horizontal:0,vertical:56,zoom:1.30,target:[-55,G.acousticY-30,45]});
export const rangeView = s => ({horizontal:0,vertical:77,zoom:3.8,target:[s.positionMm+G.mouthX+25,G.acousticY-105,69.1]});
export const strikerView = () => ({horizontal:-18,vertical:34,zoom:5.8,target:[G.mouthX-6,G.acousticY-30,97]});

export function geometryAudit(s) {
 const tube=s.instrument.design==='tube-echo';
 const checks=tube ? {
  striker_lower_stop:s.strikerMm,
  striker_contact_gap:G.strikerStroke-s.strikerMm,
  probe_to_bore:G.tubeInner-3,
  probe_to_mouth_mesh:3.4-.05-3,
  tube_saddle_radial_gap:.05,
  closed_end_thickness:8,
 } : {
  left_stop:s.positionMm-G.minRange,
  right_stop:G.maxRange-s.positionMm,
  transverse_stop:G.lateralLimit-Math.abs(s.lateralMm),
  face_clearance:s.positionMm,
  guide_bearing_radial_gap:6.08-6,
  screw_nut_radial_gap:4.06-4,
  slide_base_margin:39-17-Math.abs(s.lateralMm),
  cross_guide_radial_gap:3.04-3,
  cross_nut_radial_gap:2.05-2,
  head_to_slide:112-16-82,
  encoder_to_MPG:450-(G.mouthX+s.positionMm+101.5),
 };
 const penetration=Math.max(0,...Object.values(checks).map(v=>-v));
 return {model:tube?'hollow closed duct; unilateral spring-striker stops':'overdamped motor lead screw; hollow guide bearings; bounded cross-slide',
  clearances_mm:checks,max_penetration:penetration,
  max_recorded_penetration:Math.max(penetration,s.maxPenetration??0)};
}
