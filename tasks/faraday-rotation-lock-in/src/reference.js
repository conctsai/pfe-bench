import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {readoutView,sourceView,calibrationView,travelView,rotorView} from './render.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const m=readDisplay();
  if(m.overload||![m.angleDeg,m.powerUW,m.fieldMT].every(Number.isFinite))
   throw Error('需要有效且不溢出的仪表读数');
  return m;
 };
 const setAngle=a=>turnTo('analyzer',a,()=>read().angleDeg,G.analyzer.perTurn);
 const setCurrent=a=>turnTo('current',a,()=>read().setA,G.current.perTurn);
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* extinction(label){
  const samples=[];
  // Actual angle/power settings, never an automatic null or a private target.
  for(const a of [0,45,90,135]){
   yield* setAngle(a);yield wait(1.9);
   const m=read();samples.push({angleDeg:m.angleDeg,powerUW:m.powerUW});
  }
  const p=samples.map(s=>s.powerUW);
  const beta=Math.atan2(p[1]-p[3],p[0]-p[2])*90/Math.PI;
  const alpha=nearest(90+beta,G.analyzer.resolution);
  if(alpha<0||alpha>180)throw Error('消光位置不在分析器行程内');
  yield* setAngle(alpha);yield wait(1.9);
  const m=read();
  if(m.powerUW>Math.min(...p)+.005)throw Error('消光复核失败');
  const result={label,samples,angleDeg:m.angleDeg,powerUW:m.powerUW,
   fieldMT:m.fieldMT,currentA:m.currentA,lengthMM:m.lengthMM};
  summary.readings.push(result);return result;
 }
 function* actions(){
  note('overview','法拉第磁致旋光：用正、反向磁场的消光角差测量玻璃的维尔德常数。',false,4);
  const constants=read();
  yield* photo('calibration',`读取铭牌：玻璃长度 ${constants.lengthMM.toFixed(1)} mm；平均场校准 ${constants.calibrationMTperA.toFixed(4)} mT/A。B̄ 为沿玻璃积分后的平均纵向场。`,calibrationView(state));
  yield front();
  if(read().power)yield camera.hit('power','press');
  yield wait(3);
  // Exercise both real end stops with the coil disabled. These public actions
  // also leave a reproducible extreme-to-extreme mechanical trajectory.
  yield camera.hit('current','turn',-20);yield camera.hit('analyzer','turn',-20);yield wait(1.9);
  yield* photo('limits-zero','输出关闭，复核下限：设定电流 0.000 A、编码器 0.00°。旋钮及分析器均到达真实行程端点。',travelView(state));
  yield front();
  yield camera.hit('current','turn',20);yield camera.hit('analyzer','turn',20);yield wait(1.9);
  yield* photo('limits-high','输出仍关闭，复核上限：设定电流 5.000 A、编码器 180.00°。实际电流仍为零；行程检查不是维尔德常数的测量。',travelView(state));
  yield* photo('rotor','观察分析器在 180° 端点的转子、定子和传动接口；继续测量前回到总览。',rotorView(state));
  yield front();
  const zero=yield* extinction('零场');
  yield* photo('zero',`零场逐次设定 0°、45°、90°、135°，从光功率拟合并复核消光。零位为 ${zero.angleDeg.toFixed(2)}°，含固定互易偏置。`,readoutView(state));
  yield front();yield* setCurrent(4.5);
  if(read().polarity<0)yield camera.hit('reverse','press');
  yield camera.hit('power','press');yield wait(3);
  const plus=yield* extinction('正向场');
  yield* photo('plus',`正向场消光：α₊ = ${plus.angleDeg.toFixed(2)}°，光功率 ${plus.powerUW.toFixed(3)} µW。分析器旋钮每圈 10°，原生角度读数保留 0.01°。`,readoutView(state));
  yield* photo('field-plus',`读取正向场：I = ${plus.currentA.toFixed(3)} A，B̄₊ = ${plus.fieldMT.toFixed(2)} mT。不可用线圈中心场代替玻璃内的平均场。`,sourceView(state));
  yield front();yield camera.hit('reverse','press');yield wait(3);
  const minus=yield* extinction('反向场');
  yield* photo('minus',`保持电流幅值，反向后重新扫描并复核消光：α₋ = ${minus.angleDeg.toFixed(2)}°，光功率 ${minus.powerUW.toFixed(3)} µW。`,readoutView(state));
  yield* photo('field-minus',`反向场 B̄₋ = ${minus.fieldMT.toFixed(2)} mT；两消光角中点 ${((plus.angleDeg+minus.angleDeg)/2).toFixed(2)}°，与零场读数 ${zero.angleDeg.toFixed(2)}°相符，固定偏置被抵消。`,sourceView(state));
  const deltaRad=(plus.angleDeg-minus.angleDeg)*Math.PI/180;
  const deltaBL=(plus.fieldMT-minus.fieldMT)*1e-3*plus.lengthMM*1e-3;
  const verdet=deltaRad/deltaBL;
  yield front();
  note('result',`角差 ${(plus.angleDeg-minus.angleDeg).toFixed(2)}°先换成弧度。V = (α₊−α₋) / [(B̄₊−B̄₋)L] = ${verdet.toFixed(2)} rad/(T·m)。提交测量值。`,true,6);
  yield {action:'answer',verdet};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
