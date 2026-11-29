// State-assisted targeting ONLY. All numerical inputs below are the rounded
// native balance, certificate, terminal meters, Pt display and stopwatch.
import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,specimenView,massView,calibrationView,driveView} from './electrical-geometry.js';
import {estimateElectrical} from './electrical-physics.js';
import {createElectricalScanPolicy} from './electrical-scan-reference.js';

export function createElectricalPolicy(state,renderer,view,readDisplay) {
 if(readDisplay().calibration.sensor==='tip')return createElectricalScanPolicy(state,renderer,view,readDisplay);
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 note('eh-overview','电能定量加热钻孔试样；称量、插入探头、加热，再断电观察冷却。',false,4);
 const rows=[];
 const command=(id,to)=>turnTo(id,to,()=>readDisplay().drive[id].target,G.feedPitch);
 function* photo(name,caption,pose) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function record() {
  const r=readDisplay(),row={t:r.t,T:r.T,V:r.V,I:r.I,heatingTime:r.heatingTime,off:!r.output};
  rows.push(row);return row;
 }
 function* actions() {
  yield front();const roomNative=readDisplay().ambient;
  if(readDisplay().output)yield camera.hit('output','press');
  yield camera.lookAt(driveView().target,0,14,driveView().zoom);
  yield* command('heater',0);yield* command('probe',0);yield* command('jacket',0);
  for(let i=0;i<6;i++)yield wait(2);
  yield front();
  yield* photo('eh-mass','先读天平净质量：仅试样 X；支座已去皮，插入件由独立支架承重。',massView());
  const mass=readDisplay().mass;summary.readings.push({kind:'balance',massKg:mass});
  yield front();
  yield* photo('eh-addenda','另计电热器 12.0 J/K 与 Pt 探头 1.8 J/K 的标定热容，不把它们算成试样质量。',calibrationView());
  const cert=readDisplay();
  const inputs={mass,heaterCapacity:cert.heaterCapacity,probeCapacity:cert.probeCapacity,ambient:roomNative};
  summary.readings.push({kind:'calibration',...inputs});
  yield front();yield camera.lookAt(driveView().target,0,14,driveView().zoom);
  yield* command('jacket',55);yield* command('heater',58);yield* command('probe',58);
  yield front();
  yield* photo('eh-inserting','电动进给按真实时间移动；双孔导向、孔底限位，保温罩从两侧合拢。',specimenView());
  for(let i=0;i<6;i++)yield wait(2);
  yield front();
  yield* photo('eh-contact','插入深度 50 mm，探头与试样热接触；等待后再记初温。',driveView());
  yield front();
  yield* photo('eh-initial','记录初温和室温；电压、电流读数取自电热器实际端子，而不是旋钮设定。',meterView());
  yield* turnTo('voltage',15,()=>readDisplay().voltageSet,G.voltagePitch);
  yield camera.hit('resetClock','press');yield camera.hit('clock','press');
  yield camera.hit('output','press');record();
  for(let i=0;i<120;i++) {
   yield wait(2);const r=record();
   if(i===59)note('eh-heating','通电 '+r.heatingTime.toFixed(2)+' s：'+r.V.toFixed(2)+' V，'+r.I.toFixed(3)+' A，'+r.T.toFixed(2)+' °C。每 2 s 记录一次并积分 VI。',false,4);
  }
  const endHeating=readDisplay();summary.readings.push({kind:'power-off boundary',...endHeating});
  note('eh-switch-off','通电 240 s 后断电；通电计时保持，独立秒表继续。冷却不是预设曲线。',true,4);
  yield camera.hit('output','press');record();
  for(let i=0;i<50;i++) {
   yield wait(2);record();
   if(i===9)note('eh-relaxation','断电后电热器与探头先向试样趋于共同温度；舍去早期弛豫段来拟合冷却率。',false,4);
  }
  const fit=estimateElectrical(rows,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));
  summary.calculation={...fit,massKg:mass,addenda_J_per_K:inputs.heaterCapacity+inputs.probeCapacity};
  note('eh-cooling','断电后实际冷却 100 s：用末段 ln(T−室温) 斜率估计 k。测得能量 '+fit.Q.toFixed(1)+' J，冷却修正 '+fit.correction.toFixed(3)+' K。',false,4.5);
  yield camera.hit('clock','press');
  note('eh-result','C总 = ∫VI dt / [ΔT + k∫(T−室温)dt]；扣除 13.8 J/K 后除以净质量，c_X ≈ '+fit.c.toFixed(2)+' J/(kg K)。',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
