import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,opticsView,detectorView,constantsView,inputView,calibrationView,receiverView,couplingView,housingSupportView,railSupportView} from './geometry.js';
import {fitDriver,predictedBlank,calibratedCellRMS,generatorForCellRMS,fitPhotovoltaic,photoFromReading} from './calibration.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay(),roundV=v=>Number((Math.round(v/.001)*.001).toFixed(3));
 const setV=v=>turnTo('drive',roundV(v),()=>read().setV,.5);
 const setA=a=>turnTo('analyzer',Math.round(a*10)/10,()=>read().angleDeg,15);
 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  if(name==='coupling'||name==='detector') {
   // A second ordinary look focuses the now-visible plate after raising the
   // viewing angle; the first look may legitimately hit the housing instead.
   note(name+'-detail',caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  }
 }
 function observed(kind) {
  const r=read();
  if(!r.power||r.overload||!Number.isFinite(r.outputMV)||!Number.isFinite(r.voltageV))throw Error('需要有效原生读数');
  const row={kind,generatorV:r.voltageV,A:r.angleDeg,outputMV:r.outputMV,shutterOpen:r.shutterOpen};
  summary.readings.push(row);return row;
 }
 function* blank(v,kind) {
  if(read().shutterOpen)yield camera.hit('shutter','press');
  yield* setV(v);yield wait(20);return observed(kind);
 }
 function* pulse(v,a,kind) {
  if(read().shutterOpen)yield camera.hit('shutter','press');
  yield* setA(a);yield* setV(v);yield wait(20);
  const blankMV=read().outputMV;
  yield camera.hit('shutter','press');yield wait(.300);
  const row=observed(kind);Object.assign(row,{elapsedS:.300,blankMV});return row;
 }
 function* measure(v,kind,fit,load) {
  const row=yield* pulse(v,0,kind);return {...row,...photoFromReading(row,fit,load)};
 }
 const interpolate=(l,h,t)=>l.generatorV+(h.generatorV-l.generatorV)*Math.max(0,Math.min(1,(t-l.currentUA)/(h.currentUA-l.currentUA)));
 function* actions() {
  note('overview','液晶盒、检偏器、后置接收窗和交流耦合光伏探测器',false);
  yield* photo('housing-support','主机支脚与基座接触',housingSupportView(state));yield front();
  if(state.variant==='bench') {yield* photo('rail-support','光轨支承与基座接触',railSupportView(state));yield front();}
  yield* photo('optics','液晶盒后是检偏器，随后是 RX 窗与光伏探测器',opticsView(state));yield front();
  yield* photo('detector','硅光伏探测器、负载缓冲器和 PV / RL / BUF / RC 标识',detectorView(state));yield front();
  yield* photo('constants','定义铭牌：实际 A 平行 P、有限 CELL 0/8 V 光学端点',constantsView(state));yield front();
  yield* photo('input','CELL 校准电容与下游虚地求和输入',inputView(state));yield front();
  yield* photo('calibration','对数前级直流特性与原始校准对',calibrationView(state));yield front();
  yield* photo('receiver','后置接收窗透过率、光伏负载和电路标识',receiverView(state));yield front();
  yield* photo('coupling','光学信号交流耦合电路与 RC、均方检波时间常数铭牌',couplingView(state));yield front();
  if(!read().power)yield camera.hit('power','press');
  const zero=yield* blank(0,'零驱动遮光背景');
  yield* photo('dark0',`遮光 GEN ${zero.generatorV.toFixed(3)} V，${zero.outputMV.toFixed(3)} mV RMS`);yield front();
  const low=yield* blank(.75,'低幅遮光标定'),middle=yield* blank(2,'过渡区遮光标定'),high=yield* blank(8,'高幅遮光标定');
  yield* photo('driver-high',`遮光 GEN ${high.generatorV.toFixed(3)} V，${high.outputMV.toFixed(3)} mV RMS`);yield front();
  const fit=fitDriver(zero,low,middle,high),check=yield* blank(4,'驱动独立复核');
  const predicted=predictedBlank(check.generatorV,fit.gain,fit.limitV,fit.darkUA,fit.crossoverV);
  if(Math.abs(predicted-check.outputMV)>.05)throw Error('驱动校准复核不符');
  summary.driverCalibration={observed:{zero,low,middle,high},fit,check:{...check,predictedMV:predicted}};
  yield* photo('driver-check',`遮光复核 GEN ${check.generatorV.toFixed(3)} V，${check.outputMV.toFixed(3)} mV`);yield front();
  const rows=[];for(const a of [0,30,67,90])rows.push(yield* pulse(0,a,'零场开闸脉冲负载校准'));
  const load=fitPhotovoltaic(rows.slice(0,3),fit),test=photoFromReading(rows[3],fit,load);
  if(Math.abs(test.currentUA-(load.p+load.q))>.08)throw Error('负载校准独立角度复核不符');
  summary.receiverCalibration={rows,fit:load,check:test};
  yield* photo('receiver-check',`开闸后0.300 s，A=90.0°，${rows[3].outputMV.toFixed(3)} mV RMS`);yield front();
  const endpoint0=yield* measure(0,'A0 光学低端点脉冲',fit,load);
  yield* photo('low',`开闸后0.300 s，GEN 0 V，A=0°，${endpoint0.outputMV.toFixed(3)} mV RMS`);yield front();
  const endpoint8=yield* measure(generatorForCellRMS(8,fit),'有限 CELL8 光学高端点脉冲',fit,load);
  yield* photo('high',`开闸后0.300 s，GEN ${endpoint8.generatorV.toFixed(3)} V，A=0°，${endpoint8.outputMV.toFixed(3)} mV RMS`);yield front();
  summary.opticalEndpoints={endpoint0,endpoint8};
  if(endpoint8.currentUA-endpoint0.currentUA<1)throw Error('有限光学端点未分离');
  let start=endpoint0;const answer={};
  for(const [field,fraction] of [['v10',.1],['v90',.9]]) {
   const target=endpoint0.currentUA+fraction*(endpoint8.currentUA-endpoint0.currentUA);
   note('scan-'+field,'固定 A=0° 扫描发生器并记录开闸后的真实 RMS 脉冲读数',false);
   let lower=start,upper;
   do {upper=yield* measure(Math.min(endpoint8.generatorV,lower.generatorV+.5),field+' 粗扫',fit,load);
    if(upper.currentUA>=target)break;lower=upper;
    if(lower.generatorV>=endpoint8.generatorV)throw Error('阈值未包围');
   } while(true);
   while(upper.generatorV-lower.generatorV>.0011) {
    const mid=yield* measure((lower.generatorV+upper.generatorV)/2,field+' 细扫',fit,load);
    if(mid.currentUA<target)lower=mid;else upper=mid;
   }
   summary.brackets??={};summary.brackets[field]={lower,upper,targetCurrentUA:target};
   const checked=yield* measure(interpolate(lower,upper,target),field+' 复核',fit,load);start=checked;
   answer[field]=roundV(calibratedCellRMS(checked.generatorV,fit));
   yield* photo(field,`开闸后0.300 s，GEN ${checked.generatorV.toFixed(3)} V，A=0°，${checked.outputMV.toFixed(3)} mV RMS`);yield front();
  }
  const r=read();yield* photo('result',`高阈值脉冲复核，开闸后0.300 s：GEN ${r.voltageV.toFixed(3)} V，A=${r.angleDeg.toFixed(1)}°，${r.outputMV.toFixed(3)} mV RMS`);
  summary.estimate={...answer,units:'cell V rms',publicToleranceV:G.answerToleranceV};
  note('terminal',`提交液晶盒端阈值 ${answer.v10.toFixed(3)} / ${answer.v90.toFixed(3)} V rms`,true,5.5);
  yield {action:'answer',...answer};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
