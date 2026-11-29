import {referenceTools} from '../shared/bench-metrology.js';
import {G,jackHeight,radians} from './geometry.js';
import {timerView,angleView,trackView,blockView,jackView} from './render.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 let zero=0;const read=()=>{const r=readDisplay();return {...r,angleDeg:r.angleDeg-zero};};
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* setAngle(deg) {
  for(let n=0;Math.abs(read().angleDeg-deg)>.026;n++) {
   if(n>18)throw Error('Angle adjustment not reached the scale');
   const delta=(jackHeight(state.variant,deg)-jackHeight(state.variant,read().angleDeg))/G.screwPitch;
   yield camera.hit('incline','turn',Math.max(-20,Math.min(20,delta)));
  }
 }
 function* place(mm) {
  // The low end is genuinely hidden by the protractor from the front.
  // Go above it instead of using a padded or through-surface pick target.
  if(!renderer.controlPoint('block',view())) {
   const p=trackView(state);
   yield camera.lookAt(p.target,0,72,1.45);
  }
  yield camera.hit('block','pick');
  for(let n=0;Math.abs(read().rulerMm-mm)>1;n++) {
   if(n>8)throw Error('The slider has not reached the scale position.');
   const ds=Math.max(-220,Math.min(220,mm-read().rulerMm)),a=radians(read().angleDeg);
   yield {action:'move',right:ds*Math.cos(a),down:0,lift:-ds*Math.sin(a),frame:'world'};
  }
  yield front();
 }
 function* trial(angle) {
  yield* place(115);yield* setAngle(angle);yield {action:'release'};
  const before=read().rulerMm;yield wait(.30);
  return {angleDeg:read().angleDeg,beforeMm:before,afterMm:read().rulerMm};
 }
 function* actions() {
  note('Overview','Bracket the onset of sliding and measure the two photogate interruption times to obtain the static and kinetic friction coefficients.',false);
  yield* photo('Interrupting flag','Observe the slider touching the shoe, a 40.00 mm light-blocking flag, and the central pointer on the millimeter scale.',blockView(state));
  yield front();
  yield* photo('lifting mechanism','The handwheel drives the rear screw, with the roller supported by a sloping surface below; the scale changes with the actual inclination angle.',jackView(state));
  yield front();
  yield* place(115);
  for(let i=0;i<5;i++)yield camera.hit('incline','turn',-20);
  zero=readDisplay().angleDeg;summary.angleZero=zero;
  yield* photo('angle-zero','Horizontal mechanical limit reading of inclination meter and physical angle gauge',angleView(state));yield front();
  yield* setAngle(0);yield {action:'release'};yield wait(.30);
  const baseline=read().rulerMm;let low=0,high=null;
  for(let deg=2;deg<=G.angleMax;deg+=2) {
   yield* setAngle(deg);yield wait(.30);
   if(read().rulerMm-baseline>2){high=read().angleDeg;break;}
   low=read().angleDeg;
  }
  if(high===null)throw Error('No initial motion observed within the mechanical range');
  while(high-low>.101) {
   const mid=Math.round((high+low)/2/G.angleQuantum)*G.angleQuantum;
   const r=yield* trial(mid);
   if(r.afterMm-r.beforeMm>2)high=r.angleDeg;else low=r.angleDeg;
  }
  const still=yield* trial(low);
  if(still.afterMm-still.beforeMm>2)throw Error('Static boundary review failed.');
  summary.readings.push({kind:'stationary boundary',...still});
  yield* photo('stationary boundary',`Inclination angle: ${still.angleDeg.toFixed(2)}°; Center scale mark: ${still.beforeMm} → ${still.afterMm} mm; No visible slip occurred.`,angleView(state));
  yield front();
  const slip=yield* trial(high);
  if(slip.afterMm-slip.beforeMm<=2)throw Error('Initial motion boundary review failed.');
  summary.readings.push({kind:'initial boundary condition',...slip});
  yield* photo('initial boundary condition',`Inclination angle: ${slip.angleDeg.toFixed(2)}°; Center scale mark: ${slip.beforeMm} → ${slip.afterMm} mm, already slid.`,trackView(state));
  const mu_s=Math.tan(radians((still.angleDeg+slip.angleDeg)/2));
  const kinetic=[];
  for(let run=0;run<3;run++) {
   yield front();yield* place(95);yield* setAngle(Math.min(39.5,high+2.5+run*1.5));
   yield camera.hit('clear','press');
   if(run===0) {
    yield* photo('Photogate spacing and release','Check the positions of the two photogates and the width of the flag. Move the slider upstream by hand and reset the timer.',trackView(state));
    yield front();
   }
   yield {action:'release'};yield wait(3);
   const r=read();
   if(r.status!=='DONE'||![r.tau1Ms,r.tau2Ms,r.frontMs].every(x=>Number.isFinite(x)&&x>0))
    throw Error('Two complete photogate pulses and the interval between their leading edges in the same direction are required.');
   const t1=r.tau1Ms/1000,t2=r.tau2Ms/1000,T=r.frontMs/1000,w=r.flagWidthMm/1000;
   kinetic.push({t1,t2,T,w,S:r.gateSeparationMm/1000,theta:radians(r.angleDeg)});
   summary.readings.push({kind:'Dynamic friction time measurement',angleDeg:r.angleDeg,tau1Ms:r.tau1Ms,
    tau2Ms:r.tau2Ms,frontMs:r.frontMs,flagWidthMm:r.flagWidthMm,gateSeparationMm:r.gateSeparationMm});
   yield* photo('Timing'+(run+1),`At a fixed incline of ${r.angleDeg.toFixed(2)}°, read the blocking time at each photogate and the interval between leading edges. The slider is now at the end stop.`,timerView(state));
  }
  function solve(row,beta){
   const {t1,t2,T,w,S}=row,e=Math.exp(-beta*T),a=-Math.expm1(-beta*t1)/beta,b=e*-Math.expm1(-beta*t2)/beta;
   const det=t1*b-t2*a,terminal=w*(b-a)/det,delta=w*(t1-t2)/det;
   const predicted=terminal*T+delta*-Math.expm1(-beta*T)/beta;
   return {residual:predicted-S,mu:(G.g*Math.sin(row.theta)-beta*terminal)/(G.g*Math.cos(row.theta))};
  }
  let beta=.001,best=Infinity;
  for(let j=1;j<=2000;j++){
   const value=j/1000,cost=kinetic.reduce((s,row)=>s+solve(row,value).residual**2,0);
   if(cost<best){best=cost;beta=value;}
  }
  const fits=kinetic.map(row=>solve(row,beta)),mu_k=fits.reduce((s,r)=>s+r.mu,0)/fits.length;
  summary.dragFit={beta,cost:best,rows:kinetic,fits};summary.calculationCalls=24;
  note('calculated result','Use the corrected critical angle to obtain static friction. Fit the raw photogate times from all three settings to the motion with variable acceleration.',true,5);
  yield {action:'answer',mu_s,mu_k};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
