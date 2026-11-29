// Dimensions in mm. Shared by ray transport, travel constraints and the meshes.
export const G = Object.freeze({
 gratingX:400, axisY:100, axisZ:185, gratingPitchNm:1000000/1200,
 radius:330, throatLength:10, pupilRadius:3, cathodeDepth:18,
 cathodeRadius:4, collectorRadius:8, gap:.8, filmTransmission:.90, collectorWorkEv:5.5,
 beamWaist:2, slitMin:.4, slitMax:6, slitPitch:1,
 angleMin:24, angleMax:46, coarsePitch:2, finePitch:.1, slewDegPerSecond:4,
 footRadius:15, stopRadius:3, railZ:36,
 shutterClosed:-15, shutterOpen:10, shutterWidth:30, shutterSpeed:100,
 capacitanceF:82e-12, inputOhm:2e14, resetOhm:1e9, meterTau:.18,
 voltageQuantum:.0001, angleQuantum:.001,
});
export const LINES = Object.freeze([365,404.7,435.8,546.1,577]);
export const COLORS = Object.freeze(['#b78aeb','#9b8bf5','#6596ef','#67c56b','#e4c455']);
export const rad = degrees => degrees*Math.PI/180;
export const lineAngle = nm => Math.asin(nm/G.gratingPitchNm)*180/Math.PI;
export const position = (angle, radius=G.radius, z=G.axisZ) => [
 G.gratingX+radius*Math.cos(rad(angle)), G.axisY-radius*Math.sin(rad(angle)), z,
];
export const STOP_ANGLES = Object.freeze([
 G.angleMin-2*Math.asin((G.footRadius+G.stopRadius)/(2*G.radius))*180/Math.PI,
 G.angleMax+2*Math.asin((G.footRadius+G.stopRadius)/(2*G.radius))*180/Math.PI,
]);
export function mechanicalAudit(s) {
 const p=position(s.angle,G.radius,G.railZ);
 const distances=STOP_ANGLES.map(a=>{const q=position(a,G.radius,G.railZ);return Math.hypot(p[0]-q[0],p[1]-q[1]);});
 const penetration=Math.max(0,...distances.map(d=>G.footRadius+G.stopRadius-d));
 return {max_penetration:penetration,max_recorded_penetration:Math.max(s.maxPenetration??0,penetration),
  carriage_stop_clearance_mm:Math.min(...distances)-G.footRadius-G.stopRadius,
  angular_travel_deg:[G.angleMin,G.angleMax],bearing_radial_clearance_mm:.1,
  jaw_gap_mm:s.slitWidth,throat_length_mm:G.throatLength,electrode_gap_mm:G.gap,
  capacitance_F:G.capacitanceF,input_resistance_ohm:G.inputOhm};
}
export const FRONT = {horizontal:8,vertical:35,zoom:1.18,target:[435,-40,100]};
export const meterView = () => ({horizontal:0,vertical:7,zoom:2.85,target:[350,-314,84]});
export const opticsView = () => ({horizontal:0,vertical:57,zoom:1.65,target:[451,18,137]});
export const chartView = () => ({horizontal:0,vertical:62,zoom:4.5,target:[82,-202,-7]});
export const headView = s => ({horizontal:-72,vertical:25,zoom:4.7,target:position(s.angle,G.radius+24,177)});
