import {referenceTools} from '../shared/bench-metrology.js';
import {readSpanMarks,readHMarks,spanReadingView,hReadingView,hContactView,hFeedView} from './elastic-native-readings.js';
import {protocolDimensionsView,protocolApparatusView,protocolScopeView,
 protocolSpectrumView,protocolPlaqueView,protocolGateView} from './protocol-geometry.js';

// Independent inversion of the equation in the human guide; the plate is calibration-only.
// Arguments are recorded, quantized observations, not a world/model handle.
export function elasticInverse({lengthMM,widthMM,thicknessMM,massG},frequencyHz,k,movingMassG=0) {
 const L=lengthMM/1000,b=widthMM/1000,h=thicknessMM/1000,m=massG/1000;
 const w=2*Math.PI*frequencyHz,ratio=(k/(w*w)-movingMassG/1000)/m;
 if(!(ratio>1)) throw Error('Frequency exceeds the support rigid-translation limit');
 const residual=x=>ratio*x*(1+Math.cosh(x)*Math.cos(x))
  -(Math.sinh(x)*Math.cos(x)+Math.cosh(x)*Math.sin(x));
 let lo=.0001,hi=1.875104068711961;
 for(let i=0;i<64;i++) {const mid=(lo+hi)/2;if(residual(mid)>0) lo=mid;else hi=mid;}
 const beta=(lo+hi)/2;
 return m*L**3*w*w/(beta**4*(b*h**3/12))/1e9;
}
// Independent static + first-mode inverse. C is obtained from two native DC
// bridge readings and the DRAW encoder, never from geometry/state extensions.
export function elasticStaticInverse({lengthMM,widthMM,thicknessMM,massG},frequencyHz,compliance,movingMassG=24) {
 const L=lengthMM/1000,I=widthMM/1000*(thicknessMM/1000)**3/12,m=massG/1000,M0=movingMassG/1000;
 const w=2*Math.PI*frequencyHz;
 const kFor=b=>w*w*(M0+m*(Math.sinh(b)*Math.cos(b)+Math.cosh(b)*Math.sin(b))/
  (b*(1+Math.cosh(b)*Math.cos(b))));
 const C=b=>1/kFor(b)+b**4/(3*m*w*w);
 let lo=.0001,hi=1.875104068711961-1e-9;
 if(!(compliance>C(lo)&&compliance<C(hi))) throw Error('Inconsistent static/first-mode readings');
 for(let i=0;i<64;i++) {const b=(lo+hi)/2;if(C(b)<compliance) lo=b;else hi=b;}
 const beta=(lo+hi)/2;
 return {modulus:m*L**3*w*w/(beta**4*I)/1e9,springNM:kFor(beta)};
}
export function createElasticPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 const setCursor=f=>turnTo('cursorCoarse',Math.round(f*20)/20,()=>read().cursorHz,5);
 function* photo(name,caption,pose) {
  yield front();note('elastic-clamp-'+name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* scan(lo,hi,step) {
  let best=null;
  for(let i=0;i<=Math.round((hi-lo)/step);i++) {
   yield* setCursor(lo+i*step);
   const r=read();if(r.cursorMagnitudeMN===null) throw Error('Need an acquired FFT');
   const p={frequencyHz:r.cursorHz,forceMN:r.cursorMagnitudeMN};summary.readings.push(p);
   if(!best||p.forceMN>best.forceMN) best=p;
  }
  return best;
 }
 function* firstLine() {
  // Native cursor walk, not an instrument peak finder. A resolved line must be
  // followed for 2 Hz without a larger reading; this crosses its Hann sidelobes.
  // 0.25 Hz spacing avoids stepping over a narrow first line at half-integer Hz.
  let best=null;
  for(let f=2;f<=60;f+=.25) {
   yield* setCursor(f);const r=read();
   if(r.cursorMagnitudeMN===null) throw Error('Need an acquired FFT');
   const p={frequencyHz:r.cursorHz,forceMN:r.cursorMagnitudeMN};summary.readings.push(p);
   if(!best||p.forceMN>best.forceMN) best=p;
   if(best.forceMN>=.05&&f-best.frequencyHz>=2) return best;
  }
  throw Error('No resolved first line in the native scan');
 }
 function* actions() {
  note('elastic-clamp-overview','弹性端约束梁：旋转导向力传感器承载左端，释放预弯曲后测力响应；没有扫频激励源。',false);
  yield* photo('boundary',read().cartridge?
   '可更换弹簧芯盒未标刚度；铭牌独立标定移动质量 M0=24.00 g、DC 力桥与瞬态采集通道。根端保持转角受限，平移顺应。':
   '铭牌示意根端转角受限、平移顺应和自由端加载位置，标定 k=1200 N/m、M0=24.00 g 及力桥量程；反演方程在操作指南中。',protocolPlaqueView());
  yield front();
  if(!read().power) yield camera.hit('power','press');
  if(!read().measuring) yield camera.hit('measure','press');
  for(const id of ['length','width']) yield camera.hit(id,'turn',-20);
  let d;
  if(read().cartridge) {
   const r=read();d={lengthMM:readSpanMarks(r.lengthScale),widthMM:r.widthMM};
   if(!r.contact.length||!r.contact.width) throw Error('Incomplete L/b contact');
   // View the actual rule from above before focusing past the end carriage.
   yield {action:'look',vertical:30};
   const lv=spanReadingView(d);yield camera.lookAt(lv.target,lv.horizontal,lv.vertical,8);
   note('elastic-clamp-span',`自由跨长游标：主尺 ${r.lengthScale.mainMM} mm，重合格 ${r.lengthScale.coincidentDivision}，读数 ${d.lengthMM.toFixed(1)} mm；零面是根端鞋的端面。`);
   yield camera.lookAt(lv.target,lv.horizontal,lv.vertical,lv.zoom);
   summary.readings.push({kind:'native-span',marks:r.lengthScale,lengthMM:d.lengthMM});
   yield front();yield camera.hit('thickness','turn',-20);
   if(!read().contact.thickness) throw Error('No specimen h contact');
   const sampleMarks=read().hScale,sample=readHMarks(sampleMarks);
   function* hPhoto(empty,marks,raw) {
    yield front();const v=hReadingView(d,empty);
    yield camera.lookAt(v.target,v.horizontal,v.vertical,8);
    note('elastic-clamp-h-'+(empty?'zero':'sample'),`${empty?'空砧接触':'试件 h 接触'}：套筒 ${marks.sleeveHalfMM.toFixed(1)} mm，微分筒 ${marks.thimbleDivision} 格，原始示值 ${raw.toFixed(2)} mm；每格 0.01 mm。`);
    yield {action:'look',zoom:v.zoom/8};
   }
   yield* hPhoto(false,sampleMarks,sample);
   yield* photo('h-contact','刀口测砧接触同一矩形条的上下表面；b 横向，h 为竖直厚度。测微头的丝杆直接带动上测砧。',hContactView(d));
   yield front();yield camera.hit('thickness','turn',20);
   // Separate hand cross-feed and screw actions; no station/zero macro.
   yield* photo('h-feed','h 头下方的横进丝杆：手轮每转 5 mm，侧向行程止挡与导轨可见。',hFeedView(d));
   yield camera.hit('hTraverse','turn',20);yield front();yield camera.hit('thickness','turn',-20);
   const z=read();if(!z.hAnvilContact) throw Error('Empty anvils have not contacted');
   const zero=readHMarks(z.hScale);yield* hPhoto(true,z.hScale,zero);
   yield* photo('h-empty','计量头已侧向移出试件；上下刀口直接相接，试件仍在原弹性支承上。',hContactView(d,true));
   d.thicknessMM=Math.round((sample-zero)*100)/100;
   summary.readings.push({kind:'native-h',sampleMarks,zeroMarks:z.hScale,sampleIndicationMM:sample,zeroIndicationMM:zero,thicknessMM:d.thicknessMM});
   yield front();yield camera.hit('thickness','turn',20);
   yield* photo('h-return','横进手轮与导轨；此时测砧已打开，可以返回试件位置。',hFeedView(d));
   yield camera.hit('hTraverse','turn',-20);
   if(read().hStation!=='SPECIMEN') throw Error('h carriage did not return');
   yield* photo('dimensions',`b 编码器在接触处显示 ${d.widthMM.toFixed(2)} mm。L 游标和 h 机械刻度是独立实物读数，不在这个面板数字显示。`,protocolDimensionsView());
  } else {
   yield camera.hit('thickness','turn',-20);d=read();
   if(!Object.values(d.contact).every(Boolean)) throw Error('Incomplete contact metrology');
   yield* photo('dimensions',`接触测量：L=${d.lengthMM.toFixed(1)} mm，b=${d.widthMM.toFixed(2)} mm，h=${d.thicknessMM.toFixed(2)} mm。`,protocolDimensionsView());
  }
  summary.readings.push({lengthMM:d.lengthMM,widthMM:d.widthMM,thicknessMM:d.thicknessMM});
  yield front();yield camera.hit('measure','press');yield wait(3.5);
  const mass=read();if(!mass.massStable) throw Error('Balance is not stable');
  summary.readings.push({massG:mass.massG,springNM:mass.springNM,movingMassG:mass.movingMassG});
  yield* photo('mass',`释放计量夹爪，去皮夹具称量 m=${mass.massG.toFixed(2)} g；之后的动态力信号不作为静态质量。`,protocolDimensionsView());
  yield front();
  let zero=null,compliance=null;
  if(mass.cartridge) {
   yield camera.hit('bridge','press');zero=read();
   summary.readings.push({drawMM:zero.drawMM,dcForceMN:zero.dcForceMN});
   yield* photo('static-zero',`DC 力桥：DRAW=${zero.drawMM.toFixed(3)} mm，F=${zero.dcForceMN.toFixed(2)} mN，包含试件重力，空夹具已去皮。`,protocolScopeView());
   yield front();
  }
  yield* turnTo('draw',.6,()=>read().drawMM,.1);
  if(mass.cartridge) {
   const raised=read();compliance=(raised.drawMM-zero.drawMM)/(zero.dcForceMN-raised.dcForceMN);
   summary.readings.push({drawMM:raised.drawMM,dcForceMN:raised.dcForceMN,staticComplianceMPerN:compliance});
   yield* photo('static-draw',`挂钩抬升至 ${raised.drawMM.toFixed(3)} mm，DC 力桥为 ${raised.dcForceMN.toFixed(2)} mN；两点差值消去重力和零点，另用释放后的第一频率。`,protocolScopeView());
   yield front();yield camera.hit('bridge','press');
  }
  yield camera.hit('arm','press');
  yield* photo('prebend','DRAW 丝杆将自由端抬升 0.600 mm，仍由挂钩承载；ADC 已预备，释放边沿触发记录。',protocolApparatusView());
  yield front();yield camera.hit('latch','press');yield wait(.15);
  yield* photo('release','挂钩向下脱离；梁和力传感器按同一实际时间自由振动，ADC 正在采样。',protocolScopeView());
  yield wait(4.05);yield front();yield camera.hit('time','press');
  yield* photo('decay','完整的 4 秒力响应：1024 S/s 采样，记录包含衰减和各模态叠加；下屏尚未计算 FFT。',protocolScopeView());
  yield front();yield camera.hit('fft','press');
  const coarse=yield* firstLine();
  const refined=yield* scan(Math.max(2,coarse.frequencyHz-1),coarse.frequencyHz+1,.1);
  const peak=yield* scan(refined.frequencyHz-.1,refined.frequencyHz+.1,.05);
  yield* setCursor(peak.frequencyHz);yield camera.hit('band','press');
  yield* photo('spectrum',`逐点移动 FFT 光标并比较两侧，第一峰约 ${peak.frequencyHz.toFixed(2)} Hz。记录分辨率 1/T=0.25 Hz，补零只插值，不增加独立信息。`,protocolSpectrumView());
  const inferred=compliance===null?null:elasticStaticInverse({...d,massG:mass.massG},peak.frequencyHz,compliance,mass.movingMassG);
  const modulus=inferred?.modulus??elasticInverse({...d,massG:mass.massG},peak.frequencyHz,mass.springNM,mass.movingMassG);
  summary.readings.push({measuredFrequencyHz:peak.frequencyHz,modulusGPa:modulus,
   ...(inferred?{inferredSpringNM:inferred.springNM}:{})});
  yield front();note('elastic-clamp-result',inferred?
   `由 DC 力/位移差与第一模态频率共同反演，估计芯盒刚度 ${inferred.springNM.toFixed(1)} N/m，动态杨氏模量 ${modulus.toFixed(2)} GPa。`:
   `将实测尺寸、质量、频率和标定弹性端刚度代入特征方程，得动态杨氏模量 ${modulus.toFixed(2)} GPa。`,true,6);
  yield {action:'answer',modulus};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
