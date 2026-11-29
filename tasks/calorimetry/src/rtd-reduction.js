// Human/reference arithmetic only. Inputs are printed calibration and the
// actual rounded native voltage observations. No forward-model import/state.
export function calibrateDivider(readings,spec){
 const E=readings.OPEN,q=v=>v/(E-v),qs=q(readings.SHORT),qn=q(readings['100']);
 const Rs=spec.standard/(qn-qs),lead=Rs*qs;
 if(!(E>0&&Rs>0&&lead>=0))throw Error('Invalid divider calibration');
 return {E,Rs,lead,R0:spec.R0,A:spec.A,B:spec.B};
}
export function voltageTemperature(V,c){
 const R=c.Rs*V/(c.E-V)-c.lead,x=R/c.R0-1;
 // Stable positive-temperature root of B T²+A T-x=0.
 return 2*x/(c.A+Math.sqrt(c.A*c.A+4*c.B*x));
}
export function calibrationTemperatureBound(readings,V,spec){
 // Independent bounded quantization/standard corners, no extra precision.
 const nominal=voltageTemperature(V,calibrateDivider(readings,spec)),half=spec.voltageQuantum/2;
 let bound=0;
 for(let mask=0;mask<32;mask++){
  const r={...readings};for(const [i,key]of ['OPEN','SHORT','100'].entries())r[key]+=(mask>>i&1?1:-1)*half;
  const std=spec.standard+(mask>>3&1?1:-1)*spec.standardUncertainty;
  const t=voltageTemperature(V+(mask>>4&1?1:-1)*half,calibrateDivider(r,{...spec,standard:std}));
  bound=Math.max(bound,Math.abs(t-nominal));
 }
 return bound;
}
