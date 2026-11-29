import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,sourceView,thermalView,markView,calibrationView,rtdCalibrationView,ratioCalibrationView,bathView,routingView} from './render.js';

export function createPolicy(state,renderer,view,readings) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const visible=id=>{
  const r=readings[id]();
  if(!r)throw Error('当前画面未完整显示可读仪表：'+id);
  return r;
 };
 const source=()=>visible('source'),thermal=()=>visible('thermal'),meter=()=>visible('meter');
 let ntcCal=null,tempCal=null,ratioCal=null,railMeanMV=null,railOffsetMV=null;
 const lerp=(x,x0,x1,y0,y1)=>y0+(x-x0)*(y1-y0)/(x1-x0);
 function elementTemperature(indicated) {
  if(!tempCal)throw Error('尚未读取温度校准牌');
  return indicated<=tempCal.ind40C?
   lerp(indicated,tempCal.ind35C,tempCal.ind40C,35,40):
   lerp(indicated,tempCal.ind40C,tempCal.ind45C,40,45);
 }
 function bypassResistance(elementC) {
  return elementC<=40?lerp(elementC,35,40,ntcCal.r35Ohm,ntcCal.r40Ohm):
   lerp(elementC,40,45,ntcCal.r40Ohm,ntcCal.r45Ohm);
 }
 const setI=value=>turnTo('current',Number((Math.round(value/G.current.quantum)*G.current.quantum).toFixed(3)),
  ()=>source().setMA,G.current.pitch);
 const setT=value=>turnTo('temperature',value,()=>thermal().setC,G.temperature.pitch);
 const aim=pose=>camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 function* focus(pose) {
  // The target may already project inside the current public image. Only
  // reset when the standard camera helper cannot form a legal focus action.
  let action;
  try {action=aim(pose);} catch {yield front();action=aim(pose);}
  yield action;
 }
 // Caption the already rendered frame; do not add a camera/measurement macro.
 const capture=(name,caption)=>note(name,caption,false);
 function sourceCurrent(off=false) {
  const r=source();
  if(off) {
   if(r.regulation!=='OFF'||r.currentMA!==0)throw Error('源的零电流状态尚未建立');
  } else if(r.regulation!=='CC'||Math.abs(r.currentMA-r.setMA)>.00051)
   throw Error('源的实际总电流尚未稳定');
  return r.currentMA;
 }
 // Read only the last rendered reference digits and lit residual division.
 // Exact zero is NOT required: the residual is a calibrated signed reading.
 const ranges=[200,20,2,.2];
 function* adjust(id,desired,old,pitch) {
  const turns=(desired-old)/pitch;if(Math.abs(turns)<1e-9)return;
  let action;
  try {action=camera.hit(id,'turn',turns);} catch {
   yield front();action=camera.hit(id,'turn',turns);
   yield action;yield aim(meterView(state));return;
  }
  yield action;
 }
 function trackAt(dial) {
  // Only the eleven resistance values printed in the last rendered certificate.
  const table=ratioCal.trackRMinusOhm;
  if(!Array.isArray(table)||table.length!==11)throw Error('未完整读到轨道校准表');
  const position=Math.max(0,Math.min(10,(dial+1000)/200)),n=Math.min(9,Math.floor(position));
  const R=lerp(position,n,n+1,table[n],table[n+1]);
  return {x:2*R/ratioCal.trackOhm-1,gradient:(table[n+1]-table[n])/(.1*ratioCal.trackOhm)};
 }
 const terms=r=>{
  const {x}=trackAt(r.dialPermille),a=ratioCal.trackOhm/(4*ratioCal.loadOhm),d=1+a*(1-x*x);
  return {A:x/d+r.residualDivision*r.fullScalePermille/20000,C:1/d};
 };
 function* nativeVoltage() {
  for(let n=0;n<40;n++) {
   const r=meter(),index=ranges.indexOf(r.fullScalePermille);
   if(index<0)throw Error('未读到比例残差量程');
   if(!r.overload&&index===3)return r;
   if(r.overload&&index>0) {
    yield* adjust('sensitivity',0,index,G.sensitivity.pitch);continue;
   }
   if(r.overload) {
    const desired=Math.max(G.reference.min,Math.min(G.reference.max,r.dialPermille+r.overload*r.fullScalePermille));
    if(desired===r.dialPermille)throw Error('分压器行程不足');
    yield* adjust('reference',desired,r.dialPermille,G.reference.pitch);continue;
   }
   // Feedback-only centering. An approximate positive derivative suffices;
   // the result is always read from the actual residual, never the setpoint.
   const {x,gradient}=trackAt(r.dialPermille),a=ratioCal.trackOhm/(4*ratioCal.loadOhm),d=1+a*(1-x*x);
   const q=railMeanMV===null?0:railOffsetMV/railMeanMV;
   const derivative=gradient*(d+2*a*x*(q+x))/(d*d);
   const estimate=r.dialPermille+r.residualDivision*r.fullScalePermille/20/derivative;
   const desired=Math.max(G.reference.min,Math.min(G.reference.max,Math.round(estimate*10)/10));
   yield* adjust('reference',desired,r.dialPermille,G.reference.pitch);
   yield* adjust('sensitivity',index+1,index,G.sensitivity.pitch);
  }
  throw Error('未建立可读的比例残差区间');
 }
 function* selectInput(mode) {
  const old=['D1','SHORT','STD'].indexOf(meter().inputLabel);
  if(old<0)throw Error('不可见输入选择');
  yield* adjust('input',mode,old,G.input.pitch);
  yield wait(10); // the original 0.6 s voltage response, not an auto-calibration
 }
 function* calibrateVoltage() {
  if(state.variant==='module') {
   // The rear table strip is behind the tall housing in FRONT. A normal
   // public overhead look exposes it before selecting its printed surface.
   yield front();
   yield {action:'look',vertical:85-view().vertical,horizontal:-view().horizontal};
  }
  yield* focus(ratioCalibrationView(state));ratioCal=visible('ratioCalibration');
  summary.ratioCertificate={...ratioCal};
  capture('ratio-circuit','分段同质轨道的轴位置 / R− 校准表、分压器电路、阻值与独立 500.000 mV 标准。');
  yield* focus(meterView(state));
  yield* selectInput(1);const zero=yield* nativeVoltage();
  capture('ratio-short',`INPUT SHORT；DIAL ${zero.dialPermille.toFixed(1)} ‰；${zero.residualDivision} DIV；FS ±${zero.fullScalePermille} ‰。`);
  yield* selectInput(2);const standard=yield* nativeVoltage();
  capture('ratio-standard',`INPUT STD；DIAL ${standard.dialPermille.toFixed(1)} ‰；${standard.residualDivision} DIV；FS ±${standard.fullScalePermille} ‰。`);
  const z=terms(zero),v=terms(standard);
  railMeanMV=ratioCal.standardMV/(v.A-v.C*z.A/z.C);
  railOffsetMV=-railMeanMV*z.A/z.C;
  summary.voltageCalibration={zero:{...zero},standard:{...standard},railMeanMV,railOffsetMV};
  if(!(railMeanMV>0))throw Error('电压标定矩阵不可逆');
  yield* selectInput(0);
 }
 function* voltage() {
  if(railMeanMV===null)throw Error('尚未观测独立标准');
  const r=yield* nativeVoltage(),t=terms(r);
  return {...r,voltageMV:railMeanMV*t.A+railOffsetMV*t.C};
 }
 function* row(label,currentMA) {
  const r=yield* voltage();
  return {label,temperatureC:r.probeC,voltageMV:r.voltageMV,currentMA,
   native:{dialPermille:r.dialPermille,fullScalePermille:r.fullScalePermille,
    residualDivision:r.residualDivision,overload:r.overload,inputLabel:r.inputLabel}};
 }
 const caption=r=>`INPUT ${r.native.inputLabel}；DIAL ${r.native.dialPermille.toFixed(1)} ‰；残差 ${r.native.residualDivision} DIV，FS ±${r.native.fullScalePermille} ‰；Pt100 IND ${r.temperatureC.toFixed(2)} °C。`;
 function save(name,r) {summary.readings.push(r);capture(name,caption(r));return r;}
 function* settle() {
  // Temperature remains readable during voltage overload. Do not waste
  // fine-balance actions chasing a plainly moving thermal transient.
  let previous=meter().probeC;
  for(let n=0;n<12;n++) {
   yield wait(120);const temperature=meter().probeC;
   if(Math.abs(temperature-previous)<.011) {
    const before=yield* voltage();yield wait(30);const after=yield* voltage();
    if(Math.abs(after.probeC-before.probeC)<.011&&Math.abs(after.voltageMV-before.voltageMV)<.021)return;
   }
   previous=temperature;
  }
  throw Error('在公开等待时间内，电表读数仍未稳定');
 }
 function* onPoint(name,zero) {
  const Rprinted=bypassResistance(elementTemperature(zero.temperatureC));
  yield* focus(sourceView(state));
  // 0.600 V is the printed calibration excitation, not a hidden diode value.
  yield* setI(G.markedMA+600/Rprinted);
  if(source().regulation==='OFF')yield camera.hit('power','press');
  for(let n=0;n<4;n++) {
   yield wait(30);
   const forceMA=sourceCurrent();
   capture('source-'+name,`I SUM = ${forceMA.toFixed(3)} mA；CC。`);
   yield* focus(meterView(state));
   const measured=yield* row(name+' ON',forceMA);
   if(Math.abs(measured.temperatureC-zero.temperatureC)>.015)throw Error('ON/OFF 温度不匹配');
   const dropMV=measured.voltageMV-zero.voltageMV;
   const inferredDiodeMA=forceMA-dropMV/Rprinted; // mV/ohm = mA
   if(Math.abs(inferredDiodeMA-G.markedMA)<=.001) {
    save(name,measured);return measured;
   }
   const desiredForce=G.markedMA+dropMV/Rprinted;
   if(desiredForce<G.current.min||desiredForce>G.current.max)throw Error('所需总电流超出仪器行程');
   yield* focus(sourceView(state));yield* setI(desiredForce);
  }
  throw Error('未在原生电流分辨率内建立 D1 工作电流');
 }
 function* actions() {
  note('overview','PN 结、外部并联 NTC、铜 FORCE 回路与高阻 SENSE / Pt100 电表。',false);
  yield aim(markView(state));
  capture('mark','铭牌工作点：I* (D1) = 1.000 mA；Pt100 元件 T* = 40.00 °C。');
  yield* focus(calibrationView(state));
  ntcCal=visible('calibration');summary.calibration={...ntcCal};
  capture('calibration',`NTC 校准：35 °C ${ntcCal.r35Ohm} Ω；40 °C ${ntcCal.r40Ohm} Ω；45 °C ${ntcCal.r45Ohm} Ω。`);
  yield* focus(rtdCalibrationView(state));
  tempCal=visible('rtdCalibration');summary.rtdCalibration={...tempCal};
  capture('rtd-calibration',`施加 35/40/45 °C；二线指示 ${tempCal.ind35C.toFixed(2)}/${tempCal.ind40C.toFixed(2)}/${tempCal.ind45C.toFixed(2)} °C。`);
  const lowSet=Number((Math.ceil(tempCal.ind35C/G.temperature.quantum)*G.temperature.quantum).toFixed(1));
  const highSet=Number((Math.floor(tempCal.ind45C/G.temperature.quantum)*G.temperature.quantum).toFixed(1));

  yield* calibrateVoltage();

  // Public camera-only inspection evidence; no new measurement requirement.
  yield* focus(routingView(state));
  capture('routing-rear','浴槽后侧：二线温度引线沿横梁后方进入液面。');
  yield* focus(bathView(state));
  capture('routing-front','浴槽前侧：D1、Pt100、NTC 与浸入式引线圈。');
  yield* focus(sourceView(state));
  capture('initial-source','源表：I SUM、SET 和当前输出状态。');
  if(source().regulation!=='OFF')yield camera.hit('power','press');
  yield wait(5);const lowZeroCurrent=sourceCurrent(true);
  capture('source-off-low',`I SUM = ${lowZeroCurrent.toFixed(3)} mA；OFF。`);
  yield* focus(thermalView(state));yield* setT(lowSet);
  capture('thermal',`温控器：SET IND ${lowSet.toFixed(1)} °C；BATH IND 为二线读数。`);
  yield* focus(meterView(state));yield* settle();
  const loZero=save('zero-low',yield* row('低温 OFF',lowZeroCurrent));
  const lo=yield* onPoint('lower',loZero);

  yield* focus(sourceView(state));yield camera.hit('power','press');
  yield wait(5);const highZeroCurrent=sourceCurrent(true);
  capture('source-off-high',`I SUM = ${highZeroCurrent.toFixed(3)} mA；OFF。`);
  yield* focus(thermalView(state));yield* setT(highSet);
  capture('high-set',`温控器：SET IND ${highSet.toFixed(1)} °C；BATH IND 为二线读数。`);
  yield* focus(meterView(state));yield* settle();
  const hiZero=save('zero-high',yield* row('高温 OFF',highZeroCurrent));
  const hi=yield* onPoint('upper',hiZero);
  const lowElementC=elementTemperature(lo.temperatureC),highElementC=elementTemperature(hi.temperatureC);
  if(!(lowElementC<G.markedC&&highElementC>G.markedC))throw Error('参考温区不包含标记元件温度');
  // Only the displayed resistance certificate, raw voltage, source current and
  // Pt100 readings were used. No exact NTC function, branch state or target read.
  const lowDrop=lo.voltageMV-loZero.voltageMV,highDrop=hi.voltageMV-hiZero.voltageMV;
  const coefficient=(highDrop-lowDrop)/(highElementC-lowElementC);
  yield* focus(markView(state));capture('calculation','工作点与导线材料铭牌。');
  note('result','测量记录结束；提交量的单位为 mV/K。',true,5.5);
  yield {action:'answer',coefficient:Number(coefficient.toFixed(3))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
