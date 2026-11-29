import {referenceTools} from '../shared/bench-metrology.js';
import {G,fieldView,driveView,scopeView,conditionsView,opticalView} from './scanning-geometry.js';
import {measuredPeaks,zeroOrderPair,piOrderPlan,sigmaPair} from './scanning-analysis.js';

export function createScanningPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Policy-owned notebook, exported only through the recorder-isolated namespace.
 // Never use state.evidence for readings obtained while polling nextReference().
 const reductionEvidence=[];
 summary.evidence=reductionEvidence;
 const set=(id,x)=>turnTo(id,x,()=>state[id],G.controls[id].perTurn);
 const hit=id=>camera.hit(id,'press');
 function* photo(name,caption,pose=scopeView(),duration=3.4){
  yield front();note(name,caption,true,duration);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* acquire(){
  yield front();if(state.run)yield hit('run');
  yield hit('clear');yield hit('run');
  // An ordinary continuous sweep, genuinely advanced in physical time. No spectrum-query action.
  yield wait(2);yield wait(2);yield hit('run');
  const d=readDisplay();if(!d.trace.length)throw Error('No completed forward scan');
  return d;
 }
 function* cursors(a,b){
  yield front();yield* set('cursorA',a);yield* set('cursorB',b);
  const raw=readDisplay();return {...raw,deltaNm:Math.abs(raw.cursorB-raw.cursorA)};
 }
 function* field(level,index){
  yield front();yield* set('current',level);
  if(!state.magnet)yield hit('magnet');if(state.reverse)yield hit('reverse');
  yield wait(2);const positive=readDisplay();
  yield* photo('field'+index+'-forward','正向磁场：记录 Hall 电压 '+positive.hallMv.toFixed(3)+' mV',fieldView());
  yield front();yield hit('reverse');yield wait(2);const negative=readDisplay();
  yield* photo('field'+index+'-reverse','同电流换向并等稳定：U−='+negative.hallMv.toFixed(3)+' mV；B=|U+−U−|/(2S) 消除 Hall 零偏。',fieldView(),5.5);
  const B=Math.abs(positive.hallMv-negative.hallMv)/(2*positive.calibration.hallSensitivity);
  summary.readings.push({kind:'Hall polarity pair',levelA:positive.currentA,positiveMv:positive.hallMv,
   negativeMv:negative.hallMv,sensitivityMvPerT:positive.calibration.hallSensitivity,fieldT:B});
  yield front();yield hit('reverse');yield wait(2);
  return B;
 }
 function* piMeasurement(index,B,zeroFSR,fsrHz){
  yield front();yield* set('analyzer',0);
  const display=yield* acquire();
  const peaks=measuredPeaks(display),p=piOrderPlan(peaks,zeroFSR);
  let m=yield* cursors(p.a,p.b);
  const a=m.cursorA,b=m.cursorB,split=m.deltaNm;
  yield* photo('pi'+index+'-split','π 外两峰：Δk=1，光标间距 '+split.toFixed(1)+' nm');
  m=yield* cursors(a,p.next);const order=m.deltaNm;
  yield* photo('pi'+index+'-order','保持 A，移 B 到同分量下一纵模：间距 '+order.toFixed(1)+' nm');
  const frequencyHz=fsrHz*split/order;
  const measurement={kind:'pi outer pair',factor:1,fieldT:B,aNm:a,bNm:b,nextNm:m.cursorB,
   splitNm:split,orderNm:order,ratio:split/order,frequencyHz,
   individualEm:4*Math.PI*frequencyHz/B,frame:display.frame,nativePeaks:peaks};
  summary.readings.push(measurement);
  return measurement;
 }
 note('overview','汞异常塞曼效应：扫腔透射峰、相邻纵模与独立磁场标定。只提交 e/m（C/kg）。',false);
 function* actions(){
  yield* photo('optics','横向光路：汞灯—准直—偏振片—压电 FP 腔—光电倍增管；无环径读数',opticalView());
  yield* photo('conditions','由汞项与 g 因子推导 k=g_um_u−g_lm_l：π 为 −1/2,0,+1/2；σ 为 ±1,±3/2,±2。',conditionsView(),7);
  const calibration=readDisplay().calibration;
  const fsrHz=299792458/(2*calibration.index*calibration.gapMm*.001);
  yield front();if(state.run)yield hit('run');if(state.magnet)yield hit('magnet');
  if(state.reverse)yield hit('reverse');if(!state.lamp)yield hit('lamp');
  yield* set('current',0);yield* set('bias',12);yield* set('span',76);yield* set('period',4);
  yield* set('gain',1.5);yield* set('analyzer',0);yield wait(2);
  const zeroHall=readDisplay().hallMv;
  yield* photo('drive','扫幅 76 V、周期 4 s；横轴取电容位移，不假定 PZT 电压线性',driveView());
  const zero=yield* acquire(),zp=zeroOrderPair(measuredPeaks(zero));
  const z=yield* cursors(zp.a,zp.b),zeroFSR=z.deltaNm;
  summary.readings.push({kind:'zero field',hallMv:zeroHall,aNm:z.cursorA,bNm:z.cursorB,orderNm:zeroFSR,fsrHz});
  yield* photo('zero','零场未分裂谱线及相邻纵模：'+zeroFSR.toFixed(1)+' nm；FSR 由 10.000 mm 腔长标定');
  const B1=yield* field(.9,1),p1=yield* piMeasurement(1,B1,zeroFSR,fsrHz);
  yield front();yield* set('analyzer',90);
  const sigma=yield* acquire(),pair=sigmaPair(measuredPeaks(sigma),p1.splitNm);
  const sm=yield* cursors(pair.a,pair.b);
  const sigmaFrequencyHz=fsrHz*sm.deltaNm/p1.orderNm;
  const sigmaEm=4*Math.PI*sigmaFrequencyHz/(.5*B1);
  summary.readings.push({kind:'sigma adjacent same-group pair',factor:.5,aNm:sm.cursorA,bNm:sm.cursorB,
   splitNm:sm.deltaNm,fieldT:B1,frequencyHz:sigmaFrequencyHz,em:sigmaEm});
  yield* photo('sigma','偏振片 90°：σ 同组相邻分量 Δk=1/2，不可当成正常塞曼两侧峰');
  const B2=yield* field(1.4,2),p2=yield* piMeasurement(2,B2,zeroFSR,fsrHz);
  // Measured slope through the demonstrated zero-field origin. Neither B nor em is read from state.
  const slope=(B1*p1.frequencyHz+B2*p2.frequencyHz)/(B1*B1+B2*B2);
  const em=4*Math.PI*slope;
  const intercept=(p1.frequencyHz*B2-p2.frequencyHz*B1)/(B2-B1);
  summary.readings.push({kind:'reduction',frequencyPerTesla:slope,interceptHz:intercept,sigmaCheckEm:sigmaEm,em});
  // Keep a value copy of the measured reduction in the author notebook; neither
  // recording it nor yielding the answer is an additional world action.
  reductionEvidence.push(structuredClone({source:'native XY ADC + manual public cursors + calibrated Hall reversal',
   zeroFSRnm:zeroFSR,measurements:[p1,p2],sigmaCheckEm:sigmaEm,em}));
  note('result','用 π 外峰 Δν/Δk 对 B 的斜率求得 e/m ≈ '+em.toExponential(5)+' C/kg；σ 因子另行核对。',true,6);
  yield {action:'answer',em:Number(em.toPrecision(9))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
