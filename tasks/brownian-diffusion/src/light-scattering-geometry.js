// Optical/mechanical coordinates in mm; diffusion calculations use µm and s.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const S = freeze({
 wavelengthNm:632.8, mediumIndex:1.3330, temperatureK:298.15,
 channels:16, bufferSamples:32768, maxLag:128, traceSamples:128,
 exposureS:.000010, exposureSteps:4,
 signalV:.45, backgroundV:.020, noiseV:.0015, adcStepV:.0005, adcMaxV:8.1915,
 angle:{min:30,max:130,step:.5,pitch:10,unit:'deg'},
 period:{min:.05,max:1,step:.05,pitch:.05,unit:'ms'},
 cursor:{min:1,max:128,step:1,pitch:8,unit:'bins'},
 review:{min:0,max:32640,step:1,pitch:2048,unit:'samples'},
 bench:{size:[1180,710,28],center:[580,15,-14]},
 sample:[315,85,126], bathRadius:28,
 armRadius:198, carriageHalf:[15,10], stopRadius:6,
 detectorRadius:193, lensFrontRadius:135.35,
 console:{size:[510,468,104],center:[863,0,60],top:112},
 screen:{size:[466,291.25],center:[863,66,118.5]},
 controls:{
  angle:[656,-126,122],period:[759,-126,122],cursorA:[862,-126,122],
  cursorB:[965,-126,122],review:[1068,-126,122],
  power:[683,-199,119],shutter:[803,-199,119],record:[923,-199,119],clear:[1043,-199,119]
 }
});
export const SCATTERING_FRONT = freeze({horizontal:5,vertical:53,zoom:.97,target:[590,10,90]});
export const scatteringScreenView = () => ({horizontal:0,vertical:84,zoom:2.37,target:[...S.screen.center]});
export const scatteringControlView = () => ({horizontal:0,vertical:80,zoom:2.25,target:[866,-150,116]});
export const scatteringOpticsView = () => ({horizontal:-9,vertical:61,zoom:2.05,target:[300,5,85]});
export const direction = angleDeg => {
 const a=angleDeg*Math.PI/180;
 return [Math.cos(a),-Math.sin(a),0];
};
// Incident direction is +X. The detector always looks radially back at the vial.
export function scatteringVector(angleDeg,wavelengthNm=S.wavelengthNm,index=S.mediumIndex) {
 const k=2*Math.PI*index/(wavelengthNm*.001), d=direction(angleDeg);
 return [k*(d[0]-1),k*d[1],0];
}
export const detectorPosition = angleDeg => {
 const d=direction(angleDeg);
 return S.sample.map((x,i)=>x+S.detectorRadius*d[i]);
};
export function stopPositions() {
 const offset=Math.asin((S.carriageHalf[1]+S.stopRadius)/S.armRadius)*180/Math.PI;
 return [S.angle.min-offset,S.angle.max+offset].map(a=>{
  const d=direction(a); return [S.armRadius*d[0],S.armRadius*d[1]];
 });
}
// Circle/rectangle distances use the same carriage and stop solids as rendering.
export function mechanicalAudit(angleDeg) {
 const a=angleDeg*Math.PI/180, co=Math.cos(a), si=Math.sin(a);
 const gaps=stopPositions().map(([x,y])=>{
  const localX=x*co-y*si, localY=x*si+y*co;
  const dx=Math.max(0,Math.abs(localX-S.armRadius)-S.carriageHalf[0]);
  const dy=Math.max(0,Math.abs(localY)-S.carriageHalf[1]);
  return Math.hypot(dx,dy)-S.stopRadius;
 });
 // Radial housing: x=157..229, y=±24, at beam height.
 const rightmost=S.sample[0]+193*co+36*Math.abs(co)+24*Math.abs(si);
 const consoleGap=S.console.center[0]-S.console.size[0]/2-rightmost;
 const travelViolation=S.armRadius*Math.max(0,(S.angle.min-angleDeg)*Math.PI/180,(angleDeg-S.angle.max)*Math.PI/180);
 return {penetration:Math.max(0,...gaps.map(g=>-g),-consoleGap,travelViolation),
  stopClearanceMm:Math.max(0,Math.min(...gaps)), consoleClearanceMm:consoleGap,
  lensCellClearanceMm:S.lensFrontRadius-S.bathRadius};
}
