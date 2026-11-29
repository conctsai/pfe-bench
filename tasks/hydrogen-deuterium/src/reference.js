import {referenceTools} from '../shared/bench-metrology.js';
import {G,spectrumView,sourceView,calibrationView} from './geometry.js';
import {PLATE,linearize,nominalK,flatFromBlocks,averageFlats,correctedOpticalGate} from './readout.js';
import {calibrateLittrow,calibratedPixel,analyzeNeOrders,opticalRatio,pixelBandwidthRatio} from './calibration.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,v,key,spec)=>turnTo(id,v,()=>readDisplay()[key],spec.pitch);
 function* gate(l,r) {yield* set('left',l,'left',G.cursor);yield* set('right',r,'right',G.cursor);}
 function* select(source) {
  for(let i=0;readDisplay().source!==source;i++) {
   if(i>=3)throw Error('Source selector did not respond');yield camera.hit('source','press');
  }
 }
 function* expose() {yield camera.hit('acquire','press');yield wait(readDisplay().exposureS+.2);}
 function* photo(name,caption,pose=spectrumView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function reading(label,localOnly=false) {
  const m=readDisplay();
  if(m.status!=='READY'||!m.gate||m.gate.clipped||(!localOnly&&m.overload))
   throw Error('Completed, unclipped measuring gate required');
  const r={label,source:m.frame.source,serial:m.frame.serial,slitUm:m.frame.slitUm,
   exposureS:m.frame.exposureS,baseline:m.baseline,...m.gate};
  summary.readings.push(r);return r;
 }
 function* background(localOnly=false) {
  yield* gate(280,340);yield camera.hit('gate','press');
  const r=reading('illuminated off-line baseline',localOnly);
  // B is a displayed rounded gate mean; its small Jensen bias is budgeted.
  return linearize(r.baseline);
 }
 function* sweep(label,left,right,localOnly=false) {
  // A two-pixel L movement removes exactly two integer ADC codes from Σ.
  // The old endpoint plus that sum difference determines both, without any
  // hidden detector-array access or interpolated 'measurement'.
  yield* gate(left-1,right);let current=reading(label+' cumulative gate',localOnly);
  const samples=[];let p=left-1;
  while(p<=right) {
   samples.push({pixel:p,code:current.leftCount});
   if(p===right)break;
   let next,other;
   if(p+2<=right) {
    yield* set('left',p+2,'left',G.cursor);next=reading(label+' cumulative gate',localOnly);
    other=current.raw-next.raw-current.leftCount;
   } else other=current.raw-current.leftCount;
   if(!Number.isInteger(other)||other<0||other>=65535)throw Error('Invalid sum-difference code');
   samples.push({pixel:p+1,code:other});
   summary.readings.push({label:label+' exact sum-difference code',pixel:p+1,adc:other,
    oldSum:current.raw,newSum:next?.raw??null,oldEndpoint:current.leftCount,
    derivation:next?'difference of displayed sums':'remaining code in displayed two-pixel gate'});
   if(!next)break;
   p+=2;current=next;
  }
  return samples;
 }
 function* continuumBlocks(label,left,right) {
  const start=left-10,end=start+5*Math.ceil((right+10-start+1)/5)-1,blocks=[];
  yield* gate(start-1,end);let previous=reading(label+' cumulative boundary',true);
  for(let l=start;l<=end;l+=5) {
   const r=l+4;yield* set('left',r,'left',G.cursor);
   const next=reading(label+' cumulative boundary',true);
   const sum=previous.raw-next.raw-previous.leftCount+next.leftCount;
   blocks.push({left:l,right:r,n:5,mean:sum/5,before:previous.leftCount,end:next.leftCount});
   summary.readings.push({label:label+' block mean from native sums',left:l,right:r,
    oldSum:previous.raw,newSum:next.raw,before:previous.leftCount,end:next.leftCount,mean:sum/5});
   previous=next;
  }
  return blocks;
 }
 function bounds(rawCentroid) {
  if(rawCentroid===null)throw Error('No calibration line in the displayed gate');
  // The raw log-code centroid is only a coarse locator. The bounded scan
  // covers the complete narrow optical input, not an inferred hidden trace.
  const centre=rawCentroid-nominalK();
  return [Math.round(centre-45),Math.round(centre+45)];
 }
 function* actions() {
  note('总览','同帧门积分光谱仪；读出为明确标定的 LN 转换器与串行 RC 前端。',false);
  yield* photo('放电管','Ne 标准灯与 H+D 混合放电管共用光谱入口。',sourceView(state));
  yield front();
  yield* photo('参考刻度','标准波长、串行 RC 及 LN 转换器刻度/工厂参考代码；这些是仪器校准规格。',calibrationView(state));
  yield front();if(!readDisplay().power)yield camera.hit('power','press');
  yield* select('H+D');yield wait(8);yield* expose();
  if(!readDisplay().zoom)yield camera.hit('zoom','press');
  yield* photo('初始谱','初始宽缝长曝光的原始 LN ADC 波形；'+(readDisplay().overload?'实际达到 ADC 上限。':'当前帧未削顶。'));
  yield front();yield* set('exposure',1,'exposureS',G.exposure);
  yield* photo('保持帧','SET 改为 1.0 s，HOLD 和 FRAME 仍指向之前的实际采集。');
  yield front();yield* expose();
  yield* photo('宽狭缝','缩短曝光的宽缝新帧；纵轴是 LN ADC 原始代码，仍有光学重叠和 RC 拖尾。');
  yield front();yield* select('dark');yield* expose();yield* gate(200,280);
  if(readDisplay().zoom)yield camera.hit('zoom','press');
  yield* photo('暗谱','1 s 遮光位的原始 LN 代码；暗谱不含照明连续背景。');
  const dark1=linearize(reading('1 s dark raw-code mean').mean);
  yield front();yield* select('Ne');yield* set('slit',20,'slitUm',G.slit);
  yield* set('exposure',3,'exposureS',G.exposure);yield* expose();
  const bNe=yield* background(),k=nominalK();
  yield* gate(60,180);if(!readDisplay().zoom)yield camera.hit('zoom','press');
  yield* photo('标准线一','Ne 653.2882 nm 主线及实际光栅旁线。逐像元代码由端点和原始门和之差确定；RC采用公开时钟规格。');
  const first=reading('first Ne raw group'),[l1,r1]=bounds(first.centroid);
  const s1=yield* sweep('Ne1 native codes',l1,r1);
  const ne1=analyzeNeOrders(s1,bNe,k);
  summary.readings.push({label:'Ne1 measured principal and adjacent-order areas',...ne1});
  yield* gate(Math.round(ne1.minus.centroid)-9,Math.round(ne1.plus.centroid)+9);
  yield* photo('光栅响应','Ne 主线与两侧光学旁线；图中仍是原始 LN ADC 波形，旁线不是另一种样品元素的读数。');
  yield front();yield* gate(880,990);
  yield* photo('标准线二','Ne 659.8953 nm 主线及旁线。两个主线的恢复质心标定 Littrow 波长几何。');
  const second=reading('second Ne raw group'),[l2,r2]=bounds(second.centroid);
  const s2=yield* sweep('Ne2 native codes',l2,r2);
  const ne2=analyzeNeOrders(s2,bNe,k);
  const geometryCal=calibrateLittrow(ne1.zero.centroid,ne2.zero.centroid);
  const transferCal={...geometryCal,orders:[ne1,ne2]};
  summary.readings.push({label:'measured Ne grating/wavelength calibration',...transferCal});
  const pixel=nm=>calibratedPixel(nm,geometryCal);
  const left=Math.round(pixel(PLATE.D-.10)),right=Math.round(pixel(PLATE.H+.10));
  const split=Math.floor((pixel(PLATE.D)+pixel(PLATE.H))/2);
  // Independent high-count continuum flats use the existing Ne source.
  // The standard lines may clip elsewhere; every used gate/sample is checked.
  yield front();yield* select('dark');
  yield* set('slit',120,'slitUm',G.slit);yield* set('exposure',5,'exposureS',G.exposure);
  yield* expose();yield* gate(200,280);
  yield* photo('长曝光暗谱','5 s 遮光原始代码，用于相同曝光的连续谱平场扣除。');
  const dark5=linearize(reading('5 s dark raw-code mean').mean);
  yield front();yield* select('Ne');
  const flats=[];
  for(let j=0;j<2;j++) {
   yield* expose();const bFlat=yield* background(true);
   const blocks=yield* continuumBlocks('Ne continuum flat '+(j+1),left,right);
   flats.push(flatFromBlocks(blocks,left,right,dark5,bFlat,k));
   yield* gate(left,right);
   yield* photo('连续谱平场 '+(j+1),'120 µm、5 s Ne 连续谱覆盖同位素像元。此门 GATE CLEAR；远处 Ne 线可饱和。已记录五像元门均值和边界作平滑相对响应标定。');
  }
  const flat=averageFlats(flats);
  summary.readings.push({label:'relative response interpolated from observed continuum blocks',pixels:flat});
  yield front();yield* select('H+D');
  yield* set('slit',20,'slitUm',G.slit);yield* set('exposure',1,'exposureS',G.exposure);
  yield* expose();const bHD=yield* background();
  yield* photo('背景','H+D 新帧的线外原始代码均值。两同位素将使用同一帧和已独立测得的相对响应。');
  yield* gate(left-10,right+28);
  yield* photo('双线分辨','20 µm、1.0 s 混合管主线与光学旁线；原始 LN ADC 波形未自动线性化、平场或解混。');
  const samples=yield* sweep('H+D endpoint code',left,right);
  const width=p=>pixelBandwidthRatio(p,geometryCal);
  const D=correctedOpticalGate(samples,flat,left,split,dark1,bHD,k,width);
  const H=correctedOpticalGate(samples,flat,split+1,right,dark1,bHD,k,width);
  summary.readings.push({label:'same-frame main-window areas before grating de-mixing',short:D.area,long:H.area,k});
  yield* gate(left,split);
  const dRaw=reading('D raw log-code gate');
  yield* photo('氘积分','氘门 '+left+'–'+split+' px，原始 LN NET '+dRaw.net+
   ' ct；此主线区也含氢的光学旁线。恢复光学面积后用 Ne 实测系数分离。');
  yield* gate(split+1,right);
  const hRaw=reading('H raw log-code gate');
  yield* photo('氢积分','氢门 '+(split+1)+'–'+right+' px，原始 LN NET '+hRaw.net+
   ' ct；此区也含氘的光学旁线。两主门仍来自同一 FRAME，最终作传递矩阵校正。');
  if(D.area<=0||H.area<=0||dRaw.serial!==hRaw.serial)throw Error('Invalid same-frame areas');
  const ratio=Math.round(opticalRatio(D.area,H.area,transferCal)*10000)/10000;
  note('结果','由实测 Ne 主/旁线传递系数解混同帧两主门面积，I_D/I_H ≈ '+ratio.toFixed(4)+'（单位 1）。',true,5.5);
  yield {action:'answer',ratio};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
