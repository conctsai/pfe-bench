// Only the stokes / rotating-retarder factory branch uses this assembly.
// mm, +X propagation, e0=+Y and e1=-Z. No removable optical mounts.
export const G = Object.freeze({
 design:'rotating-retarder',
 bench:[980,620,24], rail:{center:[-80,100,28],size:[660,100,24]},
 axisY:100,axisZ:185,
 sourceX:-342,sourceFace:-298,
 retarderX:-195,retarderRadius:21,rotorRadius:34,rotorHalfDepth:6,
 // Co-rotating calibrated partial polarizer, on Q's incident face.
 diattenuator:Object.freeze({offsetX:-2,thickness:.30,parallel:.940,perpendicular:.660,axisOffset:45,phase:0}),
 bearingBore:34.4,bearingOuter:46,bearingHalfDepth:6.5,
 analyzerX:-32,analyzerRadius:20,analyzerHalfDepth:8,
 // Unit relay images the spatially graded Q plane, not the analyzer plane.
 lens1X:-106.25,lens2X:71.25,focalLength:88.75,lensRadius:18,
 sensorX:160,sensorWidth:16,pixels:48,beamRadius:5.6,waist:3.6,beamU:3,beamV:0,
 fieldGradient:40,quartzDn:.009,crystalThickness:1.4,wavelengthMM:.000635,
 adcMax:16383,biasADU:32,gain:4e7,readoutSeconds:.005,
 logSlope:2048,referenceEnergy:2.5e-6, // mJ/cell; 2.500 nJ
 thermal:Object.freeze({ambient:20,heat:1.2,resistance:25,capacity:.4,coefficient:-.008}),
 // Direct-drive spindle, 300 rpm maximum (1.07 m/s at the rotor rim).
 // Slow RUN and settled HOLD remain available for quasistatic measurements.
 speedMin:2,speedMax:1800,speedPitch:100,
 exposureMin:.002,exposureMax:.04,exposurePitch:.005,
 jogPitch:10,motorTau:.12,servoGain:4,integrationStep:.001,
 panel:[175,-212,101],certificate:[-270,-187.2,76],
});
// Physical readout surfaces shared by the renderer and the reference-only
// presentation facade. These do not define extra agent affordances.
export const NATIVE_PANELS=Object.freeze({
 monitor:Object.freeze({position:[175,-213.7,106],size:[344,86],texture:[2176,544],readFont:26}),
 calibration:Object.freeze({position:G.certificate,size:[248,140],texture:[1700,960],readFont:32}),
});
export const PUPIL_UI=Object.freeze({x:42,y:70,size:412,peak:{x:323,y:8,w:130,h:42}});
export const FRONT={horizontal:23,vertical:27,zoom:1.25,target:[-20,-15,115]};
export const monitorView=()=>({horizontal:0,vertical:0,zoom:3.5,target:[175,-213,85]});
export const calibrationView=()=>({horizontal:0,vertical:0,zoom:4.8,target:[-270,-188,76]});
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
 const layerGap=-.7-(G.diattenuator.offsetX+G.diattenuator.thickness/2);
 const layerEnvelope=G.rotorHalfDepth-Math.abs(G.diattenuator.offsetX)-G.diattenuator.thickness/2;
 const speedOvershoot=Math.max(G.speedMin-s.speed,s.speed-G.speedMax,0);
 const exposureOvershoot=Math.max(G.exposureMin-s.exposure,s.exposure-G.exposureMax,0);
 // End-stop gaps expressed as mm at the radius of each panel control.
 const sw=s.winding?.speed??0,ew=s.winding?.exposure??0;
 const windingOvershoot=Math.max(-sw,sw-(G.speedMax-G.speedMin)/G.speedPitch,-ew,ew-(G.exposureMax-G.exposureMin)/G.exposurePitch,0);
 const stopPenetration=Math.max(speedOvershoot/G.speedPitch,exposureOvershoot/G.exposurePitch,windingOvershoot)*2*Math.PI*9;
 const interfaceExtent=(Math.abs(s.calibration.retardance)+G.fieldGradient*G.retarderRadius)*G.wavelengthMM/(720*G.quartzDn);
 const wedgeMinimum=G.crystalThickness/2-interfaceExtent;
 const penetration=Math.max(0,-radial,-axial,-layerGap,-layerEnvelope,-wedgeMinimum,stopPenetration);
 s.maxPenetration=Math.max(s.maxPenetration??0,penetration);
 return {model:'Bolted optical rail; constrained revolute spindle and bounded controls',
  max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
  rotor_radial_clearance_mm:radial,retarder_analyzer_gap_mm:axial,
  layer_crystal_gap_mm:layerGap,layer_envelope_clearance_mm:layerEnvelope,minimum_wedge_thickness_mm:wedgeMinimum,
  fixed_analyzer:true,retarder_captive:true};
}
