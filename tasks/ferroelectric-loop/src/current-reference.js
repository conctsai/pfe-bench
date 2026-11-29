import {referenceTools} from '../shared/bench-metrology.js';
import {C,currentScopeView,currentScreenView,currentSourceView,currentSpecimenView} from './current-geometry.js';

// Only cursor digits, front-panel settings, and engraved calibrations are read.
// In particular: no seed, material, full trace, target, or dynamical state access.
export function createCurrentPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,value,key,pitch)=>turnTo(id,value,()=>readDisplay()[key],pitch);
 function* photo(name,caption,pose=currentScopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* choice(id,key,value,limit=8) {
  for(let i=0;readDisplay()[key]!==value;i++){
   if(i>=limit)throw Error('Cannot set public control '+id);
   yield camera.hit(id,'press');
  }
 }
 function* point(index) {
  yield* set('cursor',index,'cursor',C.cursor.pitch);
  const r=readDisplay();
  if(!r.ready||r.overload||r.acquisition.kind!=='cycle'||r.acquisition.ground||!Number.isFinite(r.X))throw Error('A digitized bipolar cycle is required');
  return {index:r.cursor,X:r.X,U:r.U,Q:r.Q,tMS:r.timeMS};
 }
 function* intercept(axis,a,b) {
  while(b.index-a.index>1&&a[axis]!==0&&b[axis]!==0){
   const mid=yield* point(Math.floor((a.index+b.index)/2));
   if(a[axis]*mid[axis]<=0)b=mid;else a=mid;
  }
  const other=axis==='X'?'Q':'X';
  const value=a[axis]===0?a[other]:b[axis]===0?b[other]:a[other]+(b[other]-a[other])*(-a[axis])/(b[axis]-a[axis]);
  return {axis,value,a,b,near:Math.abs(a[axis])<Math.abs(b[axis])?a:b};
 }
 function* center(tag,shots) {
  yield* choice('page','page','charge');yield* choice('yScale','qScale',5);
  yield* set('qZero',0,'qZeroUC',C.qZero.pitch);
  const drift=readDisplay().driftUC;
  if(!readDisplay().closed)yield camera.hit('close','press');
  const plus=yield* point(C.intervals/4),minus=yield* point(3*C.intervals/4);
  if(Math.abs(plus.X+minus.X)>.003)throw Error('Bipolar voltage extrema are not zero calibrated');
  const qZeroUC=Number((-(plus.Q+minus.Q)/2).toFixed(3));
  yield* set('qZero',qZeroUC,'qZeroUC',C.qZero.pitch);
  const centeredPlus=yield* point(C.intervals/4),centeredMinus=yield* point(3*C.intervals/4);
  if(Math.abs(centeredPlus.Q+centeredMinus.Q)>.003)throw Error('Independent charge-origin closure failed');
  yield* choice('yScale','qScale',2);
  summary.readings.push({stage:tag+' charge origin',driftUC:drift,biasUA:readDisplay().biasUA,plus,minus,qZeroUC,centeredPlus,centeredMinus});
  if(shots){
   yield* photo('origin'+tag,`先以周期平均电流消除积分漂移，再由正、负饱和峰的电荷半和调 Q0=${qZeroUC.toFixed(3)} µC；此时峰值电荷等大反号，不预设剩余极化。`);
   yield front();
  }
 }
 function* measure(tag,shots=false) {
  const r=readDisplay();if(r.page!=='charge'||r.clipped)throw Error('Use an in-range integrated charge display');
  const coarse=[];for(let i=0;i<=C.intervals;i+=64)coarse.push(yield* point(i));
  const values={X:[],Q:[]};
  for(const axis of ['X','Q']){
   const other=axis==='X'?'Q':'X',brackets=new Map();
   for(let j=1;j<coarse.length;j++){
    const a=coarse[j-1],b=coarse[j];
    if(a[axis]*b[axis]<=0&&(a[axis]!==0||b[axis]!==0))brackets.set(Math.sign(a[other]+b[other]),[a,b]);
   }
   if(brackets.size!==2)throw Error('Both branches must cross each calibrated axis');
   for(const [sign,[a,b]] of brackets){
    const cross=yield* intercept(axis,a,b);values[axis].push(cross.value);
    summary.readings.push({stage:tag,...cross});
    if(shots){
     yield* point(cross.near.index);
     const name=(axis==='X'?'pr':'ec')+(sign>0?'Positive':'Negative');
     yield* photo(name,axis==='X'?`零场附近两点插值：X=0 时 Q≈${cross.value.toFixed(3)} µC。用两支之差的一半及电极面积换算。`:
      `电荷校正后在 Q=0 附近插值，X≈${cross.value.toFixed(3)} V。由差分分压比和试件厚度换算场强。`,currentScreenView());
     yield front();
    }
   }
  }
  const k=readDisplay().engraving,half=xs=>(Math.max(...xs)-Math.min(...xs))/2;
  return {Pr:100*half(values.X)/k.areaMM2,Ec:k.divider*half(values.Q)/(100*k.thicknessMM)};
 }
 function* currentPhoto(tag) {
  yield* choice('page','page','current');
  if(readDisplay().clipped)yield* choice('yScale','iScale',2);
  const readings=[];
  for(const j of [0,32,64,96,128,256])readings.push(yield* point(j));
  const peak=readings.reduce((a,b)=>Math.abs(a.U)>Math.abs(b.U)?a:b);
  yield* point(peak.index);summary.readings.push({stage:tag+' sampled current',readings});
  yield* photo('raw'+tag,'原始跨阻电压显示实际翻转电流峰，而非预画电荷回线；U=Rt I，蓝色轨迹仍含介电电流与漏电。',currentScreenView());
  yield front();
 }
 function* actions() {
  note('overview','采流积分法：读取实际电流，测量漏电，独立闭合积分漂移与电荷零点，再测两支回线的截距。',false);
  yield* photo('specimen','试件电极面积 A、厚度 t 刻在载片上。返回端接虚地跨阻模块，Rt=2.000 kΩ；此装置没有串联参考电容。',currentSpecimenView());
  summary.readings.push({stage:'engraving',...readDisplay().engraving});yield front();
  if(readDisplay().hold)yield camera.hit('hold','press');
  yield* choice('page','page','current');
  if(!readDisplay().ground)yield camera.hit('ground','press');yield wait(.04);
  if(!readDisplay().ready)throw Error('Acquire a grounded zero first');
  for(const [id,key] of [['trimX','X'],['trimI','U']]){
   for(let i=0;Math.abs(readDisplay()[key])>.0005;i++){
    if(i>3)throw Error('Input zero failed to converge');yield camera.hit(id,'turn',-readDisplay()[key]/C[id].pitch);
   }
  }
  yield* photo('zero','输入接地，仅校正读出零点；X ZERO、I ZERO 均调到 0.000 V。接地与 HOLD 不会清空铁电畴记忆。');
  yield front();yield camera.hit('ground','press');
  if(!readDisplay().power)yield camera.hit('power','press');
  yield* choice('xScale','xScale',1);yield* choice('yScale','iScale',.5);
  yield* set('frequency',C.referenceHz,'frequencyHz',C.frequency.pitch);
  yield* set('amplitude',300,'amplitudeV',C.amplitude.pitch);
  yield* choice('mode','mode','dc+');yield wait(.08);const plus=readDisplay();
  if(!plus.ready||plus.overload||plus.acquisition.kind!=='dc')throw Error('Need a settled positive DC reference');
  summary.readings.push({stage:'DC+',X:plus.X,U:plus.U});
  yield* photo('leakPositive',`正直流等待翻转电流衰减：X=${plus.X.toFixed(3)} V，U=${plus.U.toFixed(3)} V。稳定电流主要为漏电。`,currentScreenView());
  yield front();yield* choice('mode','mode','dc-');yield wait(.08);const minus=readDisplay();
  if(!minus.ready||minus.overload||minus.acquisition.kind!=='dc')throw Error('Need a settled negative DC reference');
  const k=minus.engraving;
  const conductanceNS=Number((1e9*(plus.U-minus.U)/(k.transimpedanceOhm*k.divider*(plus.X-minus.X))).toFixed(1));
  summary.readings.push({stage:'DC-',X:minus.X,U:minus.U,conductanceNS});
  yield* photo('leakNegative',`负直流读 X=${minus.X.toFixed(3)} V，U=${minus.U.toFixed(3)} V。由两点斜率求 G≈${conductanceNS.toFixed(1)} nS，不把翻转瞬态当作漏电。`,currentScreenView());
  yield front();yield* set('leakage',conductanceNS,'conductanceNS',C.leakage.pitch);
  yield* choice('mode','mode','sine');yield* set('amplitude',45,'amplitudeV',C.amplitude.pitch);yield wait(.8);
  yield* photo('minor','恢复双极正弦，在小幅度下观察有历史依赖的次回线。LEAK G 只用于扣除积分中的 GV，不改变试件或原始电流。');yield front();
  yield* set('amplitude',360,'amplitudeV',C.amplitude.pitch);yield wait(.8);yield camera.hit('hold','press');
  yield* currentPhoto('360');yield* center('360',true);const before=yield* measure('360 Vpk');
  yield* photo('saturation','在 5.0 Hz、360 Vpk 下先取得一组大回线截距；待提高幅度后比较，检验饱和性。');yield front();
  yield camera.hit('hold','press');yield* set('amplitude',C.referenceAmplitudeV,'amplitudeV',C.amplitude.pitch);yield wait(.8);
  yield* photo('drive','最终使用 420 Vpk、5.0 Hz 的双极循环。横轴仍取实际差分电压，源设定本身不是场强读数。',currentSourceView());
  yield front();yield camera.hit('hold','press');yield* currentPhoto('420');yield* center('420',true);
  const final=yield* measure('420 Vpk',true);
  if(Math.abs(final.Pr-before.Pr)>.7||Math.abs(final.Ec-before.Ec)>.15)throw Error('Amplitude comparison does not establish a stable major loop');
  summary.readings.push({stage:'saturation comparison',before,final});
  yield* photo('major','提高幅度后截距保持稳定。漏电已扣除；保留线性介电位移，因此按实测 Q=0 定义矫顽场。');
  const Pr=Number(final.Pr.toFixed(2)),Ec=Number(final.Ec.toFixed(3));
  note('result',`由积分电荷、实际电压与 A、t 换算：Pr≈${Pr.toFixed(2)} µC/cm²，Ec≈${Ec.toFixed(3)} kV/cm。两个结果均来自测量截距。`,true,5.5);
  yield {action:'answer',Pr,Ec};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
