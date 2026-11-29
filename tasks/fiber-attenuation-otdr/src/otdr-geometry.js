// OTDR only. Mechanical coordinates: mm, Z up. Optical time: seconds.
export const O=Object.freeze({
 wavelengthNm:850,groupIndex:1.496,cMps:299792458,
 launchKm:.500,launchDbKm:2.1,spliceLossDb:.12,
 rayleighPerKm:.0015,launchReflectance:.025,spliceReflectance:1e-5,endIndex:1.46,
 receiverTauNs:35,recoveryTauNs:220,recoveryFraction:.025,
 darkRatio:1e-10,saturationRatio:1e-3,
 pulseMinNs:50,pulseMaxNs:500,pulseStepNs:10,pulsePitchNs:100,
 rangeKm:5,sampleKm:.005,cursorPitchKm:.5,
 repetitionS:.001,dbQuantum:.01,plotTopDb:-20,plotBottomDb:-100,
 benchSize:[1100,560,28],benchCenter:[600,10,-14]
});
export const OTDR_LAYOUT={
 housing:{center:[420,7,70],size:[550,414,120],top:130},
 screen:[420,66,136],screenSize:[480,246],
 controls:{power:[201,-125,140],run:[268,-125,140],pulse:[358,-125,140],
  cursorA:[464,-125,140],cursorB:[565,-125,140],connect:[656,-125,138]},
 launch:[836,-154,36],spool:[949,75,48],
 parked:[679,-177,158],seated:[656,-125,144],
 calibration:[420,-181,133]
};
export const OTDR_FRONT={horizontal:6,vertical:56,zoom:1.02,target:[600,5,65]};
const pose=(target,zoom,vertical=82,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const traceView=()=>pose(OTDR_LAYOUT.screen,2.55);
export const cursorView=()=>pose([472,-105,137],3.7);
export const fiberView=()=>pose([882,-27,68],2.55,70);
export const otdrCalibrationView=()=>pose([420,-166,136],4.0);
