import {referenceTools} from '../shared/bench-metrology.js';
import {T,transitViews} from './transit-geometry.js';

export function createTransitPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Exactly the digits printed on the source, encoder and scope. In particular
 // no waveform model, speed, channel skew, acoustic position or array search.
 const read=()=>{const d=readDisplay();return Object.fromEntries([
  'powerW','widthUs','laser','run','beamSetMm','beamMm','moving','timebaseUs',
  'cursorAUs','cursorBUs','deltaUs','aRfV','aPdV','bRfV','bPdV',
  'peakRfV','peakPdV','captureMm','scopeStatus','scopeSequence',
 ].map(k=>[k,d[k]]));};
 const keys={amplitude:'powerW',width:'widthUs',beam:'beamSetMm',timebase:'timebaseUs',cursorA:'cursorAUs',cursorB:'cursorBUs'};
 const set=(id,value)=>turnTo(id,value,()=>read()[keys[id]],T[id].pitch);
 function* photo(name,caption,pose){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function observe(kind){const d=read();summary.readings.push({kind,...d});return d;}
 function* halfHeight(id){
  const key=id==='cursorA'?'aPdV':'bPdV',timeKey=keys[id],threshold=read().peakPdV/2;
  if(!(threshold>.025)||read().moving)throw Error('Need a settled, illuminated pulse');
  yield front();let lo=null,hi=null;
  // Manual-equivalent cursor sampling: bracket the rising edge, then refine
  // with the displayed CH2 voltage at each actual knob setting.
  for(let t=0;t<=20;t+=.5){
   yield* set(id,t);const d=read(),point={t:d[timeKey],v:d[key]};
   if(point.v===null)throw Error('Acquisition has not completed');
   if(point.v>=threshold){hi=point;break;}lo=point;
  }
  if(!lo||!hi)throw Error('Optical rising edge not bracketed');
  while(hi.t-lo.t>.010001){
   const t=Math.round((lo.t+hi.t)*50)/100;
   yield* set(id,t);const d=read(),p={t:d[timeKey],v:d[key]};
   if(p.v>=threshold)hi=p;else lo=p;
  }
  const best=Math.abs(hi.v-threshold)<Math.abs(lo.v-threshold)?hi:lo;
  yield* set(id,best.t);return read();
 }
 function* actions(){
  note('transit-overview','第 0 步：门控 RF、混频器、真实压电换能器、可平移激光／一级光电二极管和双通道示波器。测量声脉冲渡越时间。',false,5);
  yield* photo('transit-calibration','读取铭牌上的距离零点、0.01 mm 编码器、1.80 mm 光束直径、10 ns 采样和 80 ns 光电响应。',transitViews.calibration());
  yield* photo('transit-electronics','80 MHz 载波由脉冲门控；CH1 接 RF 包络检波，CH2 接只收集一级衍射光的 PIN 二极管，EXT 接门脉冲。',transitViews.source());
  yield front();if(read().run){yield camera.hit('run','press');yield wait(.001);}if(read().laser)yield camera.hit('laser','press');
  for(const id of Object.keys(keys))yield* set(id,T[id].min);
  yield wait(8);
  yield* photo('transit-lowstop','关闭激光与脉冲列检查低端：X = 2.00 mm。调节旋钮不会让光学桥瞬移；下图指针与晶体旁原生毫米尺是同一个实际位置。',transitViews.crystal());
  yield front();for(const id of Object.keys(keys))yield* set(id,T[id].max);
  yield wait(2);
  yield* photo('transit-motion','经过 2.00 s，X 仅移动了 16 mm；SET 为 48 mm，而大字是实时编码器。最高速度 8 mm/s，近目标还需伺服稳定。',transitViews.position());
  yield* photo('transit-guides','查看真实双导轨、带孔直线轴承与两端止挡；全行程没有几何放大。',transitViews.stage());
  yield wait(6);
  yield* photo('transit-highstop','到达 X = 48.00 mm 高端。六旋钮均已覆盖完整合法行程；随后恢复正常测量设置。',transitViews.position());
  yield front();yield* set('amplitude',.64);yield* set('width',2);yield* set('timebase',2);
  yield* set('cursorA',0);yield* set('cursorB',8);yield* set('beam',8);yield wait(7);
  yield camera.hit('pulse','press');yield wait(.000030);observe('shutter-baseline');
  yield* photo('transit-dark','激光关闭的一次真实 RF 脉冲：CH1 有包络而 CH2 为零。不是根据位置直接生成的时间读数。',transitViews.scope());
  yield front();yield camera.hit('laser','press');yield wait(.3);yield camera.hit('pulse','press');
  yield* photo('transit-button','SINGLE 按钮压入 0.60 mm 后按 0.08 s 时间常数返回。它只发一个 RF 门脉冲，不寻找延迟或声速。',transitViews.button());
  yield wait(.000001);
  yield* photo('transit-rf-front','触发后真实经过 1.00 µs：示波器正在采样 RF 包络，8 mm 处的光信号尚未到达，右侧未采样区保持空白。',transitViews.scope());
  yield* photo('transit-packet-one','同一物理时刻的晶体：蓝色只示意声包络，空间尺寸不放大，不将 80 MHz 载波慢放。',transitViews.crystal());
  yield wait(.000002);
  yield* photo('transit-packet-two','再经过 2.00 µs：声包络沿晶体传播并覆盖有限宽度的激光束；一级衍射光随重叠面积出现。',transitViews.crystal());
  yield* photo('transit-diode','同一时刻查看一级孔口与 PIN 二极管：零级被遮光板截获，一级经孔口到达光敏面，再由同轴线送入 CH2。',transitViews.detector());
  yield wait(.000030);
  yield* photo('transit-single','采样完成：黄色 RF 包络与绿色光脉冲。光脉冲上升沿受到光束宽度、换能器和探测器响应的展宽。',transitViews.scope());
  yield front();yield camera.hit('run','press');yield wait(.1);
  yield* photo('transit-position-one','第一位置：X = 8.00 mm。用同一稳定脉宽和峰值功率重复触发；X(acq) 是该次采样时的编码器位置。',transitViews.position());
  yield* halfHeight('cursorA');const first=observe('position-one-half-height');
  yield* photo('transit-time-one',`第一位置，CH2 峰值 ${first.peakPdV.toFixed(3)} V；把 A 游标移到上升沿半高，t₁ = ${first.cursorAUs.toFixed(2)} µs。保留 A 的时间设置。`,transitViews.scope());
  yield front();yield* set('beam',40);yield wait(6);
  yield* photo('transit-position-two','第二位置：实际光学桥移动至 X = 40.00 mm。源、收集透镜和一级光电端口同步平移，固定换能器没有移动。',transitViews.crystal());
  yield* halfHeight('cursorB');const second=observe('position-two-half-height');
  yield* photo('transit-time-two',`第二位置，CH2 峰值 ${second.peakPdV.toFixed(3)} V；B 放在新的半高上升沿，t₂ = ${second.cursorBUs.toFixed(2)} µs。A 保留上一次测量，当前绿色轨迹仅属于 X = ${second.captureMm.toFixed(2)} mm。`,transitViews.scope());
  const dx=second.captureMm-first.captureMm,dt=second.cursorBUs-first.cursorAUs,speed=1000*dx/dt;
  note('transit-result',`以两位置作差消除固定电子延迟：Δx = ${dx.toFixed(2)} mm，Δt = ${dt.toFixed(2)} µs，v = 1000 Δx/Δt ≈ ${speed.toFixed(0)} m/s。不要用单次 x/t，也不要把脉冲宽度当作渡越时间。`,true,7);
  yield {action:'answer',speed};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
