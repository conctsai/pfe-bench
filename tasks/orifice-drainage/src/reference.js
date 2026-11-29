import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,calibrationView,jetView} from './render.js';
import {measureAperture} from './aperture-reference.js';

export function createPolicy(state,renderer,view,readVisible) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 state.referenceChapters=summary.chapters;summary.acquisitions=[];
 let calibration,headZero=0;
 const acquire=group=>{
  const r=readVisible()[group];
  if(!r)throw Error('Native panel is not legible in the current public frame: '+group);
  summary.acquisitions.push({step:state.action_index,panel:group,reading:structuredClone(r)});
  return r;
 };
 const hydraulic=()=>{
  const r=acquire('hydraulic');
  if(r.overload||![r.headMm,r.massG,r.elapsedS].every(Number.isFinite))throw Error('需要有效的仪表读数');
  return {...r,rawHeadMm:r.headMm,headMm:r.headMm-headZero,calibration}; // previously observed certificate, not an off-view read
 };
 function* photo(name,caption,p=meterView(state)) {
  const a=camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
  const remaining=p.zoom/(view().zoom*a.zoom);
  yield a;if(remaining>1.00001)yield {action:'look',zoom:remaining};
  // Captions and acquisitions occur only AFTER the public view was rendered.
  note(name,typeof caption==='function'?caption():caption,false);
 }
 function* actions() {
  note('overview','初态全景：源容器、孔口闸板、轨道接水器与称量计时台；尚未开始本次测量。',false);
  yield front();
  yield* photo('initial',()=>{
   const r=summary.initial=hydraulic();
   return `初态实屏：h = ${r.headMm.toFixed(1)} mm，m = ${r.massG.toFixed(1)} g，t = ${r.elapsedS.toFixed(2)} s；闸板 ${r.gatePercent.toFixed(1)}%，车位 ${r.carriageMm.toFixed(1)} mm，补水${r.pump?'开':'关'}，时钟${r.timerRunning?'运行':'保持'}。`;
  });
  const initial=summary.initial;
  yield front();
  yield* photo('calibration','水力校准铭牌：孔口规格、容器截面积、密度、重力加速度及仪表分辨率。',calibrationView(state));
  calibration=acquire('calibration');
  yield front();yield camera.hit('gate','turn',-4);
  if(initial.pump)yield camera.hit('pump','press');
  yield camera.hit('reset','press');
  yield camera.hit('carriage','turn',(300-initial.carriageMm)/G.carriagePitchMm);
  yield camera.hit('gate','turn',4);
  let previousHead=null;
  for(let j=0;j<18;j++){
   yield wait(30);yield* photo('empty-level-'+j,'等待排水后的原始液位读数。');const h=hydraulic().headMm;
   if(previousHead!==null&&Math.abs(h-previousHead)<.051){headZero=h;summary.headZero=h;break;}
   previousHead=h;yield front();
  }
  if(summary.headZero===undefined)throw Error('Empty level did not settle within the measurement window');
  yield front();yield camera.hit('gate','turn',-4);
  const holeMm=state.variant==='bench'?(yield* measureAperture({camera,front,acquire,photo,summary})):calibration.holeMm;
  yield wait(2);yield camera.hit('empty','press');yield wait(2);yield camera.hit('tare','press');
  // The receiver has not moved since its visible initial indication.
  yield* photo('before-fill','补水前实屏：静态水头、去皮质量及接水车位置。');
  const beforeFill=hydraulic();
  yield front();
  if(beforeFill.headMm<280) {
   yield camera.hit('pump','press');
   yield wait((280-beforeFill.headMm)*calibration.areaCm2*1e-7/G.pumpM3s);
   yield camera.hit('pump','press');yield wait(.5);
  }
  yield* photo('prepare','第一段起点实屏：泵已停，闸板关闭，接水车就位；质量与时钟读数均为实际起点。');
  let start=hydraulic();
  const estimates=[];
  for(let trial=1;trial<=2;trial++) {
   yield front();
   if(trial>1) {
    yield camera.hit('reset','press');
    yield* photo('second-start','第二段起点实屏：静态水头、质量与复位后的时钟。');
    start=hydraulic();yield front();
   }
   yield camera.hit('timer','press');yield camera.hit('gate','turn',4);
   if(trial===1) {
    yield wait(10);yield front();
    yield* photo('jet','全开排水：射流从孔口进入接水容器，射流末端与容器口部均在视野内。流动时天平有冲击载荷。',jetView(state));
    yield wait(10);
   } else yield wait(20);
   yield front();yield camera.hit('gate','turn',-4);yield camera.hit('timer','press');yield wait(2);
   let end;
   yield* photo(trial===1?'first':'second',()=>{
    end=hydraulic();
    return `第 ${trial} 段末实屏：h = ${end.headMm.toFixed(1)} mm，m = ${end.massG.toFixed(1)} g，t = ${end.elapsedS.toFixed(2)} s；关闸后的静态读数。`;
   });
   const massG=end.massG-start.massG,timeS=end.elapsedS-start.elapsedS,c=calibration;
   const inventoryG=(start.headMm-end.headMm)/1000*c.areaCm2*1e-4*c.rho*1000;
   const recovery=massG/inventoryG;
   if(!(recovery>.985&&recovery<1.015))throw Error('集水与液位下降不闭合，请检查漏接或溢出');
   const a=Math.PI*(holeMm/2000)**2,rootMean=(Math.sqrt(start.headMm/1000)+Math.sqrt(end.headMm/1000))/2;
   const cd=massG/1000/(c.rho*a*Math.sqrt(2*c.g)*timeS*rootMean);
   estimates.push(cd);
   summary.readings.push({trial,start,end,holeMm,massG:Number(massG.toFixed(1)),timeS:Number(timeS.toFixed(2)),recovery,coefficient:cd});
  }
  const coefficient=Number(((estimates[0]+estimates[1])/2).toFixed(4));
  note('result','终章：仪表保持第二段末的液位、静态质量和时间读数；已由测量数据提交无量纲流量系数。',true,5.5);
  yield {action:'answer',coefficient};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
