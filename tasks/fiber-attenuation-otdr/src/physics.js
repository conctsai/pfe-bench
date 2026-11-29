import {G} from './geometry.js';

export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const dbmToUw=dbm=>1000*10**(dbm/10);
export const transmission=(alphaDbKm,lengthKm)=>10**(-alphaDbKm*lengthKm/10);
export function coupling(xMm,yMm,device) {
 // The encoders measure the object-side stage. The enclosed 20:1 relay gives
 // a 23.5–27.5 µm effective overlap width at the 50 µm fiber core.
 const dx=(xMm-device.x0Mm)/G.alignmentReduction;
 const dy=(yMm-device.y0Mm)/G.alignmentReduction;
 const sigmaFiberMm=device.sigmaMm/G.alignmentReduction;
 return device.peakCoupling*Math.exp(-(dx*dx+dy*dy)/(2*sigmaFiberMm**2));
}

// A matched 1:2 launch splitter and equalized 2:1 output selector are permanent.
// Moving only the output selector leaves source, input focus and meter unchanged.
export function pathGain(controls,device) {
 if(!controls.connected || controls.selector===0) return 0;
 const length=controls.selector<0?device.shortKm:device.longKm;
 return coupling(controls.alignX,controls.alignY,device)
  *10**(-G.commonLossDb/10)*transmission(device.attenuationDbKm,length);
}
export function solvePower(controls,device) {
 const sourceUw=controls.source?dbmToUw(controls.driveDbm)*device.sourceScale:0;
 const opticalUw=sourceUw*pathGain(controls,device);
 return {sourceUw,opticalUw,detectorUw:device.darkUw+device.meterGain*opticalUw};
}

// Exact solution of two cascaded first-order responses during a fixed setting.
// Source follows its setpoint; detector follows gain * source + dark offset.
export function settlePower(previous,controls,device,seconds) {
 const target=solvePower(controls,device), a=Math.exp(-seconds/G.sourceTauS);
 const b=Math.exp(-seconds/G.meterTauS);
 const gain=device.meterGain*pathGain(controls,device);
 const sourceError=previous.sourceUw-target.sourceUw;
 const detectorUw=target.detectorUw+(previous.detectorUw-target.detectorUw)*b
  +gain*sourceError*G.sourceTauS/(G.sourceTauS-G.meterTauS)*(a-b);
 return {sourceUw:target.sourceUw+sourceError*a,detectorUw};
}

export function meterDisplay(detectorUw,range) {
 const scale=G.meterRanges[range];
 if(!scale) throw Error('Unknown meter range');
 if(detectorUw>scale.fullScaleUw || detectorUw<0)
  return {powerUw:null,text:'OL',overload:true,range,unit:'µW',quantumUw:scale.quantumUw};
 const powerUw=Number((Math.round(detectorUw/scale.quantumUw)*scale.quantumUw).toFixed(scale.digits));
 return {powerUw,text:powerUw.toFixed(scale.digits),overload:false,range,unit:'µW',quantumUw:scale.quantumUw};
}

// Reduction uses the raw dark reading, not a logarithm of dark-contaminated power.
export function reduceCutback(shortUw,longUw,darkUw,shortKm,longKm,portDb=0) {
 if(!(shortUw>darkUw && longUw>darkUw && longKm>shortKm))
  throw Error('Invalid cutback observations');
 return (10*Math.log10((shortUw-darkUw)/(longUw-darkUw))-portDb)/(longKm-shortKm);
}
