import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,armsView,specimenView,calibrationView,transferView,guardView,schematicView} from './render.js';
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const div=(a,b)=>{const q=b[0]**2+b[1]**2;return [(a[0]*b[0]+a[1]*b[1])/q,(a[1]*b[0]-a[0]*b[1])/q];};
// Arithmetic conversion of a VISIBLE level; never a hidden linear readout.
const energy=m=>m.underRange?0:10**(m.levelDB/10)/1e6;
const level=m=>(m.underRange?'< '+m.lowLimitDB.toFixed(1):m.levelDB.toFixed(1))+' dBµV';
export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setting=id=>id==='r3'?'r3Ohm':'c4NF';
 const bounded=(id,v)=>nearest(Math.max(G[id].min,Math.min(G[id].max,v)),G[id].quantum);
 const set=(id,v)=>turnTo(id,bounded(id,v),()=>readDisplay()[setting(id)],G[id].pitch);
 let m,background=0;
 const amplitude=m=>Math.sqrt(Math.max(0,energy(m)-background));
 function reading(label) {
  const r=readDisplay();
  if(!r.power||r.overload||(!r.underRange&&r.levelDB===null)||r.inputMode!=='signal')throw Error('需要真实 SIGNAL 电平示值');
  summary.readings.push({label,...r});return r;
 }
 function* photo(name,caption,pose) {yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* fine(prefix) {
  if(m.range==='coarse'&&amplitude(m)<3) {
   yield camera.hit('range','press');yield wait(5);m=reading(prefix+'细档');
   yield* photo(prefix+'细档',`${prefix}：细档 RMS 电平 ${level(m)}。`,meterView(state));yield front();
  }
 }
 function* minimum(id,i,prefix) {
  const key=setting(id),spec=G[id],h=id==='r3'?(m.range==='fine'?5:200):(m.range==='fine'?1:4);
  const center=bounded(id,Math.max(spec.min+h,Math.min(spec.max-h,m[key])));
  if(Math.abs(center-m[key])>1e-6){yield* set(id,center);yield wait(5);m=reading(prefix+id+'中心');}
  const middle=m;
  yield* set(id,center-h);yield wait(5);const left=reading(prefix+id+'低侧 '+i);
  yield* set(id,center+h);yield wait(5);const right=reading(prefix+id+'高侧 '+i);
  const l=amplitude(left)**2,b=amplitude(middle)**2,r=amplitude(right)**2,curvature=l-2*b+r;
  // Wider coarse trials resolve curvature despite native log-level rounding.
  // If it is unresolved, keep the best observed physical setting and re-probe.
  const best=[left,middle,right].sort((a,b)=>amplitude(a)-amplitude(b))[0];
  const vertex=curvature>0?center+h*(l-r)/(2*curvature):best[key];
  yield* set(id,vertex);yield wait(5);m=reading(prefix+id+'极小 '+i);
 }
 function* balance(prefix,bound) {
  for(let i=0;i<12;i++) {
   yield* fine(prefix);if(m.range==='fine'&&amplitude(m)<=bound)return;
   yield* minimum('r3',i,prefix);yield* fine(prefix);yield* minimum('c4',i,prefix);
  }
  throw Error(prefix+'尚未解析出足够小的桥差幅值');
 }
 function* coarse() {if(readDisplay().range!=='coarse')yield camera.hit('range','press');}
 function* actions() {
  note('总览','步骤 0：带手动守卫电位和两极 DUT/CHECK 转接的电桥，单通道 RMS 电平接收机。',false);
  yield* photo('试样与屏蔽','原 DUT 的 P、X 端及 G 屏蔽连接，独立 Cs/Ck 与 S 公共母线。',specimenView(state));
  yield* photo('校准证书','频率、桥臂标准、CHECK 的 Ck/损耗及 dBµV 单位基准。',calibrationView(state));
  yield* photo('电桥接线图','DUT 等效接线中 Yg 接到守卫 G；CHECK 两极断开 DUT，Yg 隔离。',schematicView(state));
  yield* photo('转接器','DUT/CHECK 两极转接保持原 DUT 不变。',transferView(state));
  yield* photo('守卫开关','G 的实体开关：0 为回路公共端，S 为源节点；不是检零器 GND 输入。',guardView(state));
  yield front();if(!readDisplay().power)yield camera.hit('power','press');
  if(readDisplay().inputMode!=='gnd')yield camera.hit('input','press');
  yield wait(5);background=energy(readDisplay());
  summary.readings.push({label:'grounded detector',...readDisplay()});
  yield* photo('background','读出接地输入下的原始电平',meterView(state));yield front();
  yield camera.hit('input','press');yield* coarse();
  if(readDisplay().specimenMode!=='check')yield camera.hit('transfer','press');
  yield wait(5);m=reading('CHECK 粗档');
  yield* photo('CHECK粗档',`CHECK / SIGNAL：${level(m)}。`,meterView(state));yield front();
  yield* balance('CHECK',.030);const cal=m;
  yield* photo('CHECK桥臂',`CHECK：R3 ${cal.r3Ohm.toFixed(1)} Ω，C4 ${cal.c4NF.toFixed(3)} nF；${level(cal)}。`,armsView(state));
  const w=2*Math.PI*cal.frequencyHz,aK=w*cal.fixedOhm*cal.c4NF*1e-9,Dk=cal.checkTanDelta;
  const bK=(aK-Dk)/(1+aK*Dk),RK=cal.standardNF*cal.fixedOhm/cal.checkNF*(1+Dk**2)/(1+aK*Dk);
  const trim=RK-cal.r3Ohm,shunt=bK/(w*RK);
  yield front();yield* coarse();yield camera.hit('transfer','press');
  if(readDisplay().guardMode!=='return')yield camera.hit('guard','press');
  yield wait(5);m=reading('DUT G0');yield* balance('G0',.055);const ret=m;
  yield* photo('G0桥臂',`DUT / G:0：R3 ${ret.r3Ohm.toFixed(1)} Ω，C4 ${ret.c4NF.toFixed(3)} nF；${level(ret)}。`,armsView(state));
  yield front();yield* coarse();yield camera.hit('guard','press');yield wait(5);m=reading('DUT GS');
  yield* photo('守卫换接',`同一 DUT 已切到 G:S；当前 ${level(m)}。`,meterView(state));yield front();
  yield* balance('GS',.055);
  yield* photo('GS检零',`DUT / G:S：${level(m)}，这是原始电平而非线性 mV。`,meterView(state));
  yield front();const c=m.c4NF;
  yield* set('c4',c+.2<=G.c4.max?c+.2:c-.2);yield wait(5);m=reading('GS 偏移');
  yield* photo('偏离复核',`C4 偏移 0.200 nF 后：${level(m)}。`,meterView(state));
  yield front();yield* set('c4',c);yield wait(5);m=reading('GS 恢复');
  if(amplitude(m)>.055||m.specimenMode!=='dut'||m.guardMode!=='source')throw Error('未恢复同一 DUT/GS 零位');
  yield* photo('GS桥臂',`DUT / G:S：R3 ${m.r3Ohm.toFixed(1)} Ω，C4 ${m.c4NF.toFixed(3)} nF；${level(m)}。`,armsView(state));
  // Infer admittances from only CHECK/RETURN/SOURCE native null settings.
  // No bridge solver, intrinsic DUT, true fixture values or phase is read.
  const ys=[0,w*cal.standardNF*1e-9];
  const terms=r=>{const y3=[1/(r.r3Ohm+trim),w*shunt],y4=[1/r.fixedOhm,w*r.c4NF*1e-9];return {M:div(mul(ys,y3),y4),k:div(ys,y4)};};
  const t0=terms(ret),ts=terms(m),yg=div(sub(ts.M,t0.M),add([1,0],t0.k));
  const zx=div([1,0],sub(ts.M,yg));
  const capacitance=Number((-1e9/(w*zx[1])).toFixed(3)),tanDelta=Number((zx[0]/-zx[1]).toFixed(6));
  note('结果','由 CHECK 校准和同一 DUT 的两个守卫状态计算固有串联电容与损耗并提交。',true,5.5);
  yield {action:'answer',capacitance,tanDelta};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
