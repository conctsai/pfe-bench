import {clamp,observedRate,ACTIVATED_HALF_LIVES} from './physics.js';
import {H} from './coupled-geometry.js';

export const CERT = Object.freeze({
 referenceHz:1000,frequencyTolerancePPM:20,referenceV:1,
 referenceToleranceV:.00005,midReferenceV:.5,
 shutterThicknessMm:1,attenuationPerMm:Object.freeze({A:2.5,B:3.8}),
 hvSlopeV:180,plateauMinV:900,plateauMaxV:1050,
 halfLivesS:ACTIVATED_HALF_LIVES,chargeC:.8e-9,capacitanceF:40e-9,
 resistanceOhm:15e6,monitorTimeS:.12,warmupTimeS:35,
 rippleHz:50,couplingCapacitanceF:15e-9,meterApertureS:.1,
 scopeTimeResolutionMs:.1
});
const collectionCache=new Map();
function solidAngle(distance,angle,aim,sign=-1,energy='A') {
 const sourceX=sign*H.sourceOffset;
 const tilt=-sign*aim*Math.PI/180,co=Math.cos(tilt),si=Math.sin(tilt);
 const phi=(90-angle)*Math.PI/180,hx=-6+6*Math.cos(phi),hy=6*Math.sin(phi);
 let sum=0;
 // Rays leave the rendered finite active spot, cross both rotor faces, and
 // arrive at the actual end-window disk. The gimbal angle is manually set.
 for(let ir=0;ir<3;ir++)for(let ia=0;ia<16;ia++) {
  const radius=H.activeRadius*(ir+.5)/3,azimuth=2*Math.PI*(ia+.5)/16;
  const px=radius*Math.cos(azimuth),py=radius*Math.sin(azimuth),pz=H.activeHeight;
  const sx=sourceX+co*px+si*pz,sz=-distance-si*px+co*pz;
  for(let jr=0;jr<12;jr++)for(let ja=0;ja<64;ja++) {
   const r=H.windowRadius*(jr+.5)/12,alpha=2*Math.PI*(ja+.5)/64;
   const wx=r*Math.cos(alpha),wy=r*Math.sin(alpha),dx=wx-sx,dy=wy-py,dz=-sz;
   const tx=co*(wx-sourceX)-si*distance,tz=si*(wx-sourceX)+co*distance;
   const length=Math.hypot(dx,dy,dz),cosine=Math.max(.05,(tz-pz)/length);
   let thickness=3*CERT.shutterThicknessMm;
   if(tz>9) {
    const inside=z=>{
     const fraction=(z-pz)/(tz-pz);
     return Math.hypot(px+fraction*(tx-px)-hx,py+fraction*(wy-py)-hy)<=H.rotorHoleRadius;
    };
    const cover=z=>{
     const fraction=(z-pz)/(tz-pz);
     return Math.hypot(px+fraction*(tx-px),py+fraction*(wy-py))<=H.rotorHoleRadius;
    };
    thickness=CERT.shutterThicknessMm*(
     Number(!(cover(5)&&cover(6)))+Number(!(cover(8)&&cover(9)))+
     Number(!(inside(6.5)&&inside(7.5))));
   }
   const transmission=Math.exp(-CERT.attenuationPerMm[energy]*thickness/cosine);
   sum+=transmission*dz/(dx*dx+dy*dy+dz*dz)**1.5
    *r*(H.windowRadius/12)*(2*Math.PI/64)*radius;
  }
 }
 return sum;
}
let referenceSolidAngle;
export function sourceCollection(distance,angle,aim,sign=-1,energy='A') {
 const key=[distance,angle,aim,sign,energy].join(':');
 if(collectionCache.has(key))return collectionCache.get(key);
 referenceSolidAngle??=solidAngle(40,90,Math.atan2(H.sourceOffset,40)*180/Math.PI);
 const value=solidAngle(distance,angle,aim,sign,energy)/referenceSolidAngle;
 if(collectionCache.size>=256)collectionCache.clear();
 collectionCache.set(key,value);return value;
}
export function shutterTransmission(angle,distance=40,energy='A') {
 const aim=Math.atan2(H.sourceOffset,distance)*180/Math.PI;
 return sourceCollection(distance,angle,aim,-1,energy)/sourceCollection(distance,90,aim,-1,energy);
}
export const efficiency=u=>clamp((u-650)/250,0,1)**2;
export const recoveryFactor=u=>Math.exp((950-u)/CERT.hvSlopeV);
export function rippleResponse(driverV,phase) {
 const w=2*Math.PI*CERT.rippleHz,rc=CERT.resistanceOhm*CERT.capacitanceF;
 return {amplitude:driverV*CERT.couplingCapacitanceF/CERT.capacitanceF*w*rc/Math.hypot(1,w*rc),
  phase:phase+Math.atan(1/(w*rc))};
}

// The RC circuit and the monitor filter evolve analytically between arrivals.
// Each accepted avalanche discharges the actual capacitor, not a displayed mean.
export function circuitStep(u,m,source,warm,seconds) {
 const rc=CERT.resistanceOhm*CERT.capacitanceF,tm=CERT.monitorTimeS,tw=CERT.warmupTimeS;
 const a=u-source+warm*tw/(tw-rc),b=-warm*tw/(tw-rc);
 const er=Math.exp(-seconds/rc),em=Math.exp(-seconds/tm),ew=Math.exp(-seconds/tw);
 return {u:source+a*er+b*ew,
  m:source+(m-source)*em+a*rc/(rc-tm)*(er-em)+b*tw/(tw-tm)*(ew-em)};
}
export function coupledStream(specimen,nuisance,random,initialVoltage) {
 const electricalScale=specimen.voltageScale??1,tapRatio=(nuisance.dividerGain??1)/1000;
 let time=0,u=initialVoltage,m=initialVoltage,readyAt=-Infinity,nextAt=Infinity,ceiling=0;
 let a=0,b=0,source=initialVoltage,enabled=true;
 const w=2*Math.PI*CERT.rippleHz,ripple=rippleResponse(nuisance.driverV??0,nuisance.ripplePhase??0);
 const angle=t=>w*t+ripple.phase;
 const ac=t=>enabled?ripple.amplitude*Math.sin(angle(t)):0;
 const acMonitor=t=>enabled?ripple.amplitude/Math.hypot(1,w*CERT.monitorTimeS)
  *Math.sin(angle(t)-Math.atan(w*CERT.monitorTimeS)):0;
 const acScope=t=>ac(t)-acMonitor(t);
 const rate=t=>specimen.background+a*Math.exp(-Math.LN2*t/ACTIVATED_HALF_LIVES.A)
  +b*Math.exp(-Math.LN2*t/ACTIVATED_HALF_LIVES.B);
 function evolve(end) {
  const r=circuitStep(u,m,source,enabled?70*electricalScale*Math.exp(-time/CERT.warmupTimeS):0,end-time);
  u=r.u;m=r.m;time=end;
 }
 function configure(settings) {
  enabled=settings.power;
  source=enabled?settings.voltageV*nuisance.supplyGain+nuisance.supplyOffset:0;
  a=specimen.a*sourceCollection(settings.distanceAmm,settings.shutterAdeg,settings.aimAdeg??0);
  b=specimen.b*sourceCollection(settings.distanceBmm,settings.shutterBdeg,settings.aimBdeg??0,1,'B');
  ceiling=enabled?rate(time):0;
  nextAt=ceiling>0?time-Math.log(random())/ceiling:Infinity;
 }
 return {
  configure,
  advance(seconds) {
   const end=time+seconds;let count=0;
   while(nextAt<end) {
    evolve(nextAt);
    const tubeVoltage=u+ac(time);
    if(random()*ceiling<rate(time)*efficiency(tubeVoltage/electricalScale)&&time>=readyAt) {
     count++;readyAt=time+specimen.deadSeconds*Math.exp((950-tubeVoltage)/(CERT.hvSlopeV*electricalScale));
     u-=CERT.chargeC*electricalScale/CERT.capacitanceF;
    }
    nextAt+=-Math.log(random())/ceiling;
   }
   evolve(end);return count;
  },
  monitor:()=>m,
  scopeVoltage:()=>(u-m+acScope(time))*tapRatio,
  nextTrigger(level) {
   const amplitude=ripple.amplitude*w*CERT.monitorTimeS/Math.hypot(1,w*CERT.monitorTimeS);
   const threshold=level/tapRatio-(u-m);
   if(!enabled||amplitude===0||Math.abs(threshold)>=amplitude)return Infinity;
   const target=Math.asin(threshold/amplitude);
   const phase=ripple.phase+Math.atan(1/(w*CERT.monitorTimeS));
   let cycle=Math.ceil((w*time+phase-target)/(2*Math.PI));
   let t=(target+cycle*2*Math.PI-phase)/w;
   if(t<=time+1e-9)t+=2*Math.PI/w;
   return t;
  },
  // Independent unit tests only; never returned by world.read or the renderer.
  inspect:()=>({time,u,m,tubeVoltage:u+ac(time),readyAt,nextAt})
 };
}

function linear3(matrix,vector) {
 const a=matrix.map((row,i)=>[...row,vector[i]]);
 for(let k=0;k<3;k++) {
  let pivot=k;
  for(let j=k+1;j<3;j++)if(Math.abs(a[j][k])>Math.abs(a[pivot][k]))pivot=j;
  [a[k],a[pivot]]=[a[pivot],a[k]];
  if(Math.abs(a[k][k])<1e-18)throw Error('Unresolved independent channels');
  const d=a[k][k];for(let i=k;i<4;i++)a[k][i]/=d;
  for(let j=0;j<3;j++)if(j!==k) {
   const v=a[j][k];for(let i=k;i<4;i++)a[j][i]-=v*a[k][i];
  }
 }
 return a.map(row=>row[3]);
}

// Inverse reduction from raw count gates and traceable electrical calibration.
// Every supplied curve and calibration constant is observable on the apparatus.
const gateCache=new WeakMap();
function gateNodes(record) {
 if(gateCache.has(record))return gateCache.get(record);
 const nodes=[],n=96,phases=64,dt=record.T/n;
 for(let j=0;j<=n;j++) {
  const t=j*dt,age=record.startS+t;
  let k=1;
  while(k<record.voltages.length-1&&record.voltages[k][0]<t)k++;
  const [t0,u0]=record.voltages[k-1],[t1,u1]=record.voltages[k];
  const mean=u0+(u1-u0)*clamp((t-t0)/(t1-t0),0,1);
  const basis=[1,record.transmissionA*Math.exp(-Math.LN2*age/ACTIVATED_HALF_LIVES.A),
   record.transmissionB*Math.exp(-Math.LN2*age/ACTIVATED_HALF_LIVES.B)];
  const weight=(j===0||j===n?1:j%2?4:2)/(3*n*phases);
  for(let p=0;p<phases;p++) {
   const u=mean+(record.rippleV??0)*Math.sin(2*Math.PI*(p+.5)/phases);
   const eta=clamp((u-(record.kneeV??650))/((record.plateauV??900)-(record.kneeV??650)),0,1)**2;
   nodes.push({basis:basis.map(x=>x*eta),recovery:Math.exp((950-u)/(record.slopeV??CERT.hvSlopeV)),weight});
  }
 }
 gateCache.set(record,nodes);return nodes;
}
export function gatePrediction(record,amplitudes,tau,derivatives=false) {
 let value=0,jac=[0,0,0];
 for(const {basis,recovery:factor,weight} of gateNodes(record)) {
  const lambda=basis.reduce((s,x,i)=>s+x*amplitudes[i],0);
  const recovery=tau*factor;
  value+=weight*observedRate(lambda,recovery);
  if(derivatives)jac=jac.map((x,i)=>x+weight*basis[i]/(1+lambda*recovery)**2);
 }
 return derivatives?{value,jac}:value;
}
export function coupledDeadTime(records) {
 const first=records.slice(0,3),actual=records.map(r=>r.N/r.T);
 const basis=first.map(r=>[1,r.transmissionA*Math.exp(-Math.LN2*(r.startS+r.T/2)/ACTIVATED_HALF_LIVES.A),
  r.transmissionB*Math.exp(-Math.LN2*(r.startS+r.T/2)/ACTIVATED_HALF_LIVES.B)]);
 function residual(tau) {
  let amp=linear3(basis,actual.slice(0,3));
  for(let i=0;i<30;i++) {
   const p=first.map(r=>gatePrediction(r,amp,tau,true));
   const errors=p.map((v,j)=>v.value-actual[j]);
   if(Math.max(...errors.map(Math.abs))<1e-8)break;
   const delta=linear3(p.map(v=>v.jac),errors);
   let fraction=1;
   while(amp.some((v,j)=>j>0&&v-fraction*delta[j]<=0)&&fraction>1e-6)fraction/=2;
   amp=amp.map((v,j)=>v-fraction*delta[j]);
   if(i===29)throw Error('Raw gates do not resolve positive intensities');
  }
  return gatePrediction(records[3],amp,tau)-actual[3];
 }
 let lo=0,hi=.0005;
 if(residual(lo)<=0||residual(hi)>=0)throw Error('Raw loss is not resolved');
 for(let j=0;j<55;j++) {
  const mid=(lo+hi)/2;
  if(residual(mid)>0)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}
