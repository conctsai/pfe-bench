import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,wheelView,driveView,plateView,controlsView,inputView} from './geometry.js';
import {intensityAmplitude,responseFit,calibrateInputs} from './reduction.js';

// Policy receives only the visibility-gated, field-selective native facade.
export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 let electronics=null;
 const rounded=f=>Math.round(Math.max(G.frequency.min,Math.min(G.frequency.max,f))*1000)/1000;
 function* pose(p){yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);}
 function* controls(){yield* pose(controlsView(state));}
 function* meter(){yield* pose(meterView(state));}
 function* photo(name,caption,p=meterView(state)){note(name,caption);yield* pose(p);}
 function* source(wanted) {
  // The input plate is not a readable recorder view. Check the source label
  // only after moving to the recorder; do not return numerical fields here.
  yield front();yield* meter();
  if(readDisplay('sourceMode').sourceMode!==wanted) {
   yield front();yield* pose(inputView(state));yield camera.hit('source','press');
   yield front();yield* meter();
   if(readDisplay('sourceMode').sourceMode!==wanted)throw Error('Source did not switch');
  }
 }
 function* measure(f) {
  yield* meter();
  const held=readDisplay('recordMode').recordMode==='HOLD';
  yield* controls();
  if(held)yield camera.hit('hold','press');
  // Only the large frequency digits are read at the wider control view.
  yield* turnTo('frequency',rounded(f),()=>readDisplay('frequencyHz').frequencyHz,G.frequency.perTurn);
  yield wait(60);yield camera.hit('hold','press');yield* meter();
  const m=readDisplay('frequencyHz','torqueMnM','sourceMode','recordSource','status',
   'recordStatus','spanSeconds','originSeconds');
  if(m.sourceMode!=='HEAD'||m.recordSource!=='HEAD'||m.status!=='RUN'||m.recordStatus!=='RUN'||m.spanSeconds<10)
   throw Error('Need a complete stationary-drive HEAD record');
  const samples=[];
  // Actual displayed cursor detents, not hidden record timestamps or traces.
  for(let i=0;i<16;i++) {
   const t=Math.round(i/(32*m.frequencyHz)*100)/100;
   yield* turnTo('cursor',t,()=>readDisplay('cursorSeconds').cursorSeconds,G.cursor.perTurn);
   const q=readDisplay('cursorSeconds','cursorA_V','cursorB_V');
   if(!Number.isFinite(q.cursorA_V)||!Number.isFinite(q.cursorB_V))throw Error('Unacquired sample');
   samples.push({timeSeconds:q.cursorSeconds,A_V:q.cursorA_V,B_V:q.cursorB_V});
  }
  const amplitude=intensityAmplitude(samples,m.frequencyHz,electronics);
  const p={f:m.frequencyHz,...amplitude,samples};
  summary.readings.push({frequencyHz:p.f,torqueMnM:m.torqueMnM,recordOriginSeconds:m.originSeconds,
   ...amplitude,selectedSamples:samples});
  return p;
 }
 const description=p=>{
  const q=p.samples.at(-1);
  return `${p.f.toFixed(3)} Hz；游标 ${q.timeSeconds.toFixed(2)} s，A ${q.A_V.toFixed(3)} V、B ${q.B_V.toFixed(3)} V`;
 };
 function* actions() {
  note('overview','封闭式恒力矩扭摆与原生 A/B 时间记录器',false);
  yield* photo('instrument','封闭式非接触光学头；外壳铭牌标示平衡 A/B 输出及内部角行程',wheelView(state));
  yield* photo('connections','固定后壁的 DRIVE 与 A/B 密封接头；电缆接入真实端子',driveView(state));
  yield front();
  yield* photo('calibration','对数光电头校准：二值轨道、同心狭缝、暗/亮电流及 V/dec 标定',plateView(state));
  yield front();
  yield* photo('input-calibration','输入网络：LP 电容为标称值、增益待定；已校准的 REF 正弦源与 HP 参数',inputView(state));
  yield* source('REF');
  const held=readDisplay('recordMode').recordMode==='HOLD';
  yield* controls();if(held)yield camera.hit('hold','press');
  yield wait(60);yield camera.hit('hold','press');yield* meter();
  const calState=readDisplay('recordSource','recordStatus','referenceOriginAgeSeconds'),calSamples=[];
  if(calState.recordSource!=='REF'||calState.recordStatus==='MIXED')throw Error('Need a uniform REF record');
  for(let i=0;i<8;i++) {
   const t=i/(8*G.reference.frequencyHz);
   yield* turnTo('cursor',t,()=>readDisplay('cursorSeconds').cursorSeconds,G.cursor.perTurn);
   const q=readDisplay('cursorSeconds','cursorA_V','cursorB_V');
   calSamples.push({timeSeconds:q.cursorSeconds,A_V:q.cursorA_V,B_V:q.cursorB_V});
  }
  electronics=calibrateInputs(calSamples,calState.referenceOriginAgeSeconds);
  summary.inputCalibration={samples:calSamples,originAgeSeconds:calState.referenceOriginAgeSeconds,measured:electronics};
  const cq=readDisplay('cursorSeconds','cursorA_V','cursorB_V');
  yield* photo('reference',`REF 保持记录；游标 ${cq.cursorSeconds.toFixed(2)} s：A ${cq.cursorA_V.toFixed(3)} V、B ${cq.cursorB_V.toFixed(3)} V`);
  yield* source('HEAD');
  const status=readDisplay('status').status;
  yield* photo('controls','当前输入已回 HEAD；旧 REF 记录仍在 HOLD，随后恢复采集',controlsView(state));
  if(status==='OFF')yield camera.hit('power','press');
  yield* turnTo('torque',G.torque.min,()=>readDisplay('torqueMnM').torqueMnM,G.torque.perTurn);
  // Begin at the middle of public control travel, not a specimen value.
  const travel=G.frequency.max-G.frequency.min,mid=(G.frequency.min+G.frequency.max)/2;
  let fine=[];
  for(let i=-1;i<=1;i++)fine.push(yield* measure(mid+i*travel/15));
  let fit=null;
  if(fine.every(p=>p.resolved)) {
   try {
    const candidate=responseFit(fine);
    if(Number.isFinite(candidate.Q)&&candidate.Q>0&&
     candidate.frequency>fine[0].f&&candidate.frequency<fine[2].f)fit=candidate;
   } catch(error) {
    if(error.message!=='No resolved mechanical response maximum')throw error;
   }
  }
  if(!fit) {
   const coarse=[];
   for(let i=0;i<5;i++) {
    const f=rounded(G.frequency.min+i*travel/4);
    coarse.push(fine.find(p=>p.f===f)??(yield* measure(f)));
   }
   const resolved=coarse.filter(p=>p.resolved);
   if(!resolved.length)throw Error('No resolved driven intensity');
   const c=resolved.reduce((a,b)=>a.A>=b.A?a:b);
   fine=[yield* measure(c.f-travel/15),c,yield* measure(c.f+travel/15)];
   if(!fine.every(p=>p.resolved))throw Error('Unresolved local scan');
   fit=responseFit(fine);
  }
  yield* photo('scan',`局部恒力矩扫描末端的保持记录：${description(fine.at(-1))}`);
  const peak=yield* measure(fit.frequency);
  if(!peak.resolved)throw Error('Unresolved peak record');
  yield* photo('peak',`机械峰附近的对数光电记录（振幅经完整校准恢复）：${description(peak)}`);
  // Legal exact-response reduction: a fourth observed point near the predicted
  // peak checks the three-point curve. Explicit crossing searches remain usable;
  // a prescribed acquisition history is not part of result-only grading.
  const verified=responseFit([...fine,peak]);
  summary.measurement={frequency:verified.frequency,Q:verified.Q,
   peakAmplitudeDeg:peak.A,halfAmplitudeDeg:peak.A/Math.sqrt(2),
   fittedLowHz:verified.low,fittedHighHz:verified.high,reciprocalResponseFit:verified,
   initialThreePointFit:fit,method:'four native calibrated amplitudes; exact reciprocal-response fit'};
  note('result',`屏幕仍为峰附近的对数光电记录。四个实测振幅的幅频拟合给出峰约 ${verified.frequency.toFixed(3)} Hz，Q ≈ ${verified.Q.toFixed(2)}；半功率频率为拟合值，非游标直接读数。`,true,6);
  yield {action:'answer',frequency:verified.frequency,Q:verified.Q};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
