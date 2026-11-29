import {referenceTools} from '../shared/bench-metrology.js';
import {G,counterView,sourceView,opticsView,signalView} from './ratio-geometry.js';

// Only native, displayed counter/photodiode/controller readbacks enter this
// policy. In particular no carriage coordinate, motor gain or specimen
// wavelength is available to the calculation.
export function createRatioPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const read=()=>structuredClone(readDisplay());
 note('ratio-overview','双激光共用两臂与动镜；同一门控内比较两路条纹数，不读绝对位移。',false);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  yield* photo('ratio-sources','R 为已知 632.800 nm 参考激光，X 为待测激光；两束正交偏振光同时工作。',sourceView());
  yield* photo('ratio-optics','输入 PBS 合束，50:50 分束器形成两臂；输出 PBS 将 R、X 分到独立探测头。',opticsView());
  yield front();
  if(read().gate)yield camera.hit('counter:gate','press');
  if(read().running){yield camera.hit('scan:run','press');yield wait(1);}
  for(const c of ['R','X'])if(!read().sources[c])yield camera.hit('source:'+c,'press');
  for(const a of ['moving','fixed'])if(!read().shutters[a])yield camera.hit(a+':shutter','press');
  yield camera.hit('scan:speed','turn',(70-read().speed)/G.speedPitch);
  yield camera.hit('scan:run','press');yield wait(2);
  if(read().limit){yield camera.hit('scan:direction','press');yield camera.hit('scan:run','press');yield wait(2);}
  yield camera.hit('counter:reset','press');
  yield* photo('ratio-zero','先单向运行以消除齿隙和启动瞬态；门关闭时同时清零，两路均为 000000。',counterView());
  summary.readings.push({stage:'zero',...read()});
  note('ratio-gate','开启共同计数门；两路计数来自各自光电信号的上升沿。');
  yield camera.hit('counter:gate','press');
  let middle=false,signal=false;
  for(let i=0;read().R<600;i++) {
   if(i>500)throw Error('No adequate optical counts: inspect light and alignment');
   yield wait(.2);
   const r=read();summary.readings.push({stage:'scan',...r});
   if(r.overflow)throw Error('Counter overflow');
   if(r.limit&&r.R<600) {
    yield camera.hit('counter:gate','press');yield front();
    yield camera.hit('scan:direction','press');yield camera.hit('scan:run','press');yield wait(2);
    yield camera.hit('counter:reset','press');
    yield* photo('ratio-return','到达行程开关，反向预运行后重新清零，使用完整的共同计数窗口。',counterView());
    yield camera.hit('counter:gate','press');
   }
   if(!signal&&r.R>=100) {
    signal=true;
    yield* photo('ratio-signals','两路单色相机与中央光电探测使用同一传播场；滚动示波迹线是实际采样电压。',signalView());
    yield wait(.2);yield front();
    const pose=counterView();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
   }
   if(!middle&&r.R>=300) {
    middle=true;note('ratio-progress','同一次移镜，两路条纹数同步增长，但增长率不同。');yield wait(.2);
   }
  }
  yield camera.hit('counter:gate','press');
  const measured=read();summary.readings.push({stage:'held',...measured});
  if(measured.X<300)throw Error('Insufficient test-light counts');
  yield front();if(read().running)yield camera.hit('scan:run','press');yield wait(1);
  yield* photo('ratio-counts',`共同门已关闭：N_R=${measured.R}，N_X=${measured.X}。停止电机不会改写保持值。`,counterView());
  const lambda=measured.referenceNm*measured.R/measured.X;
  summary.calculation={referenceNm:measured.referenceNm,referenceCount:measured.R,testCount:measured.X,wavelengthNm:lambda};
  note('ratio-result',`λ_X = 632.800 × ${measured.R} / ${measured.X} = ${lambda.toFixed(2)} nm；整数端点的不确定度由数百条条纹摊薄。`,true,5.5);
  yield {action:'answer',lambda:Number(lambda.toFixed(3))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
