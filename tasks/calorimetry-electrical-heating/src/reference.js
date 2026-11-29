// Public-control witness, not an image-agent. Geometry is used ONLY for rays
// and collision-safe routes; calculation inputs are rounded native instruments.
import {referenceTools} from '../shared/bench-metrology.js';
import {estimateSpecificHeat} from './physics.js';
import {HOT,CUP,PLAQUE} from './geometry.js';
import {createBathStartPolicy} from './mixing-legacy-reference.js';
export function createCalorimetryPolicy(s,renderer,getView,readDisplay) {
 // A visible starting placement selects the handling plan, never a material or k.
 if(Math.hypot(s.specimen.pose.x-HOT.x,s.specimen.pose.y-HOT.y)<.1&&Math.abs(s.specimen.pose.z-HOT.rack-16)<.1)return createBathStartPolicy(s,renderer,getView,readDisplay);
 const {camera,summary,note,front,wait}=referenceTools(s,renderer,getView),rows=[];
 const analog=s.instrument.thermometer==='analog';
 const meter=()=>camera.lookAt([0,-158.1,42],0,analog?14:0,4.2);
 const thermometer=()=>analog?camera.lookAt([CUP.x+46,CUP.y+1.6,95],0,0,25):meter();
 note('mix-overview','混合法装置初态：X、恒温热浴 H、水量热杯 C、原生温度计与秒表。',false,4);
 function* photo(name,caption,point,vertical=45,zoom=4) {
  yield front();note(name,caption);yield camera.lookAt(point,0,vertical,zoom);
 }
 function* moveTo(to) {
  for(let n=0;n<12;n++) {
   const p=s.specimen.pose,d=to.map((v,i)=>v===null?0:v-p[['x','y','z'][i]]),L=Math.hypot(...d);
   if(L<.015)return;
   const f=Math.min(1,220/L);yield {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};
  }
  throw Error('Public transfer blocked; no pose correction is permitted');
 }
 function* sample() {
  let t;
  if(analog){yield front();yield meter();t=readDisplay().t;yield thermometer();}
  const r=readDisplay();rows.push({t:t??r.t,T:r.T});
 }
 function* actions() {
  yield front();const roomNative=readDisplay().ambient;
  yield* photo('mix-calibration','标定牌：X 净质量、水质量、量热杯已知热容与水的比热容。',PLAQUE.face,68,5.6);
  const cert=readDisplay(),inputs={tailSpan:160,resolution:cert.resolution,mass:cert.mass,waterMass:cert.waterMass,cupCapacity:cert.cupCapacity,ambient:roomNative};
  summary.readings.push({kind:'calibration',...inputs});yield front();
  const p=s.specimen.pose;
  if(Math.hypot(p.x-HOT.x,p.y-HOT.y)>.1||p.z>HOT.rack+17||p.z<HOT.rack+15) {
   note('mix-lift-bench','从台面提起 X，先越过容器口沿；操作本身不推进热学时间。');yield camera.hit('specimen','pick');
   yield* moveTo([null,null,150]);yield* moveTo([HOT.x,HOT.y,150]);yield {action:'release'};
  }
  yield camera.hit('speed','turn',(600-readDisplay().rpm)/100);
  if(!readDisplay().motorOn)yield camera.hit('motor','press');
  yield* photo('mix-bath-contact','X 在热浴支架上实际浸没；热量需经表面接触与试样内部传导。',[HOT.x,HOT.y,62],58,4.6);
  for(let i=0;i<120;i++)yield wait(2);
  yield front();note('mix-hot-reading','恒温热浴温度的原生读数；此处不是金属内部温度显示。');
  yield analog?camera.lookAt([HOT.x+46,HOT.y+1.6,174],0,0,13.5):meter();
  if(analog)yield camera.lookAt([HOT.x+46,HOT.y+1.6,174],0,0,25);
  inputs.hot=readDisplay().hot;
  yield front();if(analog)yield meter();yield thermometer();inputs.initial=readDisplay().T;
  summary.readings.push({kind:'transfer initial',...inputs});
  yield front();note('mix-transfer','提起后绕过支架，移到量热杯上方，再释放到真实承托面。');yield camera.hit('specimen','pick');
  yield* moveTo([null,null,150]);yield* moveTo([null,-55,150]);yield* moveTo([CUP.x,-55,150]);yield* moveTo([CUP.x,CUP.y,150]);yield {action:'release'};
  yield* photo('mix-cup-contact','X 底面由杯内平台承托，避开杯底搅拌棒与侧置低位测温端。',[CUP.x,CUP.y,59],61,5.5);
  yield front();yield camera.hit('resetClock','press');yield camera.hit('clock','press');yield meter();
  if(analog)yield thermometer();
  rows.push({t:0,T:inputs.initial});
  const stride=analog?3:1;
  for(let i=0;i<120;i+=stride) {
   for(let j=0;j<stride;j++)yield wait(2);
   yield* sample();
   if(i=== (analog?3:5))note('mix-local-rise','量热杯原生温度读数：低位测温端有有限响应，早期读数不代表整个系统已平衡。',false,4);
  }
  const fit=estimateSpecificHeat(rows,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));
  summary.calculation={...fit,...inputs};
  note('mix-settled-reading','搅拌后的实际末段读数；杯与试样仍向室温散热，不能只取峰值代替能量平衡。',false,4);
  yield front();yield meter();yield camera.hit('clock','press');
  note('mix-result','由温度—时间积分及末段冷却修正，c_X ≈ '+fit.c.toFixed(2)+' J/(kg K)。',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
