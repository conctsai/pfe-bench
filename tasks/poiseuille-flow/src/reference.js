import {referenceTools} from '../shared/bench-metrology.js';
import {referenceAccess} from './reference-access.js';
import {G} from './geometry.js';
import {pressureView,collectorView,calibrationView,tubeView,receiverView,sourceView} from './render.js';

export function createPolicy(rawState,rawRenderer,view,readDisplay) {
 const access=referenceAccess(rawState,rawRenderer,readDisplay,'pressure');
 const {state,renderer}=access,native=access.read;
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{const r=native();if(r.full||r.timerOver)throw Error('Collector interlock: drain/reset');return r;};
 function* photo(name,caption,pose) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* empty() {
  if(native().collecting)yield camera.hit('collect','press');
  if(native().volumeML>0&&!native().draining)yield camera.hit('drain','press');
  if(native().draining)yield wait(5);
  yield camera.hit('reset','press');
 }
 let dense=false;
 function* window(index) {
  const samples=[read().pressurePa];
  // Two short PUBLIC probes distinguish a steady display from a waveform.
  // No source period/phase/clock is read. Once observed, ripple is sampled over
  // the very same open collector gate, not before or after that interval.
  for(let i=0;i<2;i++){yield wait(.5);samples.push(read().pressurePa);}
  dense ||= Math.max(...samples)-Math.min(...samples)>2;
  if(dense) {
   for(let i=3;i<=60;i++) {
    yield wait(.5);const r=read();samples.push(r.pressurePa);
    if(index===1&&(i===6||i===12)) {
     yield* photo(`source-stroke-${i/2}`,i===6?'上游压力源的往复驱动头正在运动；压力经调节器响应后才作用于毛细管':'同一泵头在稍后的机械位置；换视角不推进时间，集液门仍打开',sourceView(state));yield front();
    }
    if(i===30) {
     yield* photo(`pressure-window${index}`,`第${index}组集液中：当前压差示值 ${r.pressurePa.toFixed(0)} Pa；这是瞬时值，不是整段平均值`,pressureView(state));yield front();
    }
   }
   const integral=samples.reduce((sum,p,i)=>sum+p*(i===0||i===60?1:i%2?4:2),0)/6;
   return {samples,meanIndicatedPa:integral/30,quadrature:'Simpson, 0.5 s public spacing'};
  }
  yield wait(4);samples.push(read().pressurePa);
  if(Math.max(...samples)-Math.min(...samples)>2) {dense=true;return null;}
  yield wait(25);samples.push(read().pressurePa);
  if(Math.max(...samples)-Math.min(...samples)>3) {
   // A slowly changing waveform was discovered late. The next acquisition is
   // dense; this volume is not combined with unsampled pressures.
   dense=true;return null;
  }
  return {samples,meanIndicatedPa:((samples[0]+samples[1])/4+(samples[1]+samples[2])/4+2*(samples[2]+samples[3])+12.5*(samples[3]+samples[4]))/30,
   quadrature:'steady native display, trapezoids at public 0,0.5,1,5,30 s'};
 }
 function* actions() {
  note('overview','泊肃叶管流：区分压力命令、压差示值与定时集液',false);
  yield* photo('capillary','水平直管的两个取压口；入口发展段不计入测量长度 L',tubeView(state));yield front();
  yield* photo('calibration','读取内半径、两取压口间距与标定单位；不是管外径或整管长度',calibrationView(state));yield front();
  yield* empty();
  yield camera.hit('pressure','turn',-20);yield wait(12);
  const zero=read().pressurePa;
  summary.readings.push({zeroIndicatedPa:zero,commandPa:read().setpointPa});
  yield* photo('zero',`命令归零后压差示值为 ${zero.toFixed(0)} Pa；这是本次实测零读数，不是液体压降`,pressureView(state));yield front();
  const points=[];
  for(const [i,p] of [500,950,1400].entries()) {
   yield* turnTo('pressure',p,()=>native().setpointPa,G.pressurePerTurnPa);yield wait(8);
   let before=read(),acquisition;
   yield* photo(`pressure${i+1}`,`第${i+1}组：SET 为 ${before.setpointPa.toFixed(0)} Pa，当前压差示值 ${before.pressurePa.toFixed(0)} Pa；采集期间继续观察`,pressureView(state));yield front();
   for(let attempt=0;attempt<2;attempt++) {
    before=read();yield camera.hit('collect','press');acquisition=yield* window(i+1);yield camera.hit('collect','press');
    if(acquisition)break;
    yield* empty();
   }
   if(!acquisition)throw Error('Pressure acquisition is unresolved');
   const after=read(),dV=after.volumeML-before.volumeML,dt=after.elapsedS-before.elapsedS;
   if(!(dV>0&&dt>0))throw Error('No timed volume was collected');
   const point={pressurePa:acquisition.meanIndicatedPa-zero,meanIndicatedPa:acquisition.meanIndicatedPa,
    zeroIndicatedPa:zero,pressureSamplesPa:acquisition.samples,quadrature:acquisition.quadrature,
    startVolumeML:before.volumeML,endVolumeML:after.volumeML,startTimeS:before.elapsedS,endTimeS:after.elapsedS,
    flowMLPerS:dV/dt};
   points.push(point);summary.readings.push(point);
   yield* photo(`volume${i+1}`,`第${i+1}组：${dt.toFixed(1)} s 收集 ${dV.toFixed(2)} mL；压差平均值取自同一集液窗口的示值并扣零`,collectorView(state));yield front();
   if(i<2)yield* empty();
  }
  const meanP=points.reduce((a,p)=>a+p.pressurePa,0)/points.length;
  const meanQ=points.reduce((a,p)=>a+p.flowMLPerS,0)/points.length;
  const slope=points.reduce((a,p)=>a+(p.pressurePa-meanP)*(p.flowMLPerS-meanQ),0)
   /points.reduce((a,p)=>a+(p.pressurePa-meanP)**2,0);
  const intercept=meanQ-slope*meanP;
  const maxResidual=Math.max(...points.map(p=>Math.abs(p.flowMLPerS-(slope*p.pressurePa+intercept))));
  if(!(slope>0)||maxResidual>Math.max(.001,meanQ*.02))throw Error('Measured pressure-flow relation is not linear');
  const {radiusM:r,lengthM:L}=G.tubes[state.variant];
  const viscosity=Math.PI*r**4/(8*L*slope*1e-6);
  summary.readings.push({radiusMM:r*1000,gaugeLengthMM:L*1000,slopeMLPerSPa:slope,interceptMLPerS:intercept,maxResidualMLPerS:maxResidual});
  yield* photo('receiver','核对量筒液面：液柱与体积屏来自同一接收管，RESET 从未排液',receiverView(state));yield front();
  yield* photo('fit','用同窗平均压差与流率的斜率 k 求 μ = πr⁴/(8Lk)；mL/s 乘 10⁻⁶ 换成 m³/s',calibrationView(state));
  note('result',`测得黏度约 ${viscosity.toFixed(6)} Pa·s；沿用 4% 相对容限。采样方案只是示例，不是评分步骤`,true,5.5);
  yield {action:'answer',viscosity};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
