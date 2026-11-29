// Many independent Brownian scatterers have phases q·r. A Gaussian displacement
// gives <exp(i q·Δr)>=exp(-D |q|² dt). In the many-particle limit their circular
// Gaussian field is therefore a stationary complex OU process. Its exact
// transition below is a stochastic FIELD, not a prescribed intensity decay.
// Direct Brownian phase sums and the homodyne fourth moment are tested separately.
export function stationaryField(channels, normal) {
 const field=new Float64Array(2*channels);
 for(let j=0;j<field.length;j++) field[j]=normal()/Math.SQRT2;
 return field;
}
export function diffuseField(field,seconds,fieldRate,normal) {
 if (!(seconds>=0 && fieldRate>=0 && Number.isFinite(seconds+fieldRate))) throw Error('Invalid field evolution');
 if (seconds===0 || fieldRate===0) return;
 const rho=Math.exp(-fieldRate*seconds), sigma=Math.sqrt(-Math.expm1(-2*fieldRate*seconds)/2);
 for(let j=0;j<field.length;j++) field[j]=rho*field[j]+sigma*normal();
}

// Four actual intensity samples during the short detector aperture approximate
// its integral. Additive dark/electronic signal is added AFTER |E|²: no LO.
export function sampleDetector(field,seconds,fieldRate,normal,spec,illuminated=true) {
 const aperture=Math.min(spec.exposureS,seconds), steps=spec.exposureSteps;
 diffuseField(field,seconds-aperture,fieldRate,normal);
 const volts=new Float64Array(field.length/2);
 for(let k=0;k<steps;k++) {
  diffuseField(field,aperture/steps,fieldRate,normal);
  if(illuminated) for(let j=0;j<volts.length;j++)
   volts[j]+=(field[2*j]**2+field[2*j+1]**2)*spec.signalV/steps;
 }
 let clipped=0;
 for(let j=0;j<volts.length;j++) {
  const v=volts[j]+spec.backgroundV+spec.noiseV*normal();
  if(v<0 || v>spec.adcMaxV) clipped++;
  volts[j]=Math.max(0,Math.min(spec.adcMaxV,Math.round(v/spec.adcStepV)*spec.adcStepV));
 }
 return {volts,clipped};
}

// Finite-record, per-speckle intensity product estimator. Both lag-end means
// are measured from the very same pairs. Average normalized channels, NOT
// their voltages before correlating. No material or optical parameter enters.
export function intensityCorrelations(channels,count,maxLag) {
 if(!Number.isInteger(count) || count<0 || !Number.isInteger(maxLag) || maxLag<0)
  throw Error('Invalid correlation extent');
 if(channels.some(a=>a.length<count)) throw Error('Short intensity record');
 const modes=channels.length, values=new Float64Array(maxLag+1), valid=new Uint16Array(maxLag+1);
 let totalMean=0;
 for(const a of channels) {
  const prefix=new Float64Array(count+1);
  for(let j=0;j<count;j++) prefix[j+1]=prefix[j]+a[j];
  totalMean+=count?prefix[count]/count:0;
  for(let lag=0;lag<=Math.min(maxLag,count-2);lag++) {
   const n=count-lag, m0=prefix[n]/n, m1=(prefix[count]-prefix[lag])/n;
   if(!(m0>0 && m1>0)) continue;
   let product=0;
   for(let j=0;j<n;j++) product+=a[j]*a[j+lag];
   values[lag]+=product/n/(m0*m1)-1; valid[lag]++;
  }
 }
 return {meanV:count&&modes?totalMean/modes:null,
  rows:Array.from(values,(sum,lag)=>({lag,pairs:valid[lag]?valid[lag]*(count-lag):0,
   excess:valid[lag]?sum/valid[lag]:null}))};
}
