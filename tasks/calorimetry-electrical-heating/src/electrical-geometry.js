// Millimetres. Custom, guided teaching apparatus; not vendor dimensions.
export const G = Object.freeze({
 blockX:-206, blockY:38, blockBottom:64, blockR:34, blockH:64,
 boreDepth:54, airGap:8, heaterX:-12, probeX:12,
 heaterR:4, heaterBoreR:4.7, heaterLength:70,
 probeR:2.2, probeBoreR:2.8, probeLength:90,
 stroke:58, feedPitch:5, heaterSpeed:6, probeSpeed:8, carriageThickness:7,
 jacketInner:35.3, jacketOuter:55.3, jacketBottom:61,
 jacketHeight:72, lidBottom:133, lidThickness:10, aperture:20,
 jacketTravel:55, jacketPitch:5, jacketSpeed:12,
 voltageMin:0, voltageMax:18, voltagePitch:1,
 heaterCapacity:12, probeCapacity:1.8,
 probeBulbLength:4, probeBulbCapacity:.12, probeStemK:15, probeWallFraction:.15,
 indicationTau:.35,
 heaterContact:6000, probeContact:3500,
 insulationK:.075, airK:.026, convection:8, supportK:.24,
 supportR:3, supportLength:8,
 leadOhm:.12, resistanceAlpha:.0004,
 sigma:5.670374419e-8,
});
export const FRONT = {horizontal:12,vertical:28,zoom:1.22,target:[0,4,112]};
export const meterView = () => ({horizontal:0,vertical:8,zoom:2.95,target:[178,-145.2,106]});
export const specimenView = () => ({horizontal:8,vertical:43,zoom:3.1,target:[G.blockX,G.blockY,143]});
export const massView = () => ({horizontal:0,vertical:9,zoom:4.7,target:[G.blockX,-58.65,86]});
export const calibrationView = () => ({horizontal:0,vertical:12,zoom:4.4,target:[173,1.8,225]});
export const driveView = () => ({horizontal:0,vertical:14,zoom:3.35,target:[-191,-153.1,41]});

export function tipHeight(id,position) {
 return G.blockBottom+G.blockH+G.airGap-position;
}
export function contactLength(position) {
 return Math.max(0,Math.min(G.boreDepth,position-G.airGap))*1e-3;
}
// All feeds are captive axial slides. The half-jackets translate outwards;
// their inner wall only moves away from the cylinder and their lids clear it.
export function mechanicalAudit(s) {
 const h=s.drive.heater.position,p=s.drive.probe.position,j=s.drive.jacket.position;
 const boreBottom=G.blockBottom+G.blockH-G.boreDepth;
 const clearances={
  heater_radial:G.heaterBoreR-G.heaterR,
  probe_radial:G.probeBoreR-G.probeR,
  heater_bottom:tipHeight('heater',h)-boreBottom,
  probe_bottom:tipHeight('probe',p)-boreBottom,
  jacket_radial:G.jacketInner-G.blockR,
  lid_to_block:G.lidBottom-(G.blockBottom+G.blockH),
  lid_to_heater:G.aperture-Math.abs(G.heaterX)-G.heaterR,
  lid_to_probe:G.aperture-Math.abs(G.probeX)-G.probeR,
  heater_carriage_to_lid:tipHeight('heater',h)+G.heaterLength-G.carriageThickness/2-G.lidBottom-G.lidThickness,
  probe_carriage_to_lid:tipHeight('probe',p)+G.probeLength-G.carriageThickness/2-G.lidBottom-G.lidThickness,
 };
 const penetration=Math.max(0,-h,h-G.stroke,-p,p-G.stroke,-j,j-G.jacketTravel,
  ...Object.values(clearances).map(x=>-x));
 return {max_penetration:penetration,clearances_mm:clearances,
  contact_lengths_mm:{heater:1000*contactLength(h),probe:1000*contactLength(p)},
  jacket_gap_mm:G.jacketTravel-j};
}
