// Reduction of public observations and printed grating geometry only.
// No imports of grating manufacturing parameters or private device state.
import {PLATE,inputSamples,inputGate} from './readout.js';
const grooveNm=1e6/1200;
export function calibratedWavelength(pixel,cal) {
 const x=pixel-511.5,c=Math.sqrt(grooveNm*grooveNm-(cal.centerNm/2)**2);
 return cal.centerNm/2+(cal.centerNm/2+cal.dispersionNm*x)/
  Math.sqrt(1+(cal.dispersionNm*x/c)**2);
}
export function calibratedPixel(lambda,cal) {
 const s0=cal.centerNm/(2*grooveNm),c0=Math.sqrt(1-s0*s0);
 const s=(lambda-cal.centerNm/2)/grooveNm,c=Math.sqrt(1-s*s);
 return 511.5+grooveNm*c0/cal.dispersionNm*(s*c0-c*s0)/(c*c0+s*s0);
}
export function calibrateLittrow(p1,p2) {
 let dispersionNm=(PLATE.standardNm[1]-PLATE.standardNm[0])/(p2-p1);
 let centerNm=PLATE.standardNm[0]-dispersionNm*(p1-511.5);
 for(let i=0;i<6;i++) {
  const cal={centerNm,dispersionNm},f1=calibratedWavelength(p1,cal)-PLATE.standardNm[0];
  const f2=calibratedWavelength(p2,cal)-PLATE.standardNm[1];
  const derivative=(p,key,h)=>{
   const plus={...cal,[key]:cal[key]+h},minus={...cal,[key]:cal[key]-h};
   return (calibratedWavelength(p,plus)-calibratedWavelength(p,minus))/(2*h);
  };
  const a=derivative(p1,'centerNm',.001),b=derivative(p1,'dispersionNm',.000001);
  const c=derivative(p2,'centerNm',.001),d=derivative(p2,'dispersionNm',.000001),det=a*d-b*c;
  if(!Number.isFinite(det)||Math.abs(det)<1)throw Error('Degenerate Ne calibration');
  centerNm-=(f1*d-f2*b)/det;dispersionNm-=(a*f2-c*f1)/det;
 }
 if(!(dispersionNm>0))throw Error('Invalid wavelength orientation');
 return {centerNm,dispersionNm};
}
export function analyzeNeOrders(samples,baseline,k) {
 const first=samples[0].pixel+1,last=samples.at(-1).pixel;
 const input=inputSamples(samples,first,last,k);
 const peak=points=>points.reduce((a,b)=>b.value>a.value?b:a);
 const main=peak(input),blue=peak(input.filter(x=>x.pixel<main.pixel-12));
 const red=peak(input.filter(x=>x.pixel>main.pixel+12));
 const measure=p=>{
  if(p-10<samples[0].pixel||p+9>last)throw Error('Ne order window needs more observed coverage');
  return inputGate(samples,p-9,p+9,baseline,k);
 };
 const zero=measure(main.pixel),minus=measure(blue.pixel),plus=measure(red.pixel);
 if(!(zero.area>0&&minus.area>0&&plus.area>0))throw Error('Missing Ne diffraction order');
 return {zero,minus,plus,minusRatio:minus.area/zero.area,plusRatio:plus.area/zero.area,
  mainProxy:zero.area/(zero.area+minus.area+plus.area)};
}
export function opticalRatio(mainD,mainH,cal) {
 const interpolate=(key,lambda)=>cal.orders[0][key]+(cal.orders[1][key]-cal.orders[0][key])*
  (lambda-PLATE.standardNm[0])/(PLATE.standardNm[1]-PLATE.standardNm[0]);
 const minus=interpolate('minusRatio',PLATE.H),plus=interpolate('plusRatio',PLATE.D);
 const efficiency=interpolate('mainProxy',PLATE.H)/interpolate('mainProxy',PLATE.D);
 const numerator=mainD-minus*mainH,denominator=mainH-plus*mainD;
 if(numerator<=0||denominator<=0)throw Error('Nonpositive recovered isotope component');
 return efficiency*numerator/denominator;
}
export function pixelBandwidthRatio(pixel,cal) {
 const reference=(calibratedWavelength(340.5,cal)-calibratedWavelength(279.5,cal))/61;
 return (calibratedWavelength(pixel+.5,cal)-calibratedWavelength(pixel-.5,cal))/reference;
}
