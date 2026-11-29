import {G} from './geometry.js';
import {clamp,quantize} from './physics.js';

// DC-coupled, range-selected acquisition amplifier followed by a high-resolution
// converter. All voltages are input referred. The display reports 1 mV; ranges
// change the amplifier's rails, not the specimen or the recorded unit.
export function inputLimits(xScale,yScale) {
 return {X:Math.min(G.adcLimitV,5*xScale),Y:Math.min(G.adcLimitV,4*yScale)};
}
export function sampleInputs(p,{xScale,yScale,offsetX=0,offsetY=0}) {
 const limit=inputLimits(xScale,yScale),X=p.X+offsetX,Y=p.Y+offsetY;
 return {X:quantize(clamp(X,-limit.X,limit.X),G.adcQuantumV),
  Y:quantize(clamp(Y,-limit.Y,limit.Y),G.adcQuantumV),
  overX:Math.abs(X)>limit.X,overY:Math.abs(Y)>limit.Y};
}
// ZERO is a digital readout correction after acquisition. Neither ZERO nor a
// different display magnification can reconstruct an overloaded stored sample.
export function displaySample(p,trimX,trimY) {
 return {...p,X:quantize(p.X+trimX,G.adcQuantumV),Y:quantize(p.Y+trimY,G.adcQuantumV)};
}
export function traceStatus(trace,xScale,yScale) {
 const overrangeX=trace.some(p=>p.overX),overrangeY=trace.some(p=>p.overY);
 const viewClipped=trace.some(p=>Math.abs(p.X)>5*xScale||Math.abs(p.Y)>4*yScale);
 return {overrangeX,overrangeY,viewClipped,clipped:overrangeX||overrangeY||viewClipped};
}
