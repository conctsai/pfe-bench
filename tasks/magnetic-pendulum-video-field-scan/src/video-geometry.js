// Camera rig dimensions in mm; mechanical angle is about Y, Z up.
// The legacy geometry and its two layouts are deliberately not modified.
import {G} from './geometry.js';
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const V=freeze({
 design:'video-field-scan',
 pivot:[315,45,480], plateCenter:[315,45,160],
 baseCenter:[570,25,12],baseSize:[1090,380,24],
 console:[865,-40,24],consoleSize:[500,104,474],
 screen:[865,-95,348],screenSize:[464,266],
 spare:[545,73,260], plaque:[545,68,407],
 controls:{frame:[677,-100,166],field:[802,-100,166],launch:[927,-100,166],probe:[1052,-100,166],
  magnet:[865,-100,113],record:[650,-100,76],reset:[701,-100,76],release:[752,-100,76],plate:[803,-100,76],
  home:[854,-100,76],prev:[905,-100,76],next:[956,-100,76],clip:[1007,-100,76],crop:[1058,-100,76]},
 camera:{width:1280,height:960,focalPx:1250,distanceMm:500,axisZ:300,
  markerY:-4.5,radiusMm:250,scalePxPerMm:2.5,pivotU:640,pivotV:30,
  fps:120,exposureS:.00025,pixelQuantum:.1,framePitch:120,durationS:32,capacity:12,
  crop:[420,530,440,330]},
 magnet:{returnWidthMm:414,returnDepthMm:36,returnHeightMm:36,
  coilOffsetMm:178,coreRadiusMm:20,coilRadiusMm:32,flangeRadiusMm:35},
 coil:{turnsPerLimb:3200,coreLengthM:.72,relativeMu:1800,mu0:4e-7*Math.PI,
  currentsA:[0,.70,1.05,1.40],tapPitch:4,tauS:.35},
 hall:{zeroV:2.5000,sensitivityVPerMT:.005,quantumV:.0001,
  xOffsetMm:-100,parkZ:286,travelMm:140,pitchMm:20,quantumMm:.1},
 solver:{dt:1/2400,bearingTorqueNm:1.5e-6,bearingVelocityRadS:.002},
 launchMinDeg:G.launchMinDeg,launchMaxDeg:G.launchMaxDeg
});
export const VIDEO_FRONT=freeze({horizontal:-12,vertical:27,zoom:.76,target:[590,-185,240]});
export const videoMeterView=()=>({horizontal:0,vertical:1,zoom:2.85,target:[865,-98,348]});
export const videoReadView=()=>({horizontal:0,vertical:2,zoom:2.32,target:[865,-98,314]});
export const videoControlsView=()=>({horizontal:0,vertical:5,zoom:2.65,target:[865,-103,145]});
export const videoPendulumView=()=>({horizontal:-10,vertical:17,zoom:1.55,target:[344,40,294]});
export const videoGapView=()=>({horizontal:-25,vertical:62,zoom:3.1,target:[317,25,149]});
export const videoCalibrationView=()=>({horizontal:0,vertical:3,zoom:4.5,target:[545,65.8,407]});
export const videoCameraView=()=>({horizontal:28,vertical:23,zoom:2.3,target:[315,-505,297]});
export const videoProbeView=()=>({horizontal:-22,vertical:30,zoom:2.9,target:[215,44,239]});
export const videoCassetteView=()=>({horizontal:-10,vertical:14,zoom:4.2,target:[545,71,252]});

export function cameraPosition(){return [V.pivot[0],V.pivot[1]+V.camera.markerY-V.camera.distanceMm,V.camera.axisZ];}
// Pinhole projection, not an angle-to-screen lookup. The dot and ruler share Y.
export function imagePoint(point){
 const c=cameraPosition(),depth=point[1]-c[1],f=V.camera.focalPx;
 return {u:V.camera.width/2+f*(point[0]-c[0])/depth,
  v:V.camera.height/2-f*(point[2]-c[2])/depth,depth};
}
export function markerPosition(thetaRad){
 return [V.pivot[0]+V.camera.radiusMm*Math.sin(thetaRad),V.pivot[1]+V.camera.markerY,
  V.pivot[2]-V.camera.radiusMm*Math.cos(thetaRad)];
}
