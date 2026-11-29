// Public operating specifications, printed on the conditioner. The actual
// manufactured parts below are NOT exposed through read(); a real CAL input
// provides independent measurements of their normalization and pole times.
export const CONDITIONING = Object.freeze({
 nominalXTauMS:Object.freeze([1.000,1.500]),
 nominalYTauMS:Object.freeze([2.700,4.700]),
 capacitorTolerance:.20,rcDCGain:1.000,resistanceKOhm:10.00,
 logSlopeV:1.000,kneeNominalV:1.00,kneeTolerance:.50,calibrationV:4.000,
});
const manufactured=Object.freeze({
 xTauMS:[.850,1.275],yTauMS:[3.105,5.405],xKneeV:1.35,yKneeV:.85,logSlopeV:1,
});
// An optional explicit circuit is for independent component-level tests, not
// an experiment configuration or public control. No specimen RNG is consumed.
export function createConditioner(input,circuit=manufactured) {
 return {v:[input.X,input.X,input.Y,input.Y],
  taus:[...circuit.xTauMS,...circuit.yTauMS].map(t=>t*.001),
  knees:[circuit.xKneeV,circuit.yKneeV],slope:circuit.logSlopeV,cross:circuit.cross??[0,0]};
}
export function conditionerOutput(s) {return {X:s.v[1],Y:s.v[3]};}
// For matched antiparallel diodes, I = 2 Is sinh(Vd/(nVT)). Buffered
// current drive and a calibrated gain give Vo = K asinh(Vf/(2 Is R)).
export function recordedOutput(s) {
 const x=s.slope*Math.asinh(s.v[1]/s.knees[0]),y=s.slope*Math.asinh(s.v[3]/s.knees[1]);
 // Finite off-diagonal conductance in the two-channel output summing network.
 return {X:x+s.cross[0]*y,Y:y+s.cross[1]*x};
}
export function advanceConditioner(s,before,after,dt) {
 if(!(dt>0&&Number.isFinite(dt)))throw Error('Invalid conditioner step');
 const mid={X:(before.X+after.X)/2,Y:(before.Y+after.Y)/2};
 const rate=(v,u)=>[(u.X-v[0])/s.taus[0],(v[0]-v[1])/s.taus[1],
  (u.Y-v[2])/s.taus[2],(v[2]-v[3])/s.taus[3]];
 const add=(a,k,f)=>a.map((v,i)=>v+dt*f*k[i]);
 const a=s.v,k1=rate(a,before),k2=rate(add(a,k1,.5),mid),
  k3=rate(add(a,k2,.5),mid),k4=rate(add(a,k3,1),after);
 s.v=a.map((v,i)=>v+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6);
 return s;
}
// The CAL selector supplies a synchronous 0 <-> 4.000 V standard to both
// RC inputs. Split at real clock edges instead of smearing an input step
// across a material integration interval. Neither selector nor HOLD resets
// capacitor charges; the specimen continues its independent driven evolution.
export function advanceCalibration(s,phase0,phase1,dt,level=CONDITIONING.calibrationV,axis='both') {
 if(!(phase1>phase0&&dt>0))throw Error('Invalid calibration clock interval');
 let p=phase0;
 while(p<phase1-1e-13){
  const half=Math.floor((p+1e-10)/Math.PI),edge=(half+1)*Math.PI;
  const end=Math.min(edge,phase1),duration=dt*(end-p)/(phase1-phase0);
  const v=(half%2===0)?level:0;
  const input={X:axis==='y'?0:v,Y:axis==='x'?0:v};
  if(duration>0)advanceConditioner(s,input,input,duration);
  p=end;
 }
}
