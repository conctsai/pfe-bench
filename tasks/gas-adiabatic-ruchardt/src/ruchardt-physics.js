import {RG, AREA_M2, EQUILIBRIUM_VOLUME_M3, PLENUM_VOLUME_M3, BALL_LIMITS_MM} from './ruchardt-geometry.js';

export const MAX_STEP_S=.0005;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// nR and T are separate state variables. Newtonian heat exchange does not
// substitute an "effective gamma" for the specimen's heat-capacity ratio.
export function createRuchardtModel({gamma,ambientKPa,damping=2.3,quadraticDrag=70,
 thermalS=.28,displacementMm=0,velocityMps=0,held=true,extraOpen=true}) {
 if(![gamma,ambientKPa,damping,quadraticDrag,thermalS,displacementMm,velocityMps].every(Number.isFinite)||
  gamma<=1||gamma>2||ambientKPa<=0||damping<0||quadraticDrag<0||thermalS<=0||
  displacementMm<BALL_LIMITS_MM.min||displacementMm>BALL_LIMITS_MM.max) throw Error('Nonphysical gas spring');
 const m=RG.ball.massG*.001,A=AREA_M2,Tw=293.15,pa=ambientKPa*1000;
 const pe=pa+m*RG.gravity/A,mainV=EQUILIBRIUM_VOLUME_M3,extraV=PLENUM_VOLUME_M3;
 let x=displacementMm*.001,v=held?0:velocityMps,T=Tw,t=0;
 let carriage=clamp(displacementMm,RG.launcher.min,RG.launcher.max)*.001;
 if(held)x=carriage;
 let C=pe*(mainV+(extraOpen?extraV:0))/Tw,extraC=pe*extraV/Tw,extraT=Tw;
 let catchArmed=false,collisions=0;
 const V=q=>mainV+(extraOpen?extraV:0)+A*q;
 const pressure=(q,temp)=>C*temp/V(q);
 function derivative(s) {
  const [q,u,temp]=s,p=pressure(q,temp);
  return [u,(A*(p-pa)-m*RG.gravity)/m-2*damping*u-quadraticDrag*u*Math.abs(u),
   -(gamma-1)*temp*A*u/V(q)-(temp-Tw)/thermalS];
 }
 function rk(s,h) {
  const a=derivative(s),b=derivative(s.map((z,i)=>z+h*a[i]/2));
  const c=derivative(s.map((z,i)=>z+h*b[i]/2)),d=derivative(s.map((z,i)=>z+h*c[i]));
  return s.map((z,i)=>z+h*(a[i]+2*b[i]+2*c[i]+d[i])/6);
 }
 function step(h) {
  if(held){T=Tw+(T-Tw)*Math.exp(-h/thermalS);t+=h;return;}
  let remaining=h;
  for(let guard=0;remaining>1e-13;guard++){
   if(guard>8)throw Error('Unresolved contact');
   const next=rk([x,v,T],remaining);
   let boundary,capture=false;
   if(next[0]<BALL_LIMITS_MM.min*.001)boundary=BALL_LIMITS_MM.min*.001;
   if(next[0]>BALL_LIMITS_MM.max*.001)boundary=BALL_LIMITS_MM.max*.001;
   if(catchArmed&&(x-carriage)*(next[0]-carriage)<=0&&x!==next[0]){
    boundary=carriage;capture=true;
   }
   if(boundary===undefined){[x,v,T]=next;t+=remaining;return;}
   let lo=0,hi=remaining;
   for(let i=0;i<36;i++){
    const dt=(lo+hi)/2,q=rk([x,v,T],dt)[0];
    if((q<boundary)===(next[0]>x))lo=dt;else hi=dt;
   }
   const dt=(lo+hi)/2,at=rk([x,v,T],dt);
   x=boundary;T=at[2];t+=dt;remaining-=dt;
   if(capture){held=true;catchArmed=false;v=0;}
   else{v=-RG.stops.restitution*at[1];collisions++;}
   if(held){T=Tw+(T-Tw)*Math.exp(-remaining/thermalS);t+=remaining;return;}
  }
 }
 function advance(seconds,onSample) {
  if(!Number.isFinite(seconds)||seconds<0||seconds>60)throw Error('Invalid seconds');
  const n=Math.ceil(seconds/MAX_STEP_S),h=n?seconds/n:0,end=t+seconds;
  for(let i=0;i<n;i++){
   step(h);extraT=Tw+(extraT-Tw)*Math.exp(-h/thermalS);onSample?.(sample(),h);
  }
  t=end;
  if(![x,v,T,t,pressure(x,T)].every(Number.isFinite)||V(x)<=0||T<=0)throw Error('Nonphysical state');
 }
 function setCarriage(mm) {
  if(!Number.isFinite(mm))throw Error('Invalid carriage');
  carriage=clamp(mm,RG.launcher.min,RG.launcher.max)*.001;
  // The latched lead screw is quasistatic, not an instantaneous compression
  // actuator. Moving the external magnet cannot move a free sphere.
  if(held){x=carriage;v=0;T=Tw;}
 }
 function latch() {
  if(held)held=false;
  else if(Math.abs(x-carriage)<1e-12){held=true;catchArmed=false;v=0;}
  else catchArmed=!catchArmed;
 }
 function setExtraOpen(open) {
  if(typeof open!=='boolean')throw Error('Invalid valve');
  if(open===extraOpen)return;
  if(open){T=(C*T+extraC*extraT)/(C+extraC);C+=extraC;}
  else{extraC=C*extraV/V(x);C-=extraC;extraT=T;}
  extraOpen=open;
 }
 function sample() {
  return {timeS:t,displacementMm:x*1000,velocityMps:v,temperatureK:T,wallK:Tw,
   pressurePa:pressure(x,T),volumeM3:V(x),gasConstantJPerK:C,carriageMm:carriage*1000,
   held,catchArmed,collisions,extraOpen};
 }
 return {advance,setCarriage,latch,setExtraOpen,sample};
}

// Finite-conjugate projection, electrical pickup and a pressure RC stage.
// The zero/head calibrator and independent quartz reference use the same ADC.
export function createSignalModel({opticalOffset,opticalGain,pressureOffset,pressureGain,
 pickup,clockFactor,responseS=RG.recorder.responseS,noiseSeed=1},controls) {
 if(![opticalOffset,opticalGain,pressureOffset,pressureGain,pickup,clockFactor,responseS].every(Number.isFinite)||
  responseS<=0)
  throw Error('Invalid electronics');
 let a=noiseSeed>>>0,filtered=0,lastTarget=0;
 const random=()=>{a=(1664525*a+1013904223)>>>0;return a/4294967296-.5;};
 function optical(x) {
  const angle=controls.pitchDeg*Math.PI/180,d=controls.distanceMm;
  return opticalOffset+opticalGain*x*Math.cos(angle)/(1+x*Math.sin(angle)/d);
 }
 function target(s) {
  const input=controls.source===1?0:controls.source===2?
   RG.head.density*RG.gravity*controls.headMm*.001:s.pressurePa-controls.ambientKPa*1000;
  return pressureOffset+pressureGain*input+pickup*optical(s.displacementMm);
 }
 function initialize(s){filtered=lastTarget=target(s);}
 function inputChanged(s){lastTarget=target(s);}
 function advance(s,h){
  const now=target(s),z=h/responseS,one=-Math.expm1(-z);
  filtered=(1-one)*filtered+one*lastTarget+(now-lastTarget)*(1-one/z);
  lastTarget=now;
 }
 const digitize=x=>clamp(Math.round(x/RG.recorder.quantumV)*RG.recorder.quantumV,-6.5536,6.5534);
 function read(s) {
  const ref=Math.sin(2*Math.PI*5*(s.timeS-controls.syncS));
  return [digitize(optical(s.displacementMm)+random()*.00012),
   digitize((controls.source===3?ref:filtered)+random()*.00012)];
 }
 return {advance,initialize,inputChanged,read,clockFactor};
}
