import {distortRay} from './video-optics.js';
// Video-only apparatus. Mechanical X envelopes remain those in geometry.js.
export const OPTICS=Object.freeze({model:'EQUIDISTANT',focalPX:1350,centerUPX:1200,centerVPX:500});
export const VIDEO = Object.freeze({
  fps:50, maxFrames:401, framesPerTurn:50,
  sensorWidth:1920, sensorHeight:1080,
  focalLengthPX:OPTICS.focalPX,
  opticalCenterUPX:OPTICS.centerUPX, opticalCenterVPX:OPTICS.centerVPX,
  rayTextureSize:4096, // covers every forward native angular pixel ray
  cameraX:350, cameraY:60, cameraZ:500, cameraAimX:200,
  cursorQuantumPX:1, cursorPixelsPerTurn:20,
  markerZ:100,
  wheelRadiusMM:6, wheelOffsetYMM:35, shaftOffsetYMM:33, shaftLengthMM:12,
  journalRadiusMM:.72, journalFrictionCoefficient:Object.freeze([.10,.05]),
  magneticDampingNSpM:Object.freeze([.060,.700]),
  brakeFinY:57, brakeFinThicknessMM:2, brakePoleGapMM:8,
  wheelCenterZ:68, recorderPosition:Object.freeze([50,-320,136]),
});
// Factory planar row calibration uses the same camera rays as scene radiance.
// No cart, seed, trajectory or restitution is an input to this lens map.
export function pinholePixel(x,y=0) {
 const dx=VIDEO.cameraX-VIDEO.cameraAimX,dz=VIDEO.cameraZ-VIDEO.markerZ;
 const distance2=dx*dx+dz*dz,along=x-VIDEO.cameraAimX,depth=distance2-dx*along;
 return {u:OPTICS.centerUPX+OPTICS.focalPX*dz*along/depth,
  v:OPTICS.centerVPX-OPTICS.focalPX*Math.sqrt(distance2)*(y-VIDEO.cameraY)/depth};
}
export function planePixel(x,y=0) {
 const p=pinholePixel(x,y);return distortRay(p.u,p.v,OPTICS);
}
export const PLANE_CALIBRATION=Object.freeze([-400,0,400].map(xMM=>{
 const p=planePixel(xMM);return Object.freeze({xMM,uPX:Number(p.u.toFixed(1)),vPX:Number(p.v.toFixed(1))});
}));
// Isotropically scaled ROI. Touch-screen rays never snap to a cart marker.
export const DISPLAY=Object.freeze({
 width:1536,height:576,size:Object.freeze([408,153]),position:Object.freeze([0,20,26.7]),
 cropTop:190,cropHeight:550,imageX:20,imageY:64,imageWidth:1496,imageHeight:1496*550/1920,
});
export const VIDEO_FRONT=Object.freeze({horizontal:8,vertical:25,zoom:.9,target:[15,0,245]});
export const VIDEO_CLOSEUPS={
 recorder:{horizontal:0,vertical:3,zoom:3.2,target:[50,-347,136]},
 track:{horizontal:0,vertical:72,zoom:1.55,target:[-20,0,78]},
 launcher:{horizontal:5,vertical:32,zoom:2.6,target:[-375,-60,85]},
 camera:{horizontal:18,vertical:20,zoom:2.8,target:[350,60,512]},
};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function cursorPixel(value,extent) {
 return clamp(Math.round(value/VIDEO.cursorQuantumPX)*VIDEO.cursorQuantumPX,0,extent-1);
}
export function imageToDisplay(u,v) {
 return {x:DISPLAY.imageX+u*DISPLAY.imageWidth/VIDEO.sensorWidth,
  y:DISPLAY.imageY+(v-DISPLAY.cropTop)*DISPLAY.imageWidth/VIDEO.sensorWidth};
}
export function displayToImage(x,y) {
 if(x<DISPLAY.imageX||x>DISPLAY.imageX+DISPLAY.imageWidth||y<DISPLAY.imageY||y>DISPLAY.imageY+DISPLAY.imageHeight)return null;
 return {u:cursorPixel((x-DISPLAY.imageX)*VIDEO.sensorWidth/DISPLAY.imageWidth,VIDEO.sensorWidth),
  v:cursorPixel(DISPLAY.cropTop+(y-DISPLAY.imageY)*VIDEO.sensorWidth/DISPLAY.imageWidth,VIDEO.sensorHeight)};
}
