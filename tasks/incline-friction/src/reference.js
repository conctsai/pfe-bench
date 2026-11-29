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
   if(n>18)throw Error('倾角调节未到达刻度');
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
   if(n>8)throw Error('滑块未到达尺标位置');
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
  note('总览','通过静止与初动的夹逼、两门遮光时间，分别测量两个无量纲摩擦系数。',false);
  yield* photo('旗片','观察滑块接触鞋、40.00 mm 遮光旗及毫米尺上的中心指针。',blockView(state));
  yield front();
  yield* photo('升降机构','手轮驱动后置丝杠，滚轮从下方支撑斜面；刻度随真实倾角变化。',jackView(state));
  yield front();
  yield* place(115);
  for(let i=0;i<5;i++)yield camera.hit('incline','turn',-20);
  zero=readDisplay().angleDeg;summary.angleZero=zero;
  yield* photo('angle-zero','在水平机械限位读取倾角表与实体角尺',angleView(state));yield front();
  yield* setAngle(0);yield {action:'release'};yield wait(.30);
  const baseline=read().rulerMm;let low=0,high=null;
  for(let deg=2;deg<=G.angleMax;deg+=2) {
   yield* setAngle(deg);yield wait(.30);
   if(read().rulerMm-baseline>2){high=read().angleDeg;break;}
   low=read().angleDeg;
  }
  if(high===null)throw Error('机械量程内未观察到初动');
  while(high-low>.101) {
   const mid=Math.round((high+low)/2/G.angleQuantum)*G.angleQuantum;
   const r=yield* trial(mid);
   if(r.afterMm-r.beforeMm>2)high=r.angleDeg;else low=r.angleDeg;
  }
  const still=yield* trial(low);
  if(still.afterMm-still.beforeMm>2)throw Error('静止边界复核失败');
  summary.readings.push({kind:'静止边界',...still});
  yield* photo('静止边界',`倾角 ${still.angleDeg.toFixed(2)}°；中心尺标 ${still.beforeMm} → ${still.afterMm} mm，未发生可见滑移。`,angleView(state));
  yield front();
  const slip=yield* trial(high);
  if(slip.afterMm-slip.beforeMm<=2)throw Error('初动边界复核失败');
  summary.readings.push({kind:'初动边界',...slip});
  yield* photo('初动边界',`倾角 ${slip.angleDeg.toFixed(2)}°；中心尺标 ${slip.beforeMm} → ${slip.afterMm} mm，已滑动。`,trackView(state));
  const mu_s=Math.tan(radians((still.angleDeg+slip.angleDeg)/2));
  const kinetic=[];
  for(let run=0;run<3;run++) {
   yield front();yield* place(95);yield* setAngle(Math.min(39.5,high+2.5+run*1.5));
   yield camera.hit('clear','press');
   if(run===0) {
    yield* photo('门距与释放','核对两门尺标和旗宽；滑块是手动移到上游位置，清零只作用于计时器。',trackView(state));
    yield front();
   }
   yield {action:'release'};yield wait(3);
   const r=read();
   if(r.status!=='DONE'||![r.tau1Ms,r.tau2Ms,r.frontMs].every(x=>Number.isFinite(x)&&x>0))
    throw Error('需要两次完整遮光脉冲及同向前沿间隔');
   const t1=r.tau1Ms/1000,t2=r.tau2Ms/1000,T=r.frontMs/1000,w=r.flagWidthMm/1000;
   kinetic.push({t1,t2,T,w,S:r.gateSeparationMm/1000,theta:radians(r.angleDeg)});
   summary.readings.push({kind:'动摩擦计时',angleDeg:r.angleDeg,tau1Ms:r.tau1Ms,
    tau2Ms:r.tau2Ms,frontMs:r.frontMs,flagWidthMm:r.flagWidthMm,gateSeparationMm:r.gateSeparationMm});
   yield* photo('计时'+(run+1),`固定倾角 ${r.angleDeg.toFixed(2)}°，读取两门遮光时长及前沿间隔；末端挡块已使滑块停止。`,timerView(state));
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
  note('计算结果','静摩擦由修正后的临界角得到；三个工况的原始过门时刻联合拟合非匀加速运动。',true,5);
  yield {action:'answer',mu_s,mu_k};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
