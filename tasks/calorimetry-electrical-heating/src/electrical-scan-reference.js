// Spatial sampling with the ONE native Pt display. No private conductivity,
// node temperatures, energy/loss counters, material identity, or target input.
import {referenceTools} from '../shared/bench-metrology.js';
import {massView,calibrationView,specimenView,meterView} from './electrical-geometry.js';
import {scanDepths,estimateSpatialElectrical} from './spatial-estimator.js';
const survey={target:[-6,-151,96],horizontal:0,vertical:8,zoom:1.78};
export function createElectricalScanPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view),rows=[],stations=[];
 note('es-overview','电功量热初态：真实进给、分体保温罩、单支局部 Pt 温度计；X 净质量单独称量。',false,4);
 const pose=v=>camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);
 const command=(id,to)=>turnTo(id,to,()=>readDisplay().drive[id].target,5);
 function record() {const r=readDisplay(),row={t:r.t,T:r.T,V:r.V,I:r.I,heatingTime:r.heatingTime,off:!r.output,depth:r.drive.probe.position};rows.push(row);return row;}
 function* photo(name,caption,v) {yield front();note(name,caption);yield pose(v);}
 function* actions() {
  yield front();const roomNative=readDisplay().ambient;if(readDisplay().output)yield camera.hit('output','press');
  yield* photo('es-mass','天平原生净读数只计试样 X；插入件由独立龙门架承重。',massView());
  const mass=readDisplay().mass;
  yield front();yield pose(survey);yield* command('probe',0);yield* command('heater',0);
  for(let j=0;j<40;j++)yield wait(30);
  yield* photo('es-room-reading','同一 Pt 探头在室内的原生读数与独立室温表。',meterView());
  const freeProbe=readDisplay().T;
  summary.readings.push({kind:'free probe and room',probe:freeProbe,room:roomNative});
  yield* photo('es-calibration','标定热容、圆柱与盲孔尺寸、Pt 端部敏感长度；这些是几何与校准数据，不是试样答案。',calibrationView());
  const cert=readDisplay(),inputs={mass,heaterCapacity:cert.heaterCapacity,probeCapacity:cert.probeCapacity,ambient:freeProbe,geometry:cert.calibration};
  summary.readings.push({kind:'calibration',...inputs});const depths=scanDepths(inputs.geometry);
  yield front();yield pose(survey);
  yield* command('jacket',55);yield* command('heater',58);yield* command('probe',depths[0]);
  yield* turnTo('voltage',18,()=>readDisplay().voltageSet,1);
  yield* photo('es-contact','已下达合罩与进给指令，此帧仍为原位置；行程只在 wait 中推进。',specimenView());
  for(let i=0;i<6;i++)yield wait(2);
  yield front();yield pose(survey);yield camera.hit('resetClock','press');yield camera.hit('clock','press');
  record();
  function* station(n) {
   const id=n%4;yield* command('probe',depths[id]);
   yield wait(6);record();
   const r=readDisplay();if(Math.abs(r.drive.probe.position-depths[id])>.11)throw Error('Unfinished public probe travel');
   stations.push({station:id,t:r.t,T:r.T,depth:r.drive.probe.position});
  }
  note('es-baseline','断电作端部深度扫描，记录未加热基线；每个温度均是移动后同一 Pt 灯泡的实际读数。',false,4);
  for(let n=0;n<4;n++)yield* station(n);
  yield* photo('es-initial','初始扫描结束的局部温度、室温与秒表；不把单点当作整体均温。',meterView());
  yield front();yield pose(survey);yield camera.hit('output','press');record();
  for(let n=4;n<28;n++) {
   yield* station(n);
   if(n===15){yield* photo('es-powered-reading','加热期间的实际端电压、电流和 Pt 温度；端子 VI 与秒表用于积分供能。',meterView());yield front();yield pose(survey);}
  }
  note('es-switch-off','实际通电 144 s 后断电；继续扫描不同深度，允许径向与轴向储热自行再分配。');yield camera.hit('output','press');record();
  for(let n=28;n<52;n++) {
   yield* station(n);
   if(n===31){yield* photo('es-relaxing','断电后的局部读数仍在变化；导热弛豫与室内散热同时存在。',meterView());yield front();yield pose(survey);}
  }
  const fit=estimateSpatialElectrical(rows,stations,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})),...stations.map(r=>({kind:'depth sample',...r})));
  summary.calculation={...fit,inputs};
  yield* photo('es-settled','末段原生读数：按时间对齐各深度样本，并检查后两段冷却斜率及剩余轴向温差。',meterView());
  yield camera.hit('clock','press');
  note('es-result','空间取样、端子电功积分与冷却修正给出 c_X ≈ '+fit.c.toFixed(2)+' J/(kg K)。只扣除已标定的附加热容。',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
