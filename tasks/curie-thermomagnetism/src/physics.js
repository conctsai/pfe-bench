// SI constitutive laws, mm geometry, and native electrical readouts in mV.
export const CAL=Object.freeze({
 ambientK:295,mu0:4e-7*Math.PI,frequencyHz:200,pickupAreaTurnsM2:.05000,
 demag:.0754,rodLengthMM:32,rodRadiusMM:4,driveLengthMM:134,driveRadiusMM:22,
 pickupLengthMM:98,pickupRadiusMM:12,backlashMM:.35,travelMM:16,
 blockCapacity:75,sampleCapacity:7,blockLoss:.375,sampleCoupling:.70,
 sampleLoss:.009,axialCoupling:.22,blockCrossCoupling:.18,
 controllerTau:22,probeTau:18,probeGains:Object.freeze([.94,.91]),
 meterTau:.65,maxPowerW:1100,shuntOhm:100,leadOhm:1.35,
 ptR0:100,ptA:.0039083,ptB:-5.775e-7,
 standardVolumeM3:4*Math.PI*4**2*16/3*1e-9,standardReferenceK:295,standardResistanceTC:.0039,
 standards:Object.freeze({
  calibration:Object.freeze({resistanceOhm:12,inductanceH:.030,areaTurnsM2:.154510}),
  quadrature:Object.freeze({resistanceOhm:68,inductanceH:.006,areaTurnsM2:.199471})
 }),
 fieldPerMA:50,
 ranges:Object.freeze({
  fine:Object.freeze({fullScaleMV:20,quantumMV:.001}),
  wide:Object.freeze({fullScaleMV:200,quantumMV:.01})
 })
});
export const GAIN_MV=1000*CAL.mu0*2*Math.PI*CAL.frequencyHz*CAL.pickupAreaTurnsM2;
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const quantize=(x,q)=>Math.round(x/q)*q;
export const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
export const divide=(a,b)=>{
 const d=b[0]**2+b[1]**2;
 return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];
};
export const solenoid=(z,length,radius)=>
 ((z+length/2)/Math.hypot(z+length/2,radius)-(z-length/2)/Math.hypot(z-length/2,radius))/2;
// Midpoint volume quadrature for a 4:1 prolate spheroid.
export const SLICES=Object.freeze(Array.from({length:7},(_,i)=>{
 const u=2*(i+.5)/7-1;return Object.freeze({u,z:u*16,volume:1-u*u});
}));
const volumeSum=SLICES.reduce((a,s)=>a+s.volume,0);
export const spatialWeight=z=>solenoid(z,CAL.driveLengthMM,CAL.driveRadiusMM)
 *solenoid(z,CAL.pickupLengthMM,CAL.pickupRadiusMM);
export const CENTER_FILL=SLICES.reduce((a,s)=>a+s.volume*spatialWeight(s.z),0)/volumeSum;
export const contactGain=(length,index)=>length/(length+10*(1/CAL.probeGains[index]-1));

export function makeSpecimen(seed) {
 let r=seed>>>0;
 const random=()=>{
  r=(r+0x6d2b79f5)>>>0;let t=r;
  t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 };
 // The first six draws preserve the original specimen and target.
 return Object.freeze({
  curieK:550+65*random(),curieConstantK:55+35*random(),
  magnetizationScaleAm:1400+600*random(),landauK:400+60*random(),
  backgroundChi:.045+.045*random(),offsetMV:.006+.009*random(),
  relaxationS:.0004+.00025*random(),cableGain:.87+.2*random(),
  cablePhase:.18+.65*random(),heatAsymmetry:.045+.025*random(),
  remanentAm:3+4*random(),noisePhase:2*Math.PI*random(),
  quadratureGain:.56+.18*random(),quadratureSkewRad:.24+.16*random()
 });
}

// Reversible Landau equilibrium, including the shape's demagnetizing field.
export function magnetization(T,H,p) {
 const a=T-p.curieK+CAL.demag*p.curieConstantK,b=p.landauK;
 const h=Math.abs(H)*p.curieConstantK/p.magnetizationScaleAm;
 let lo=Math.sqrt(Math.max(0,-a/b)),hi=Math.max(1,lo+1);
 while(a*hi+b*hi**3<h)hi*=2;
 for(let i=0;i<38;i++){
  const x=(lo+hi)/2;if(a*x+b*x**3<h)lo=x;else hi=x;
 }
 return (H<0?-1:1)*p.magnetizationScaleAm*(lo+hi)/2;
}
export function differentialChi(T,H,p) {
 const m=magnetization(T,H,p)/p.magnetizationScaleAm;
 return p.curieConstantK/(T-p.curieK+CAL.demag*p.curieConstantK+3*p.landauK*m*m);
}
const COS=Array.from({length:24},(_,i)=>Math.cos(2*Math.PI*(i+.5)/24));
export function fundamentalChi(T,acAm,biasAm,p) {
 if(acAm<1e-8)return differentialChi(T,biasAm,p);
 const amplitude=Math.SQRT2*acAm;
 return 2*COS.reduce((a,c)=>a+magnetization(T,biasAm+amplitude*c,p)*c,0)/(COS.length*amplitude);
}
export function coldTemperature(s) {return s.coldK;}
export function actualFields(s,p) {
 const ac=s.windingMM>0?0:s.acAm*1.027/(1+.00042*(s.coilK-CAL.ambientK));
 return {ac,bias:s.biasAm+p.remanentAm*(1-.0003*(s.coilK-CAL.ambientK))};
}
export function sampleResponse(s,p) {
 const field=actualFields(s,p),out=[0,0];
 for(const slice of SLICES){
  const z=s.axialMM+slice.z;
  const drive=solenoid(z,CAL.driveLengthMM,CAL.driveRadiusMM);
  const T=(s.sampleTopK+s.sampleBottomK)/2+slice.u*(s.sampleTopK-s.sampleBottomK)/2;
  const chi=fundamentalChi(T,field.ac*drive,field.bias,p);
  const wt=2*Math.PI*CAL.frequencyHz*p.relaxationS*(1+100/Math.max(18,Math.abs(T-p.curieK)));
  const weight=slice.volume*spatialWeight(z)/volumeSum;
  out[0]+=weight*chi/(1+wt*wt);out[1]-=weight*chi*wt/(1+wt*wt);
 }
 return out;
}
export function standardResponse(channel,temperatureK) {
 const c=CAL.standards[channel];
 if(!c)throw Error('Unknown induction standard');
 const omega=2*Math.PI*CAL.frequencyHz;
 const resistance=c.resistanceOhm*(1+CAL.standardResistanceTC*(temperatureK-CAL.standardReferenceK));
 const coupling=CAL.mu0*c.areaTurnsM2**2/CAL.standardVolumeM3;
 // Closed winding: induced emf = -d(Phi)/dt, moment = nA I.
 return divide([0,-omega*coupling],[resistance,omega*c.inductanceH]);
}
export function receiverResponse(signal,s,p) {
 const rotated=mul(signal,[Math.cos(s.phaseDeg*Math.PI/180),Math.sin(s.phaseDeg*Math.PI/180)]);
 const gain=p.quadratureGain*(1+.00045*(s.coilK-CAL.ambientK));
 const skew=p.quadratureSkewRad+.00032*(s.coilK-CAL.ambientK);
 // Two physical mixer references are not exactly orthogonal or equally amplified.
 return [rotated[0],gain*(rotated[1]*Math.cos(skew)+rotated[0]*Math.sin(skew))];
}
export function pickupComplex(s,p) {
 const field=actualFields(s,p),omega=2*Math.PI*CAL.frequencyHz;
 const phase=p.cablePhase+.0008*(s.coilK-CAL.ambientK);
 const transfer=divide([p.cableGain*Math.cos(phase),p.cableGain*Math.sin(phase)],
  [1,omega*.00011*(1+.002*(s.coilK-CAL.ambientK))]);
 const background=[p.backgroundChi+.000025*(s.blockTopK+s.blockBottomK-590),
  -.018-.000014*(s.coilK-295)];
 const chi=s.windingMM>0?[0,0]:s.channel==='sample'?sampleResponse(s,p):
  Object.hasOwn(CAL.standards,s.channel)?
   standardResponse(s.channel,coldTemperature(s)).map(x=>x*CENTER_FILL):[0,0];
 const signal=mul(transfer,[GAIN_MV*field.ac*(background[0]+chi[0]),
  GAIN_MV*field.ac*(background[1]+chi[1])]);
 signal[0]+=p.offsetMV;signal[1]-=.6*p.offsetMV;
 return receiverResponse(signal,s,p);
}
export function heaterPower(s) {
 const mean=(s.blockTopK+s.blockBottomK)/2;
 return s.heater?clamp(2*CAL.blockLoss*(s.setpointK-CAL.ambientK)
  +2*CAL.blockCapacity*(s.setpointK-mean)/CAL.controllerTau,0,CAL.maxPowerW):0;
}
export function heatDerivative(v,s,p) {
 const [bt,bb,st,sb,pt,pb,coil,cold]=v;
 const power=heaterPower({...s,blockTopK:bt,blockBottomK:bb});
 const split=clamp(s.trimW+p.heatAsymmetry*power,-power/2,power/2);
 const ct=CAL.sampleCoupling*(bt-st),cb=CAL.sampleCoupling*(bb-sb);
 const axial=CAL.axialCoupling*(st-sb),cross=CAL.blockCrossCoupling*(bt-bb);
 const probe=(sample,probe,index)=>{
  const length=s.contactMM??10,gain=contactGain(length,index);
  const tau=CAL.probeTau*(10+10*(1/CAL.probeGains[index]-1))
   /(length+10*(1/CAL.probeGains[index]-1));
  return (cold+gain*(sample-cold)-probe)/tau;
 };
 return [
  (power/2+split-CAL.blockLoss*(bt-295)-ct-cross-.003*(bt-cold))/CAL.blockCapacity,
  (power/2-split-CAL.blockLoss*(bb-295)-cb+cross-.003*(bb-cold))/CAL.blockCapacity,
  (ct-CAL.sampleLoss*(st-295)-axial)/CAL.sampleCapacity,
  (cb-CAL.sampleLoss*(sb-295)+axial)/CAL.sampleCapacity,
  probe(st,pt,0),probe(sb,pb,1),
  (295+.18*((bt+bb)/2-295)+.018*(s.windingMM>0?0:s.acAm*s.acAm)-coil)/42
   -.020*(coil-cold)/30,
  (.006*((bt+bb)/2-cold)+.020*(coil-cold)-2*(cold-295))/25
 ];
}
export function settle(s,seconds,p) {
 const n=Math.ceil(seconds/.5);if(!n)return;const dt=seconds/n;
 for(let i=0;i<n;i++){
  const v=[s.blockTopK,s.blockBottomK,s.sampleTopK,s.sampleBottomK,s.probeTopK,s.probeBottomK,s.coilK,s.coldK];
  const add=(k,f)=>v.map((x,j)=>x+f*dt*k[j]);
  const k1=heatDerivative(v,s,p),k2=heatDerivative(add(k1,.5),s,p);
  const k3=heatDerivative(add(k2,.5),s,p),k4=heatDerivative(add(k3,1),s,p);
  [s.blockTopK,s.blockBottomK,s.sampleTopK,s.sampleBottomK,s.probeTopK,s.probeBottomK,s.coilK,s.coldK]=
   v.map((x,j)=>x+dt*(k1[j]+2*k2[j]+2*k3[j]+k4[j])/6);
  s.t+=dt;
  // Magnetics are faster than the .5 s thermal mesh; update the actual integral at 2 Hz.
  const target=pickupComplex(s,p),alpha=-Math.expm1(-dt/CAL.meterTau);
  s.meterX+=(target[0]-s.meterX)*alpha;s.meterY+=(target[1]-s.meterY)*alpha;
 }
}
export const ptResistance=T=>CAL.ptR0*(1+CAL.ptA*(T-273.15)+CAL.ptB*(T-273.15)**2);
export function ptTemperature(R) {
 const c=1-R/CAL.ptR0;
 return 273.15-2*c/(CAL.ptA+Math.sqrt(CAL.ptA**2-4*CAL.ptB*c));
}
export function probeElectrical(s,p) {
 const T=s.sensor==='top'?s.probeTopK:s.sensor==='bottom'?s.probeBottomK:coldTemperature(s);
 const R=s.sensor==='short'?0:ptResistance(T);
 const current=s.polarity*.001*(1+.009*Math.sin(s.t/87+p.noisePhase));
 const lead=CAL.leadOhm*(1+.0039*(coldTemperature(s)-295));
 const emf=.014+.00016*(T-coldTemperature(s))+.001*Math.sin(s.t/51+p.noisePhase);
 return {
  sensorMV:1000*current*(R+lead)+emf+.00015*Math.sin(7.1*s.t+p.noisePhase),
  shuntMV:1000*current*CAL.shuntOhm
 };
}
// Native display values and the position of the axial vernier.
export function meterReading(s,p) {
 const range=CAL.ranges[s.range],e=probeElectrical(s,p),field=actualFields(s,p);
 const noise=.00022*Math.sin(s.t*8.31+p.noisePhase)+.00011*Math.sin(s.t*11.7);
 const x=s.meterX+noise,y=s.meterY+.0002*Math.sin(s.t*9.7+p.noisePhase);
 const overload=Math.max(Math.abs(x),Math.abs(y))>range.fullScaleMV;
 return {
  setpointK:quantize(s.setpointK,.1),trimW:quantize(s.trimW,.1),
  contactMM:quantize(s.contactMM??10,.1),
  sensor:s.sensor,polarity:s.polarity,sensorMV:quantize(e.sensorMV,.001),
  shuntMV:quantize(e.shuntMV,.001),axialMM:quantize(s.axialMM,.1),
  acCurrentMA:quantize(field.ac/CAL.fieldPerMA,.0001),hallAm:quantize(field.bias,.01),
  acAm:quantize(s.acAm,.01),biasAm:quantize(s.biasAm,.01),phaseDeg:quantize(s.phaseDeg,.1),
  xMV:overload?null:quantize(x,range.quantumMV),yMV:overload?null:quantize(y,range.quantumMV),
  overload,range:s.range,channel:s.channel,heater:s.heater,powerW:Math.round(heaterPower(s))
 };
}
