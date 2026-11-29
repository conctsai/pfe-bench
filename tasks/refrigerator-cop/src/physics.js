// SI throughout: deg C at the ports, kelvin inside the Peltier term.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, step) => Number((Math.round(x / step) * step).toFixed(8));

// Lumped, constant-property thermoelectric refrigerator. The hot heat flow
// includes BOTH the heat removed from the cold reservoir and terminal work.
export function thermoelectric(coldC, hotC, currentA, device) {
 const {alpha, resistance, conductance} = device;
 const delta = hotC - coldC;
 const voltageV = resistance * currentA + alpha * delta;
 const inputW = voltageV * currentA;
 const removedW = alpha * currentA * (coldC + 273.15)
  - .5 * resistance * currentA ** 2 - conductance * delta;
 return {voltageV, currentA, inputW, removedW, rejectedW: removedW + inputW};
}

// Natural-convection heat leak grows as |delta T|^(5/4), preserving direction
// and zero heat flow at equal temperature. Legacy insulated blocks retain n=1.
export function convectionBasis(delta,exponent=1){return Math.sign(delta)*Math.abs(delta)**exponent;}
export function environmentalLeak(p,coldC){return p.leakWPerK*convectionBasis(p.ambientC-coldC,p.leakExponent??1);}
export const RTD={r0:100,a:.0039083,b:-.0000005775};
export const rtdResistance=t=>RTD.r0*(1+RTD.a*t+RTD.b*t*t);
export function radiation(p,coldC){
 return (p.emissivity??0)*(p.radiatingArea??0)*5.670374419e-8*((p.ambientC+273.15)**4-(coldC+273.15)**4);
}
export function jacketEquilibrium(p,coldC){
 return (p.jacketAmbient*p.ambientC+p.jacketBond*coldC)/(p.jacketAmbient+p.jacketBond);
}
export const CONTACT={seatMm:.8,area:.002904,airK:.026,emissivity:.16,widthMm:44};
export const THERMAL_REFERENCE={conductance:4,capacity:6};
export function contactGeometry(setting){
 return {gapMm:Math.max(0,setting-CONTACT.seatMm),
  compressionMm:Math.max(0,CONTACT.seatMm-setting)};
}
export function rectangleViewFactor(width,height,gap){
 if(gap<=0)return 1;
 const x=width/gap,y=height/gap;
 return 2/(Math.PI*x*y)*(.5*Math.log((1+x*x)*(1+y*y)/(1+x*x+y*y))
  +x*Math.sqrt(1+y*y)*Math.atan(x/Math.sqrt(1+y*y))
  +y*Math.sqrt(1+x*x)*Math.atan(y/Math.sqrt(1+x*x))
  -x*Math.atan(x)-y*Math.atan(y));
}
export function gapHeat(coldC,faceC,gapMm){
 const {area,airK,emissivity,widthMm}=CONTACT;
 const gas=airK*area/(gapMm*.001+airK*area/4);
 const view=rectangleViewFactor(widthMm,area*1e6/widthMm,gapMm);
 return gas*(coldC-faceC)+emissivity*area*view
  *5.670374419e-8*((coldC+273.15)**4-(faceC+273.15)**4);
}
export function contactHeat(coldC,faceC,setting){
 const {gapMm,compressionMm}=contactGeometry(setting);
 if(gapMm>0)return gapHeat(coldC,faceC,gapMm);
 // Hertzian asperity area grows with compressive force to the 2/3 power.
 const conductance=4+20*(compressionMm/CONTACT.seatMm)**(2/3);
 return conductance*(coldC-faceC);
}
export function seriesTransport(coldC,junctionC,hotC,currentA,p){
 const segments=p.legs.map((leg,i)=>{
  const c=i?junctionC:coldC,h=i?hotC:junctionC,mean=(c+h)/2-20;
  return thermoelectric(c,h,currentA,{
   alpha:leg.alpha,resistance:leg.resistance*Math.exp(leg.resistanceTempco*mean),
   conductance:leg.conductance*Math.exp(leg.conductanceTempco*mean)});
 });
 const [a,b]=segments,voltageV=a.voltageV+b.voltageV;
 return {currentA,voltageV,inputW:currentA*voltageV,
  removedW:a.removedW,rejectedW:b.rejectedW,junctionW:a.rejectedW-b.removedW};
}
export function heatFlows(s, p) {
 const current = s.coolerOn ? (p.hardening?p.driveGain*s.driveA+p.driveZero:s.driveA) : 0;
 const te = p.legs?seriesTransport(s.faceColdC,s.junctionC,s.faceHotC,current,p):
  thermoelectric(s.coldC, s.hotC, current, p.device);
 const heaterSourceV = s.heaterOn ? s.heaterV : 0;
 const heaterResistance=p.heaterOhm*(1+(p.heaterTempco??0)*((s.cartridgeC??s.coldC)-20));
 const heaterA = heaterSourceV / (heaterResistance+(p.heaterLeadOhm??0));
 const heaterV=heaterA*heaterResistance;
 const heaterW = heaterV * heaterA;
 const radiationW=radiation(p,s.coldC);
 const jacketW=p.hardening?p.jacketBond*(s.jacketC-s.coldC):0;
 const leakW=environmentalLeak(p,s.coldC)+radiationW+jacketW;
 const contactW=p.hardening?p.heaterBond*(s.cartridgeC-s.coldC):heaterW;
 const sinkW = p.sinkWPerK * (s.hotC - p.ambientC);
 const referenceW=p.legs?THERMAL_REFERENCE.conductance*(s.coldC-s.linkC):te.removedW;
 const coldContactW=p.legs?contactHeat(s.linkC,s.faceColdC,s.contactMm):te.removedW;
 const hotContactW=p.legs?p.hotBond*(s.faceHotC-s.hotC):te.rejectedW;
 return {...te, heaterV, heaterA, heaterW, heaterSourceV,leakW, sinkW,radiationW,jacketW,contactW,
  referenceW,coldContactW,hotContactW,
  sourceV:te.voltageV+current*(p.tecLeadOhm??0),
  coldRate: (contactW + leakW - referenceW) / p.coldCapacity,
  hotRate: (hotContactW - sinkW) / p.hotCapacity,
  faceColdRate:p.legs?(coldContactW-te.removedW)/p.faceColdCapacity:0,
  faceHotRate:p.legs?(te.rejectedW-hotContactW)/p.faceHotCapacity:0,
  junctionRate:p.legs?te.junctionW/p.junctionCapacity:0,
  linkRate:p.legs?(referenceW-coldContactW)/THERMAL_REFERENCE.capacity:0,
  cartridgeRate:p.hardening?(heaterW-contactW)/p.cartridgeCapacity:0,
  jacketRate:p.hardening?(p.jacketAmbient*(p.ambientC-s.jacketC)-jacketW)/p.jacketCapacity:0};
}

// Midpoint integration, <= 0.25 s steps. All interaction time is explicit.
// No snapping temperatures to their equilibria or hidden thermostat.
export function integrate(s, seconds, p) {
 let left = seconds;
 while (left > 1e-9) {
  const dt = Math.min(p.legs ? .1 : .25, left), a = heatFlows(s, p);
  const mid = {...s, coldC: s.coldC + a.coldRate * dt / 2,
   hotC: s.hotC + a.hotRate * dt / 2};
  if(p.hardening){
   mid.cartridgeC=s.cartridgeC+a.cartridgeRate*dt/2;
   mid.jacketC=s.jacketC+a.jacketRate*dt/2;
   mid.sensors=s.sensors.map((v,i)=>v+(sensorTemperatures(s,p)[i]-v)*dt/(2*p.sensorTau));
  }
  if(p.legs)for(const [key,rate] of [['faceColdC','faceColdRate'],['faceHotC','faceHotRate'],['junctionC','junctionRate'],['linkC','linkRate']])
   mid[key]=s[key]+a[rate]*dt/2;
  const b = heatFlows(mid, p);
  s.coldC += b.coldRate * dt;
  s.hotC += b.hotRate * dt;
  if(p.hardening){
   s.cartridgeC+=b.cartridgeRate*dt;s.jacketC+=b.jacketRate*dt;
   const temperatures=sensorTemperatures(mid,p);
   s.sensors=s.sensors.map((v,i)=>v+(temperatures[i]-mid.sensors[i])*dt/p.sensorTau);
  }
  if(p.legs)for(const [key,rate] of [['faceColdC','faceColdRate'],['faceHotC','faceHotRate'],['junctionC','junctionRate'],['linkC','linkRate']])
   s[key]+=b[rate]*dt;
  left -= dt;
 }
 return s;
}

// Analytical equilibrium at the ENGRAVED operating point. Used for device
// calibration/grading and independent tests; never passed to the policy.
export function markedEquilibrium(p) {
 if(p.legs){
  // Independent closure-private equilibrium solve. The public reference uses
  // substitution calorimetry, not this solver or its fitted specimen values.
  const c=p.markC,I=p.markA;
  let x=c-1,m=(c+p.ambientC)/2,y=p.ambientC+8;
  const residual=v=>{
   const te=seriesTransport(...v,I,p),h=p.ambientC+te.rejectedW/p.sinkWPerK;
   const linkC=c-te.removedW/THERMAL_REFERENCE.conductance;
   return [contactHeat(linkC,v[0],0)-te.removedW,te.junctionW,te.rejectedW-p.hotBond*(v[2]-h)];
  };
  for(let n=0;n<40;n++){
   const v=[x,m,y],r=residual(v);
   if(Math.max(...r.map(Math.abs))<1e-10)break;
   const matrix=r.map((a,i)=>[0,0,0,a]);
   for(let j=0;j<3;j++){
    const u=[...v];u[j]+=.0001;const b=residual(u);
    for(let i=0;i<3;i++)matrix[i][j]=(b[i]-r[i])/.0001;
   }
   for(let j=0;j<3;j++){
    const pivot=matrix[j][j];
    for(let k=j;k<4;k++)matrix[j][k]/=pivot;
    for(let i=0;i<3;i++)if(i!==j){
     const factor=matrix[i][j];for(let k=j;k<4;k++)matrix[i][k]-=factor*matrix[j][k];
    }
   }
   [x,m,y]=v.map((a,i)=>a-matrix[i][3]);
  }
  const te=seriesTransport(x,m,y,I,p),hotC=p.ambientC+te.rejectedW/p.sinkWPerK;
  const jacketC=jacketEquilibrium(p,c);
  const heaterW=te.removedW-environmentalLeak(p,c)-radiation(p,c)-p.jacketBond*(jacketC-c);
  const cartridgeC=c+heaterW/p.heaterBond,Rh=p.heaterOhm*(1+p.heaterTempco*(cartridgeC-20));
  return {coldC:c,hotC,linkC:c-te.removedW/THERMAL_REFERENCE.conductance,
   faceColdC:x,junctionC:m,faceHotC:y,jacketC,cartridgeC,heaterW,
   heaterSourceV:Math.sqrt(Math.max(0,heaterW/Rh))*(Rh+p.heaterLeadOhm),
   ...te,cop:te.removedW/te.inputW};
 }
 const coldC = p.markC, I = p.markA;
 const {alpha: a, resistance: R, conductance: K} = p.device;
 const hotC = (a * I * 273.15 + .5 * R * I * I
  + K * coldC + p.sinkWPerK * p.ambientC)
  / (p.sinkWPerK + K - a * I);
 const te = thermoelectric(coldC, hotC, I, p.device);
 const jacketC=p.hardening?jacketEquilibrium(p,coldC):coldC;
 const heaterW = te.removedW-environmentalLeak(p,coldC)-radiation(p,coldC)
  -(p.hardening?p.jacketBond*(jacketC-coldC):0);
 const cartridgeC=p.hardening?coldC+heaterW/p.heaterBond:coldC;
 const Rh=p.heaterOhm*(1+(p.heaterTempco??0)*(cartridgeC-20));
 return {coldC, hotC, heaterW, heaterV: Math.sqrt(Math.max(0, heaterW * p.heaterOhm)),
  cartridgeC,jacketC,heaterSourceV:Math.sqrt(Math.max(0,heaterW/Rh))*(Rh+(p.heaterLeadOhm??0)),
  ...te, cop: te.removedW / te.inputW};
}

export const CHANNELS=['C','H','A','F','J','L','X','M','Y','R100','R115'];
export const MODES=['SOURCE','LOAD','ZERO','REF1','REF2','UREF','IREF'];
export const sensorTemperatures=(s,p)=>[s.coldC,s.hotC,p.ambientC,s.cartridgeC,s.jacketC,
  ...(p.legs?[s.linkC,s.faceColdC,s.junctionC,s.faceHotC]:[])];
export const meterResponse=(value,c)=>c[0]+c[1]*value+c[2]*value*value;
export function capture(s,p){
 const f=heatFlows(s,p),mode=s.meterMode;
 let values=mode===0?[f.sourceV,f.currentA,f.heaterSourceV,f.heaterA]:
  mode===1?[f.voltageV,f.currentA,f.heaterV,f.heaterA]:
  mode===2?[0,0,0,0]:mode===3?[2.5,.5,2.5,.5]:mode===4?[10,2,10,2]:
  mode===5?[10,0,10,0]:[0,2,0,2];
 const noise=(channel,amplitude)=>amplitude*Math.sin((s.t+1)*1.713+p.noisePhase+channel*2.173);
 values=values.map((v,i)=>quantize(meterResponse(v,p.meters[i])+(p.meterCross?.[i]??0)*values[i^1]
  +noise(i,i%2?.00012:.0015),i%2?.001:.01));
 const name=CHANNELS[s.sensorChannel];
 const resistance=name==='R100'?100:name==='R115'?115:rtdResistance(s.sensors[s.sensorChannel]);
 s.held={rawR:quantize(p.rtdZero+p.rtdGain*resistance+noise(7,.0008),.001),
  rawTecV:values[0],rawTecA:values[1],rawHeaterV:values[2],rawHeaterA:values[3],
  capturedS:quantize(s.t,.1),capturedChannel:CHANNELS[s.sensorChannel],capturedMode:MODES[mode]};
 return s.held;
}
export function displayed(s, p) {
 if(p.hardening)return {...s.held,driveSetA:s.driveA,heaterSetV:s.heaterV,
  coolerOn:s.coolerOn,heaterOn:s.heaterOn,sensorChannel:s.sensorChannel,meterMode:s.meterMode,
  channel:CHANNELS[s.sensorChannel],mode:MODES[s.meterMode],elapsedS:quantize(s.t,.1),
  markC:p.markC,markA:p.markA,hardening:true,
  contactSetMm:s.contactMm,markContactMm:0};
 const f = heatFlows(s, p);
 // These are exactly the numbers painted on the native instrument screens.
 return {coldC: quantize(s.coldC, .01), hotC: quantize(s.hotC, .01),
  ambientC: quantize(p.ambientC, .01),
  coolerV: quantize(f.voltageV, .01), coolerA: quantize(f.currentA, .001),
  heaterV: quantize(f.heaterV, .01), heaterA: quantize(f.heaterA, .001),
  driveSetA: quantize(s.driveA, .01), heaterSetV: quantize(s.heaterV, .01),
  coolerOn: s.coolerOn, heaterOn: s.heaterOn,
  markC:p.markC,markA:p.markA,hardening:p.hardening??false,leakExponent:p.leakExponent??1,
  ...(p.hardening?{}:{leakWPerK:p.leakWPerK}),
  coldCapacity: p.coldCapacity, hotCapacity: p.hotCapacity,
  elapsedS: quantize(s.t, 1)};
}
