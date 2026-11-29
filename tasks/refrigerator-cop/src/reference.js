import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G,meterView,calibrationView,controlsView,thermalView} from './geometry.js';
import {createManualPolicy} from './manual-reference.js';

export function createPolicy(state,renderer,view,readDisplay){
 if(readDisplay().hardening)return createManualPolicy(state,renderer,view,readDisplay);
 const {camera,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // This channel is the SAME quantized data painted on the LCDs/plate. No
 // specimen coefficients, equilibrium solver or raw temperature state here.
 const read=()=>readDisplay();
 const setDrive=a=>turnTo('drive',nearest(a,G.drive.step),()=>read().driveSetA,G.drive.pitch);
 const setHeater=v=>turnTo('heater',nearest(v,G.heater.step),()=>read().heaterSetV,G.heater.pitch);
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* settle(){
  let previous=read(),stable=0;
  for(let i=0;i<50;i++){
   yield wait(120);
   const d=read();
   stable=Math.abs(d.coldC-previous.coldC)<=.01&&Math.abs(d.hotC-previous.hotC)<=.01?stable+1:0;
   if(stable>=2)return d;
   previous=d;
  }
  throw Error('冷热储热体未在允许等待内稳定');
 }
 const power=d=>d.heaterV*d.heaterA;
 function* actions(){
  note('overview','制冷机：以电加热替代冷端热负荷，在标记温度测量制冷系数。',false,4);
  yield* photo('calibration','先读铭牌：冷端标记温度、制冷电流及环境漏热系数。',calibrationView(state));
  const mark=read();
  yield* photo('thermal','蓝色冷端是绝热干式量热块；铜导热臂经白色热电片接到带风扇的热端。',thermalView(state));
  yield* photo('controls','开启两个输出，按铭牌设定制冷电流；加热电压先设为 10.00 V。旋钮有硬止挡。',controlsView(state));
  if(!read().coolerOn)yield camera.hit('coolerPower','press');
  if(!read().heaterOn)yield camera.hit('heaterPower','press');
  yield* setDrive(mark.markA);
  yield* setHeater(10);
  yield* photo('settling','比较相隔一段时间的原生温度读数，确认冷热端达到热平衡。',meterView(state));
  const a=yield* settle();
  note('low',`第一平衡点：冷端 ${a.coldC.toFixed(2)} °C，加热 ${a.heaterV.toFixed(2)} V × ${a.heaterA.toFixed(3)} A。`,false,5);
  yield front();yield* setHeater(16);
  yield* photo('highWait','加热设为 16.00 V，等待第二个热平衡；制冷电流保持不变。',meterView(state));
  const b=yield* settle();
  note('high',`第二平衡点：冷端 ${b.coldC.toFixed(2)} °C，加热 ${b.heaterV.toFixed(2)} V × ${b.heaterA.toFixed(3)} A。`,false,5);
  const slope=(power(b)-power(a))/(b.coldC-a.coldC);
  if(!(slope>0))throw Error('不能从两个实测平衡点建立加热调节斜率');
  let d=b;
  for(let i=0;i<4;i++){
   // Secant interpolation of OBSERVED steady temperatures, not a hidden
   // refrigerator model. Confirm at the new setting; correct any residual.
   const heaterW=power(d)+slope*(mark.markC-d.coldC);
   const voltage=Math.sqrt(heaterW*d.heaterOhm);
   if(!Number.isFinite(voltage)||voltage<0||voltage>G.heater.max)
    throw Error('实测工作点超出加热器量程');
   yield front();yield* setHeater(voltage);
   yield* photo(i===0?'balance':'trim','根据两次平衡的温度—加热功率关系调节电压，再等到标记温度稳定。',meterView(state));
   d=yield* settle();
   if(Math.abs(d.coldC-mark.markC)<=.04)break;
  }
  if(Math.abs(d.coldC-mark.markC)>.07||Math.abs(d.coolerA-mark.markA)>.01)
   throw Error('最终原始读数不满足标记温度和电流');
  const heaterW=power(d),leakW=d.leakWPerK*(d.ambientC-d.coldC);
  const inputW=d.coolerV*d.coolerA,removedW=heaterW+leakW;
  const cop=Number((removedW/inputW).toFixed(3));
  note('final',`冷端 ${d.coldC.toFixed(2)} °C；制冷 ${d.coolerV.toFixed(2)} V × ${d.coolerA.toFixed(3)} A；加热 ${d.heaterV.toFixed(2)} V × ${d.heaterA.toFixed(3)} A。`,false,6);
  note('result',`制冷量＝加热功率 ${heaterW.toFixed(2)} W＋环境漏热 ${leakW.toFixed(2)} W。除以制冷机端口输入 ${inputW.toFixed(2)} W，得到 COP＝${cop.toFixed(3)}（无量纲）。`,true,7);
  yield {action:'answer',cop};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
