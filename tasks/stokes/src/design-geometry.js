// Only the stokes / rotating-retarder factory branch uses this assembly.
// mm, +X propagation, e0=+Y and e1=-Z. No removable optical mounts.
export const G = Object.freeze({
 design:'rotating-retarder',
 bench:[980,620,24], rail:{center:[-80,100,28],size:[660,100,24]},
 axisY:100,axisZ:185,
 sourceX:-342,sourceFace:-298,
 retarderX:-195,retarderRadius:21,rotorRadius:34,rotorHalfDepth:6,
 bearingBore:34.4,bearingOuter:46,bearingHalfDepth:6.5,
 analyzerX:-80,analyzerRadius:20,analyzerHalfDepth:8,
 lens1X:-20,lens2X:100,focalLength:60,lensRadius:18,
 sensorX:160,sensorWidth:16,pixels:48,beamRadius:5.6,waist:3.6,
 adcMax:16383,biasADU:32,gain:4e7,readoutSeconds:.005,
 speedMin:2,speedMax:30,speedPitch:2,
 exposureMin:.002,exposureMax:.04,exposurePitch:.005,
 jogPitch:10,motorTau:.12,servoGain:4,integrationStep:.001,
 panel:[175,-212,101],certificate:[-270,-187.2,57],
});
export const FRONT={horizontal:23,vertical:27,zoom:1.25,target:[-20,-15,115]};
export const monitorView=()=>({horizontal:0,vertical:0,zoom:3.5,target:[175,-213,85]});
export const calibrationView=()=>({horizontal:0,vertical:0,zoom:4.8,target:[-270,-188,57]});
// Focus a real, front-visible patch of the rotor ring, not the empty gap
// between Q and A (which would focus the foreground controller instead).
export const headView=()=>({horizontal:58,vertical:18,zoom:3.4,target:[G.retarderX+6.2,G.axisY+28,G.axisZ]});
export const railView=()=>({horizontal:20,vertical:24,zoom:2.15,target:[-73,100,153]});
export const wrap=d=>((d%360)+360)%360;

// Analytic revolute-joint contact audit. The swept rotor is circular, so these
// are exact clearances at EVERY angle, not a test of only the initial pose.
export function mechanicalAudit(s) {
 const radial=G.bearingBore-G.rotorRadius;
 const axial=G.analyzerX-G.analyzerHalfDepth-(G.retarderX+G.rotorHalfDepth);
 const speedOvershoot=Math.max(G.speedMin-s.speed,s.speed-G.speedMax,0);
 const exposureOvershoot=Math.max(G.exposureMin-s.exposure,s.exposure-G.exposureMax,0);
 // End-stop gaps expressed as mm at the radius of each panel control.
 const sw=s.winding?.speed??0,ew=s.winding?.exposure??0;
 const windingOvershoot=Math.max(-sw,sw-(G.speedMax-G.speedMin)/G.speedPitch,-ew,ew-(G.exposureMax-G.exposureMin)/G.exposurePitch,0);
 const stopPenetration=Math.max(speedOvershoot/G.speedPitch,exposureOvershoot/G.exposurePitch,windingOvershoot)*2*Math.PI*9;
 const penetration=Math.max(0,-radial,-axial,stopPenetration);
 s.maxPenetration=Math.max(s.maxPenetration??0,penetration);
 return {model:'Bolted optical rail; constrained revolute spindle and bounded controls',
  max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
  rotor_radial_clearance_mm:radial,retarder_analyzer_gap_mm:axial,
  fixed_analyzer:true,retarder_captive:true};
}
