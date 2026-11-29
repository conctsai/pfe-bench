import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,pathView,launchView} from './geometry.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setRoute=n=>turnTo('route',n,()=>read().selector,6);
 const setAlign=(id,n)=>turnTo(id,n,()=>read()[id],G.alignmentPitch);
 const setDrive=n=>turnTo('drive',n,()=>read().driveDbm,G.drivePitchDb);
 function observe(kind) {
  const d=read();
  if(d.overload || !Number.isFinite(d.powerUw)) throw Error('功率计超量程，不能取数');
  const r={kind,powerUw:d.powerUw,range:d.range,shortKm:d.shortKm,longKm:d.longKm,
   wavelengthNm:d.wavelengthNm,portMismatchDb:d.portMismatchDb};
  summary.readings.push(r);return r;
 }
 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','可逆截断等效法：保持光源及入射耦合不变，仅选择长、短支路。',false);
  yield* photo('calibration','读取屏上波长和两段标定长度；支路附加损耗差已校准为零。');
  const calibration=read(); // These same quantized values are on the meter LCD.
  yield front();
  if(calibration.source) yield camera.hit('source','press');
  if(calibration.range!=='200') yield camera.hit('range','press');
  yield* setRoute(0);
  if(!read().connected) yield camera.hit('connect','press');
  yield* photo('connection','将公共输出插头压入功率计插座；全程使用同一探测器。',pathView(state));
  yield front();
  yield wait(4);
  const dark=observe('暗读数');
  yield* photo('dark',`光源关闭、选择器置零，记录暗偏置 ${dark.powerUw.toFixed(2)} µW。`);
  yield front();
  yield* setAlign('alignX',0);yield* setAlign('alignY',0);yield* setDrive(-3);
  yield* setRoute(-1);yield camera.hit('source','press');yield wait(4);
  yield* photo('launch','耦合台置于刻度零点，采用安全入射功率；此后不再调整光源或耦合。',launchView(state));
  yield front();
  const short=observe('短段');
  yield* photo('short',`短段 ${short.shortKm.toFixed(3)} km：读数 ${short.powerUw.toFixed(2)} µW。`);
  yield front();yield* setRoute(1);yield wait(3.2);
  const long=observe('全长');
  yield* photo('long',`只转动选择器，全长 ${long.longKm.toFixed(3)} km：读数 ${long.powerUw.toFixed(2)} µW。`);
  yield front();yield* setRoute(-1);yield wait(3.2);
  const repeat=observe('短段复测');
  yield* photo('repeat',`切回短段，复测 ${repeat.powerUw.toFixed(2)} µW，检查入射条件未改变。`);
  if(Math.abs(repeat.powerUw-short.powerUw)>.05) throw Error('短段复测不一致');
  const shortNet=(short.powerUw+repeat.powerUw)/2-dark.powerUw;
  const longNet=long.powerUw-dark.powerUw;
  if(!(longNet>0 && shortNet>longNet)) throw Error('有效光功率不足');
  const lossDb=10*Math.log10(shortNet/longNet)-calibration.portMismatchDb;
  const attenuation=lossDb/(calibration.longKm-calibration.shortKm);
  note('result',`两次读数先减暗偏置，再作功率比。差损耗 ${lossDb.toFixed(3)} dB，衰减系数 ${attenuation.toFixed(3)} dB/km。`,true,6);
  yield {action:'answer',attenuation};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
