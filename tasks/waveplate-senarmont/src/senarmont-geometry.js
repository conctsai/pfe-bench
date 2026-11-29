// waveplate / senarmont only. mm; +X propagation; transverse basis (+Y,-Z).
export const G=Object.freeze({
 design:'senarmont',bench:[1080,650,24],rail:{size:[840,108,20],center:[-40,90,30]},
 axisY:90,axisZ:185,sourceX:-415,sourceFace:-367,
 polarizerX:-280,sampleX:-133,compensatorX:20,analyzerX:167,sensorX:304,
 beamRadius:5,clearRadius:22,rotorRadius:32,bearingBore:32.4,bearingRadius:43,
 rotorHalfDepth:6,bearingHalfDepth:8,sampleRadius:35,sampleHalfDepth:5,sampleFast:45,
 slideMin:0,slideMax:90,slidePitch:5,slideSpeed:30,slideTau:.06,slideGain:4,
 anglePitch:10,angleSpeed:70,angleTau:.045,angleGain:5,
 integrationStep:.002,meterTau:.16,ranges:[.02,.2,2],counts:20000,
 console:[150,-199,89],faceY:-262,certificate:[-318,-187.2,82],
});
export const AXES=['P','Q','A'];
export const wrap=d=>((d%360)+360)%360;
export const wrap180=d=>((d%180)+180)%180;
export const signed180=d=>wrap180(d+90)-90;
export const FRONT={horizontal:20,vertical:26,zoom:1.18,target:[-8,-6,115]};
export const meterView=()=>({horizontal:0,vertical:0,zoom:2.8,target:[150,-264,91]});
export const calibrationView=()=>({horizontal:0,vertical:0,zoom:4.1,target:G.certificate.slice()});
export const railView=()=>({horizontal:23,vertical:28,zoom:1.95,target:[-38,98,143]});
export const compensatorView=()=>({horizontal:62,vertical:15,zoom:4.5,target:[G.compensatorX+8.2,G.axisY+29,G.axisZ]});
export const sampleView=()=>({horizontal:57,vertical:32,zoom:3.25,target:[G.sampleX,135,142]});

// Exact swept-cylinder clearances for captive, normal-incidence mounts.
// No unconstrained pose is silently snapped into this kinematic assembly.
export function mechanicalAudit(s){
 const radial=G.bearingBore-G.rotorRadius;
 const axialGaps=[G.polarizerX-G.bearingHalfDepth-G.sourceFace,
  G.sampleX-G.sampleHalfDepth-(G.polarizerX+G.bearingHalfDepth),
  G.compensatorX-G.bearingHalfDepth-(G.sampleX+G.sampleHalfDepth),
  G.analyzerX-G.bearingHalfDepth-(G.compensatorX+G.bearingHalfDepth),
  G.sensorX-(G.analyzerX+G.bearingHalfDepth)];
 const endStop=Math.max(0,G.slideMin-s.slide.position,s.slide.position-G.slideMax,
  G.slideMin-s.slide.target,s.slide.target-G.slideMax,
  -s.winding.X*G.slidePitch,s.winding.X*G.slidePitch-G.slideMax);
 const penetration=Math.max(0,-radial,-Math.min(...axialGaps),endStop);
 s.maxPenetration=Math.max(s.maxPenetration??0,penetration);
 return {model:'Captive normal-incidence revolute bearings; transverse leadscrew with two hard stops',
  max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
  bearing_radial_clearance_mm:radial,minimum_axial_gap_mm:Math.min(...axialGaps),
  slide_stop_gaps_mm:[s.slide.position-G.slideMin,G.slideMax-s.slide.position],
  sample_normal_degrees:0,sample_fast_axis_degrees:G.sampleFast,
  compensator_separate:true,sample_rotation_captive:true};
}
