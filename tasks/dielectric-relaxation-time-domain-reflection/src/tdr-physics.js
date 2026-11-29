import {TDR,immersedMm} from './tdr-geometry.js';

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Math.round(x/q)*q;

// Constant-panel method of moments for parallel round conductors. Solve the
// logarithmic 2D Green function with a neutrality constraint (no arbitrary
// outer grounded cylinder). Panel charge is in units of 2*pi*epsilon0 C/m.
export function rodField(centers=TDR.rodXY,radius=TDR.rodRadiusMm,panels=24) {
 const n=centers.length*panels, dtheta=2*Math.PI/panels;
 const points=centers.flatMap(([x,y])=>Array.from({length:panels},(_,j)=>
  [x+radius*Math.cos((j+.5)*dtheta),y+radius*Math.sin((j+.5)*dtheta)]));
 const a=Array.from({length:n+1},()=>new Float64Array(n+2));
 for(let i=0;i<n;i++) {
  for(let j=0;j<n;j++) a[i][j]=i===j?Math.log(2/(radius*dtheta))+1:
   -Math.log(Math.hypot(points[i][0]-points[j][0],points[i][1]-points[j][1]));
  a[i][n]=1; a[i][n+1]=i<panels?1:0; a[n][i]=1;
 }
 // Pivoted elimination also makes the reference calculation reproducible.
 for(let k=0;k<=n;k++) {
  let pivot=k;
  for(let i=k+1;i<=n;i++) if(Math.abs(a[i][k])>Math.abs(a[pivot][k])) pivot=i;
  [a[k],a[pivot]]=[a[pivot],a[k]];
  if(Math.abs(a[k][k])<1e-14) throw Error('Singular conductor geometry');
  for(let i=k+1;i<=n;i++) {
   const f=a[i][k]/a[k][k];
   for(let j=k+1;j<=n+1;j++) a[i][j]-=f*a[k][j];
   a[i][k]=0;
  }
 }
 const x=new Float64Array(n+1);
 for(let i=n;i>=0;i--) {
  let v=a[i][n+1]; for(let j=i+1;j<=n;j++) v-=a[i][j]*x[j];
  x[i]=v/a[i][i];
 }
 const charge=centers.map((_,i)=>Array.from(x.slice(i*panels,(i+1)*panels)).reduce((a,b)=>a+b,0)*2*Math.PI*TDR.epsilon0);
 return {capacitancePerM:charge[0],chargesPerM:charge};
}
let vacuumF;
export function nominalVacuumF() {
 if(vacuumF===undefined) vacuumF=rodField().capacitancePerM*TDR.rodLengthMm*1e-3;
 return vacuumF;
}

// Load: C_inf || (R_D in series with C_D), R_D*C_D=tau.
// v=a+b, i=(a-b)/Z0; C_inf*v'=(2a-v)/Z0-(v-p)*C_D/tau,
// p'=(v-p)/tau. Stable factored solution, including the sub-ns electrical pole.
export function pulseKernel(ciF,cdF,tauS,z0=TDR.z0Ohm) {
 if(!(ciF>0)||cdF<0||!(tauS>0)||!(z0>0)||![ciF,cdF,tauS,z0].every(Number.isFinite)) throw Error('Invalid pulse load');
 if(cdF===0) return {fastS:z0*ciF,slowS:tauS,fastF:ciF,slowF:0,z0};
 const total=ciF+cdF, sum=tauS+z0*total, product=z0*ciF*tauS;
 const slowS=(sum+Math.sqrt(Math.max(0,sum*sum-4*product)))/2;
 const fastS=product/slowS;
 const fastF=fastS*(slowS/z0-total)/(slowS-fastS);
 return {fastS,slowS,fastF,slowF:total-fastF,z0};
}
// Deficit a-b produced by an incident UNIT ramp (1 V/s), causal at t=0.
export function rampDeficit(t,k) {
 if(t<=0) return 0;
 return 2*k.z0*(k.fastF*(-Math.expm1(-t/k.fastS))+k.slowF*(-Math.expm1(-t/k.slowS)));
}
export function crestDeficit(widthUs,ciF,cdF=0,tauS=1e-6) {
 const T=widthUs*1e-6;
 if(!(T>0)) throw Error('Invalid pulse width');
 return TDR.incidentV/T*rampDeficit(T,pulseKernel(ciF,cdF,tauS));
}
// Triangular needle: finite ramp up for T, ramp down for T. Its FWHM is T.
// Superposition of three ramps, NOT a stored or prescribed reflected trace.
export function pulseAt(timeS,widthUs,load) {
 const T=widthUs*1e-6,k=pulseKernel(load.ciF,load.cdF,load.tauS);
 const a=TDR.incidentV*Math.max(0,Math.min(timeS/T,2-timeS/T));
 const deficit=TDR.incidentV/T*(rampDeficit(timeS,k)-2*rampDeficit(timeS-T,k)+rampDeficit(timeS-2*T,k));
 return {incidentV:a,reflectedV:a-deficit,deficitV:deficit,loadV:2*a-deficit};
}
export function pulseTrace(widthUs,load,points=181) {
 const T=widthUs*1e-6,k=pulseKernel(load.ciF,load.cdF,load.tauS);
 return Array.from({length:points},(_,i)=>{
  const t=(-.15+3*i/(points-1))*T;
  return TDR.incidentV/T*(rampDeficit(t,k)-2*rampDeficit(t-T,k)+rampDeficit(t-2*T,k));
 });
}
export function probeLoad(depthMm,trayMm,specimen,probe) {
 const fill=immersedMm(depthMm)/TDR.rodLengthMm;
 const bath=trayMm< -TDR.mechanics.trayPitch/2?'sample':'reference';
 const eps=bath==='sample'?TDR.backgroundEps:TDR.referenceEps;
 return {ciF:probe.strayF+probe.vacuumF*(1+fill*(eps-1)),
  cdF:bath==='sample'?probe.vacuumF*fill*specimen.deltaEps:0,tauS:specimen.tauS};
}

// Analytic swept rigid envelopes. The cups move only with the rods above the
// rims. Liquids are displaced, not rigid obstacles. Designed guide fits and
// the connected parts of an assembly are excluded; no padded control meshes.
export function mechanicalClearances(depth,tray) {
 const M=TDR.mechanics, cupX=TDR.cupCenters.map(p=>p[0]+tray), px=TDR.probeXY[0];
 const rodTip=M.rodTipUp-depth, rodTop=rodTip+TDR.rodLengthMm;
 const headBottom=M.headBottomUp-depth, headTop=headBottom+M.headHeight;
 function clearanceToWall(cx,ox,oy,r,zlo,zhi) {
  const offset=Math.hypot(px+ox-cx,oy);
  // Positive if inside the bore, outside the whole cup, or vertically clear.
  return Math.max(M.cupInnerRadius-offset-r,offset-r-M.cupOuterRadius,
   zlo-M.cupRim,M.cupFloor-zhi);
 }
 const c={
  lower_travel_stop:M.depthMax-depth,upper_travel_stop:depth,
  tray_left_stop:TDR.mechanics.trayPitch+tray,tray_right_stop:-tray,
  rods_to_floor:rodTip-M.cupFloor,
  rods_to_cup_walls:Math.min(...cupX.flatMap(x=>TDR.rodXY.map(([ox,oy])=>clearanceToWall(x,ox,oy,TDR.rodRadiusMm,rodTip,rodTop)))),
  holder_to_cup_walls:Math.min(...cupX.map(x=>clearanceToWall(x,0,0,M.headRadius,headBottom,headTop))),
  arm_above_rim:M.armBottomUp-depth-M.cupRim,
  carriage_to_coax_support:265.5-(M.carriageTopUp-depth),
  neighboring_rods:TDR.rodSpacingMm-2*TDR.rodRadiusMm,
  cups_to_each_other:TDR.mechanics.trayPitch-2*M.cupOuterRadius,
  cups_to_rear_post:M.postY-TDR.probeXY[1]-M.cupOuterRadius-M.postRadius,
  carriage_to_guide_bore:M.guideBore-M.postRadius,
  cups_to_console:Math.min(...cupX)-M.cupOuterRadius-(TDR.console.center[0]+TDR.console.size[0]/2),
  trolley_to_console:885+tray-140-(TDR.console.center[0]+TDR.console.size[0]/2),
 };
 const kr=Math.hypot(M.knobRadius+.55,.6);
 for(const id of ['width','depth','cursor','input']) {
  const [x,y,z]=TDR.controls[id];
  const radius=['cursor','input'].includes(id)?Math.hypot(12+.55,.6):kr;
  c[id+'_to_fascia']=z+M.knobBottom-TDR.console.top;
  c[id+'_to_screen']=TDR.screen.center[1]-TDR.screen.size[1]/2-4-y-radius;
  c[id+'_to_edge']=Math.min(TDR.console.size[0]/2-Math.abs(x-TDR.console.center[0]),TDR.console.size[1]/2-Math.abs(y-TDR.console.center[1]))-radius;
  for(const button of ['power','bath','trigger']) c[id+'_to_'+button]=Math.hypot(x-TDR.controls[button][0],y-TDR.controls[button][1])-radius-M.buttonRadius;
 }
 c.knobs_apart=Math.abs(TDR.controls.width[0]-TDR.controls.depth[0])-2*kr;
 for(const small of ['cursor','input'])for(const other of ['width','depth']){
  c[small+'_to_'+other]=Math.hypot(TDR.controls[small][0]-TDR.controls[other][0],TDR.controls[small][1]-TDR.controls[other][1])-kr-Math.hypot(12+.55,.6);
 }
 const minimum=Math.min(...Object.values(c));
 return {clearancesMm:c,minimumClearanceMm:minimum,penetrationMm:Math.max(0,-minimum)};
}
export function mechanicalSweep(fromDepth,toDepth,fromTray,toTray) {
 // Legal motion has ONE moving translation axis. Vertical clearances are
 // affine; for horizontal travel include every rod's radial wall extremum
 // and the holder centre. This covers the whole path, not selected frames.
 const fractions=[0,1],wallRadius=(TDR.mechanics.cupInnerRadius+TDR.mechanics.cupOuterRadius)/2;
 if(toTray!==fromTray) for(const p of TDR.cupCenters) for(const [ox,oy] of TDR.rodXY) {
  const crossing=Math.sqrt(wallRadius*wallRadius-oy*oy);
  for(const offset of [0,-crossing,crossing]) {
   const q=(TDR.probeXY[0]+ox+offset-p[0]-fromTray)/(toTray-fromTray);
   if(q>0&&q<1) fractions.push(q);
  }
 }
 const reports=fractions.map(q=>mechanicalClearances(fromDepth+q*(toDepth-fromDepth),fromTray+q*(toTray-fromTray)));
 return {penetrationMm:Math.max(...reports.map(r=>r.penetrationMm)),
  minimumClearanceMm:Math.min(...reports.map(r=>r.minimumClearanceMm)),
  clearancesMm:reports[1].clearancesMm};
}
