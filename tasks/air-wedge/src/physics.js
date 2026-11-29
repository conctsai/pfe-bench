import {G} from './geometry.js';
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export const quantize = (x,q) => Math.round(x/q)*q;

// Normal incidence, one reflection phase reversal. Gap and wavelength in µm.
export function gapUm(xMm, contactMm, supportMm, thicknessUm, curvatureUmPerMm2=0) {
 const x=xMm-contactMm,L=supportMm-contactMm;
 return thicknessUm*x/L+curvatureUmPerMm2*x*(x-L);
}
export function reflectionIntensity(gap, wavelength=G.wavelengthUm, visibility=1) {
 return .5*(1-visibility*Math.cos(4*Math.PI*G.airIndex*gap/wavelength));
}
export function fringeSpacingMm(lengthMm, thicknessUm, wavelength=G.wavelengthUm) {
 return wavelength*lengthMm/(2*G.airIndex*thicknessUm);
}
export function focusVisibility(focusMm) {
 return .93*Math.exp(-.5*(focusMm/.42)**2);
}
export function warmLamp(level,seconds) {
 return 1-(1-level)*Math.exp(-seconds/G.warmupS);
}

// An actual 720-column, 8-bit camera line, also used to paint the live image.
// No fitted fringe period, order, endpoint position or thickness is returned.
export function cameraProfile(state, specimen) {
 const wide=state.mode==='survey';
 const fieldMm=wide?G.camera.wideField:G.camera.fineField;
 const centerMm=state.scanMm; // both objectives follow the physical X carriage
 const width=G.camera.width;
 const columns=Array.from({length:width},(_,i)=>{
  if(!state.power) return 9;
  const x=centerMm+((i+.5)/width-.5)*fieldMm;
  let intensity;
  if(wide) {
   intensity=(x<0||x>G.plate.length) ? .22 : .77;
   // The contact is a narrow line. The shim's INNER edge is the support.
   if(Math.abs(x-specimen.contactMm)<.18) intensity=.09;
   if(state.seated && x>=state.spacerMm && x<state.spacerMm+1.5) intensity=.13;
  } else if(!state.seated || x<specimen.contactMm || x>G.plate.length-2) {
   intensity=.38;
  } else if(x>=state.spacerMm && x<state.spacerMm+1.5) {
   intensity=.62; // opaque foil masks the lower glass reflection
  } else { // rigid upper glass continues beyond the narrow support strip
   // Three-point pixel integration models the finite sensor aperture.
   intensity=0;
   for(const sub of [-1/3,0,1/3]) {
    const gap=gapUm(x+sub*fieldMm/width,specimen.contactMm,state.spacerMm,specimen.thicknessUm,specimen.curvatureUmPerMm2??0);
    intensity+=(.045+.88*reflectionIntensity(gap,G.wavelengthUm,focusVisibility(state.focusMm)))/3;
   }
  }
  return Math.round(clamp(255*(.025+state.lampLevel*intensity),0,255));
 });
 return {width,fieldMm,centerMm,columns};
}

export function displayReading(state,specimen) {
 const image=cameraProfile(state,specimen), scale=image.fieldMm/12;
 const resolution=state.mode==='survey'?.1:.01;
 const coordinate=c=>quantize(image.centerMm+c*scale,resolution);
 const lo=Math.min(...image.columns),hi=Math.max(...image.columns);
 return {
  power:state.power, ready:state.power&&state.lampLevel>.97,
  seated:state.seated, mode:state.mode,
  scanMm:state.power?quantize(state.scanMm,G.rail.resolution):null,
  spacerMm:state.power?quantize(state.spacerMm,G.spacer.resolution):null,
  focusMm:state.power?quantize(state.focusMm,G.focus.resolution):null,
  cursorA:state.power?quantize(state.cursorA,G.cursor.resolution):null,
  cursorB:state.power?quantize(state.cursorB,G.cursor.resolution):null,
  aMm:state.power?coordinate(state.cursorA):null,
  bMm:state.power?coordinate(state.cursorB):null,
  deltaMm:state.power?quantize((state.cursorB-state.cursorA)*scale,resolution):null,
  contrast:state.power?Math.round(100*(hi-lo)/Math.max(1,hi+lo)):0,
  image
 };
}
