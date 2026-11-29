import {createProfilePolicy} from './otdr-profile-reference.js';
import {createMetrologyPolicy} from './otdr-metrology-reference.js';
import {referenceTools} from '../shared/bench-metrology.js';
import {O,traceView,fiberView,cursorView} from './otdr-geometry.js';

export function createOtdrPolicy(state,renderer,view,read) {
 if(state.metrology)return createMetrologyPolicy(state,renderer,view,read);
 if(state.profile)return createProfilePolicy(state,renderer,view,read);
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Both recorder interfaces refer to the same public chapter sequence.
 state.referenceChapters=summary.chapters;
 const pulse=ns=>turnTo('pulse',ns,()=>read().pulseNs,O.pulsePitchNs);
 const cursor=(id,km)=>turnTo(id,km,()=>read()[id].distanceKm,O.cursorPitchKm);
 function* photo(name,caption,pose=traceView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function observe(kind) {
  const d=read(),a=d.cursorA,b=d.cursorB;
  if(a.flag!=='OK'||b.flag!=='OK'||!(b.distanceKm>a.distanceKm)||!(a.returnDb>b.returnDb))
   throw Error('OTDR cursors must be on an acquired, descending, in-range trace');
  const r={kind,wavelengthNm:d.wavelengthNm,pulseNs:d.pulseNs,
   A:{...a},B:{...b},deltaKm:d.deltaKm,rawLossDb:d.rawLossDb};
  summary.readings.push(r);return r;
 }
 const reduce=r=>(r.A.returnDb-r.B.returnDb)/(2*(r.B.distanceKm-r.A.distanceKm));
 function* actions() {
  note('overview','单端 OTDR：死区引纤串联待测卷盘，末端开路，无第二台探测器。',false);
  if(!read().power)yield camera.hit('power','press');
  if(read().running)yield camera.hit('run','press');
  yield* pulse(100);
  yield* photo('calibration','读取 850 nm、群折射率及横纵刻度。纵轴为 10 log 功率比的原始返回 dB，不是已除二的单程损耗。');
  yield front();
  if(!read().connected)yield camera.hit('connect','press');
  yield* photo('connection','将唯一的 FIBER LINK 接到 0.500 km 死区引纤；引纤之后接待测卷盘，远端只保留开路端面。',fiberView());
  yield front();yield camera.hit('run','press');
  yield wait(.000015);
  yield* photo('flight','首次发射后 15 µs：只有往返光已到达的距离单元出现，远处尚未采集。');
  yield wait(.25);
  yield* photo('trace','完整背向散射轨迹：沿程接头产生损耗台阶、反射和恢复尾；选择相邻接头之间的同质直线段。');
  const snap=km=>Number((Math.round(km/O.sampleKm)*O.sampleKm).toFixed(3));
  // Scan exactly the quantized ordinates drawn on the LCD for a straight,
  // descending .55 km interval. Local steps/reflection recovery fail this check.
  function interval(d,minKm=d.launchKm+.2) {
   const n=110;
   for(let i=Math.ceil(minKm/O.sampleKm);i+n<d.samplesDb.length;i++) {
    const a=d.samplesDb[i],b=d.samplesDb[i+n];
    if(a===null||b===null||a<-85||b<-85)continue;
    const slope=(a-b)/(n*O.sampleKm);
    if(slope<1||slope>9)continue;
    let residual=0;
    for(let j=0;j<=n;j++)residual=Math.max(residual,Math.abs(d.samplesDb[i+j]-(a+(b-a)*j/n)));
    if(residual<.013)return [snap(i*O.sampleKm),snap((i+n)*O.sampleKm)];
   }
   throw Error('No visible uniform attenuation interval');
  }
  const [aKm,bKm]=interval(read());
  yield front();yield* cursor('cursorA',aKm);yield* cursor('cursorB',bKm);
  yield* photo('controls','A、B 独立编码旋钮每圈 0.50 km，步长 0.005 km；两个光标均需手动放置。',cursorView());
  yield front();
  const first=observe('100 ns 双光标');
  yield* photo('cursors',`A ${first.A.distanceKm.toFixed(3)} km / ${first.A.returnDb.toFixed(2)} dB；B ${first.B.distanceKm.toFixed(3)} km / ${first.B.returnDb.toFixed(2)} dB。只记原始距离与返回电平。`);
  yield front();yield* pulse(200);yield wait(.25);
  const [repeatA,repeatB]=interval(read(),aKm+.03);
  yield* cursor('cursorA',repeatA);yield* cursor('cursorB',repeatB);
  yield camera.hit('run','press');
  const repeat=observe('200 ns 换点复测');
  yield* photo('repeat',`增宽脉冲后重新采集并 HOLD。A ${repeat.A.distanceKm.toFixed(3)} km / ${repeat.A.returnDb.toFixed(2)} dB；B ${repeat.B.distanceKm.toFixed(3)} km / ${repeat.B.returnDb.toFixed(2)} dB。脉宽影响返回电平与空间分辨率，不应改变均匀段斜率。`);
  const one=reduce(first),two=reduce(repeat);
  if(Math.abs(one-two)>.02)throw Error('Independent OTDR slopes do not agree');
  const attenuation=(one+two)/2;
  note('result',`原始返回 dB 包含往返衰减：α=(R_A−R_B)/[2(z_B−z_A)]。两次独立计算为 ${one.toFixed(3)}、${two.toFixed(3)} dB/km，平均 ${attenuation.toFixed(3)} dB/km。`,true,6);
  yield {action:'answer',attenuation};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
