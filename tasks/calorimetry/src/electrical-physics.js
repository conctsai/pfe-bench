import {G,contactLength} from './electrical-geometry.js';
import {finiteElectricalStep,finiteStoredEnergy} from './electrical-finite.js';
import {nativeSlopeBound} from './spatial-estimator.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const nearest=(x,q)=>Math.round(x/q)*q;
const pi=Math.PI;

export function circuit(s,p,heaterTemperature=s.heaterTemperature) {
 const resistance=p.resistance20*(1+G.resistanceAlpha*(heaterTemperature-20));
 const I=s.outputOn&&!s.cutout?s.voltageSet/(resistance+G.leadOhm):0;
 const V=I*resistance;
 return {V,I,power:V*I,resistance,leadPower:I*I*G.leadOhm};
}
export function coupling(s) {
 return {H:2*pi*G.heaterR*1e-3*contactLength(s.drive.heater.position)*G.heaterContact,
  P:2*pi*G.probeR*1e-3*contactLength(s.drive.probe.position)*G.probeContact};
}
export function losses(s,p,T) {
 const [B,H,P]=T,A=s.ambient,r=G.blockR*1e-3,h=G.blockH*1e-3;
 const ri=G.jacketInner*1e-3,ro=G.jacketOuter*1e-3,ap=G.aperture*1e-3;
 const side=2*pi*r*h,top=pi*r*r,opening=pi*ap*ap;
 const gap=(G.jacketTravel-s.drive.jacket.position)*1e-3;
 // Exposed perimeter and disc strip, for the actual split-plane gap.
 const u=clamp(gap/r,0,1),fs=2*Math.asin(u)/pi,
  ft=2*(Math.asin(u)+u*Math.sqrt(1-u*u))/pi;
 const Rside=Math.log(ri/r)/(2*pi*G.airK*h)+Math.log(ro/ri)/(2*pi*G.insulationK*h)
  +1/(G.convection*2*pi*ro*h);
 const coveredTop=top-opening;
 const topAirGap=(G.lidBottom-G.blockBottom-G.blockH)*1e-3;
 const Rtop=topAirGap/(G.airK*coveredTop)+G.lidThickness*1e-3/(G.insulationK*coveredTop)+1/(G.convection*coveredTop);
 const support=3*G.supportK*pi*(G.supportR*1e-3)**2/(G.supportLength*1e-3);
 const exposedSide=fs*side,exposedTop=opening+ft*coveredTop;
 const radiation=(area,temp,emissivity)=>emissivity*G.sigma*area*((temp+273.15)**4-(A+273.15)**4);
 const block=((1-fs)/Rside+(1-ft)/Rtop+support
  +G.convection*exposedSide+5*exposedTop)*(B-A)
  +radiation(exposedSide+exposedTop,B,p.emissivity);
 // Uninserted lengths and flexible leads exchange heat with the room.
 const hArea=2*pi*G.heaterR*1e-3*(G.heaterLength*1e-3-contactLength(s.drive.heater.position));
 const pArea=2*pi*G.probeR*1e-3*(G.probeLength*1e-3-contactLength(s.drive.probe.position));
 const heater=(7*hArea+.004)*(H-A)+radiation(hArea,H,.25);
 const probe=(7*pArea+.001)*(P-A)+radiation(pArea,P,.25);
 return {block,heater,probe,total:block+heater+probe};
}
export function storedEnergy(s,p) {
 if(s.blockCells)return finiteStoredEnergy(s,p);
 return p.mass*p.specificHeat*(s.blockTemperature-s.ambient)
  +G.heaterCapacity*(s.heaterTemperature-s.ambient)
  +G.probeCapacity*(s.probeTemperature-s.ambient);
}
export function derivative(s,p,T) {
 const [B,H,P,D]=T,g=coupling(s),loss=losses(s,p,T),e=circuit(s,p,H);
 const qh=g.H*(H-B),qp=g.P*(B-P);
 return {d:[(qh-qp-loss.block)/(p.mass*p.specificHeat),
  (e.power-qh-loss.heater)/G.heaterCapacity,(qp-loss.probe)/G.probeCapacity,(P-D)/.35],
  power:e.power,loss:loss.total,lead:e.leadPower};
}
const approach=(x,target,v,dt)=>x+Math.sign(target-x)*Math.min(Math.abs(target-x),v*dt);
export function advanceElectrical(s,p,seconds,maxStep=.02) {
 if(s.blockCells)return finiteElectricalStep(s,p,seconds,maxStep);
 const n=Math.max(1,Math.ceil(seconds/maxStep)),dt=seconds/n;
 for(let k=0;k<n;k++) {
  const start=Object.fromEntries(Object.entries(s.drive).map(([id,d])=>[id,d.position]));
  const speed={heater:G.heaterSpeed,probe:G.probeSpeed,jacket:G.jacketSpeed};
  // Geometry at the substep midpoint; no teleport on knob operation.
  for(const [id,d]of Object.entries(s.drive))d.position=approach(start[id],d.target,speed[id],dt/2);
  const T=[s.blockTemperature,s.heaterTemperature,s.probeTemperature,s.indicatedTemperature];
  const a=derivative(s,p,T),b=derivative(s,p,T.map((v,i)=>v+dt*a.d[i]/2)),
   c=derivative(s,p,T.map((v,i)=>v+dt*b.d[i]/2)),d=derivative(s,p,T.map((v,i)=>v+dt*c.d[i]));
  const out=T.map((v,i)=>v+dt*(a.d[i]+2*b.d[i]+2*c.d[i]+d.d[i])/6);
  [s.blockTemperature,s.heaterTemperature,s.probeTemperature,s.indicatedTemperature]=out;
  for(const [key,field]of [['inputEnergy','power'],['lostEnergy','loss'],['leadEnergy','lead']])
   s[key]+=dt*(a[field]+2*b[field]+2*c[field]+d[field])/6;
  for(const [id,d]of Object.entries(s.drive))d.position=approach(start[id],d.target,speed[id],dt);
  s.time+=dt;if(s.clockRunning)s.clockElapsed+=dt;
  if(s.outputOn&&!s.cutout)s.heatingElapsed+=dt;
  if(s.heaterTemperature>=110){s.cutout=true;s.outputOn=false;}
  // The pan carries X only. Inserts and insulation are supported by the gantry.
  s.balanceIndication+=(p.mass-s.balanceIndication)*(1-Math.exp(-dt/.3));
 }
}

// Inversion of ONLY recorded meter values. The post-power cooling tail supplies
// k=K/Ctotal. The input integral is measured terminal V*I, not the knob setting.
export function estimateElectrical(rows,{mass,heaterCapacity,probeCapacity,ambient}) {
 if(rows.length<10||!(mass>0))throw Error('Insufficient measurement data');
 let Q=0,integral=0;
 for(let i=1;i<rows.length;i++) {
  const a=rows[i-1],b=rows[i],dt=b.t-a.t;
  if(dt<0)throw Error('Clock reversed');
  Q+=dt*(a.V*a.I+b.V*b.I)/2;
  integral+=dt*((a.T+b.T)/2-ambient);
 }
 const off=rows.find(r=>r.off),last=rows.at(-1);
 if(!off)throw Error('Cooling observations required for this estimator');
 const tail=rows.filter(r=>r.t>=off.t+25&&r.t>=last.t-70&&r.T>ambient+.1);
 const mt=tail.reduce((a,r)=>a+r.t,0)/tail.length,
  my=tail.reduce((a,r)=>a+Math.log(r.T-ambient),0)/tail.length;
 const denominator=tail.reduce((a,r)=>a+(r.t-mt)**2,0);
 if(tail.length<8||!(denominator>0))throw Error('Cooling tail too short');
 const k=-tail.reduce((a,r)=>a+(r.t-mt)*(Math.log(r.T-ambient)-my),0)/denominator;
 const delta=last.T-rows[0].T,correction=k*integral,
  capacity=Q/(delta+correction),add=heaterCapacity+probeCapacity;
 const dk=nativeSlopeBound(tail,ambient,.005),energyBound=rows.slice(1).reduce((sum,b,i)=>{const a=rows[i];return sum+(b.t-a.t)*(.005*Math.max(a.I,b.I)+.0005*Math.max(a.V,b.V));},0);
 const dQ=energyBound+.01*Math.max(...rows.map(r=>r.V*r.I)),dD=.01+dk*Math.abs(integral)+Math.abs(k)*(last.t-rows[0].t)*.01,D=delta+correction,cEstimate=(capacity-add)/mass;
 const nativeUpper=((Q+dQ)/(D-dD)-add+.1)/(mass-.00005),nativeLower=((Q-dQ)/(D+dD)-add-.1)/(mass+.00005);
 const nativeRelativeBound=Math.max(nativeUpper-cEstimate,cEstimate-nativeLower)/cEstimate;
 return {c:(capacity-add)/mass,totalCapacity:capacity,Q,k,integral,delta,correction,nativeRelativeBound,
  withoutLoss:(Q/delta-add)/mass,withoutAddenda:capacity/mass};
}
