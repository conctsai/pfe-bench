// Author policy: geometry only for visible targeting; the reduction uses the
// signed, quantized voltage / angle display and the engraved wavelength chart.
import {referenceTools} from '../shared/bench-metrology.js';
import {G,LINES,lineAngle,meterView,chartView,opticsView} from './self-charging-geometry.js';
import {C,E_CHARGE} from './self-charging-physics.js';
import {fitLine} from './physics.js';

export function createSelfChargingPolicy(s,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(s,renderer,view);
 let clock=0;
 note('overview','汞灯光栅与自充电光电头：测不同频率下的开路平衡电压，同时求 h 和逸出功。',false);
 const read=()=>{const r=readDisplay();if(r.overload||!Number.isFinite(r.volts))throw Error('Electrometer overload');return {...r,t:clock};};
 function* delay(seconds){yield wait(seconds);clock+=seconds;return read();}
 function* photo(name,caption,pose=meterView()){
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* darkReset(){
  if(!read().shutter)yield camera.hit('source:shutter','press');
  if(!read().reset)yield camera.hit('head:reset','press');
  yield* delay(2);
 }
 function* illuminate(){
  if(read().reset)yield camera.hit('head:reset','press');
  if(read().shutter)yield camera.hit('source:shutter','press');
 }
 function* settle(samples){
  let previous=read(),stable=0;const start=clock;
  for(let i=0;i<50;i++){
   const p=yield* delay(2);samples.push({t:p.t,volts:p.volts,angle:p.angle});
   stable=Math.abs(p.volts-previous.volts)<=.00021?stable+1:0;
   previous=p;
   if(clock-start>=16&&stable>=3)return p;
  }
  throw Error('No observed voltage plateau within 100 s');
 }
 function* actions(){
  yield* photo('wavelengths','读取铭牌上的谱线波长、标定角度和光栅密度；核对电压表正输入接 A、负输入接 K。',chartView());
  yield* photo('optical-layout','光电头沿圆弧选取一级谱线，孔径、光束和转臂共用同一几何。',opticsView());
  yield* photo('zero','遮光并闭合 RESET，等电容通过复位电阻放电，记录电压表零点。');
  if(!read().power)yield camera.hit('source:power','press');
  yield* darkReset();
  const zero=read().volts;summary.zeroV=zero;
  note('zero-reading','遮光复位后的零点读数 '+zero.toFixed(4)+' V。',false);
  yield* turnTo('source:slit',4,()=>read().slitWidth,G.slitPitch);
  const points=[];
  for(let i=0;i<LINES.length;i++){
   const nm=LINES[i],slug=String(nm).replace('.','-');
   if(i)yield* darkReset();
   const target=Math.round(lineAngle(nm)*1000)/1000;
   yield* turnTo('arm:coarse',target,()=>read().angleSet,G.coarsePitch);
   for(let j=0;read().moving;j++){if(j>12)throw Error('Goniometer did not settle');yield* delay(1);}
   yield* illuminate();
   note('charging-'+slug,nm+' nm：释放复位并开光，电容自行积累电荷；没有外加偏压。');
   const early=yield* delay(.25),samples=[{t:early.t,volts:early.volts,angle:early.angle}];
   const plateau=yield* settle(samples),U=zero-plateau.volts;
   const record={kind:'equilibrium',wavelengthNm:nm,angle:plateau.angle,zeroV:zero,volts:plateau.volts,retardingV:U,samples};
   summary.readings.push(record);
   if(U>.04)points.push({x:C/(nm*1e-9)/1e14,y:U});
   yield* photo('equilibrium-'+slug,nm+' nm：平衡读数 '+plateau.volts.toFixed(4)+' V；按操作说明换算 U ≈ '+U.toFixed(4)+' V。');
   if(i===0){
    yield* darkReset();
    yield* turnTo('source:slit',.8,()=>read().slitWidth,G.slitPitch);
    yield* illuminate();
    note('dim-charge','同一谱线把狭缝缩至 0.80 mm，重新放电后充电；早期电压上升较慢。');
    const dimEarly=yield* delay(.25),dimSamples=[{t:dimEarly.t,volts:dimEarly.volts,angle:dimEarly.angle}];
    const dim=yield* settle(dimSamples);
    summary.readings.push({kind:'intensity-check',wavelengthNm:nm,slitWidth:.8,zeroV:zero,volts:dim.volts,retardingV:zero-dim.volts,samples:dimSamples});
    yield* photo('dim-equilibrium','减弱光强改变充电时间；低负载下终值近似不变，弱光仍有小的漏电影响。');
    yield camera.hit('source:shutter','press');yield* delay(2);
    note('retained-charge','关闭光路不等于复位：高输入阻抗使电容在暗处保留电压。');
    const retained=yield* delay(2);summary.retained={volts:retained.volts,t:retained.t};
    yield camera.hit('head:reset','press');
    note('discharge','闭合复位电阻后电压随物理时间衰减，而非直接清零。');
    yield* delay(.2);yield* delay(1.8);
    yield* turnTo('source:slit',4,()=>read().slitWidth,G.slitPitch);
   }
  }
  if(points.length<3)throw Error('Insufficient emitting spectral lines');
  const fit=fitLine(points),h=fit.slope*E_CHARGE/1e14,phi=-fit.intercept;
  summary.fit={frequencyUnitHz:1e14,slope:fit.slope,intercept:fit.intercept,h,phi,
   rmsV:Math.sqrt(points.reduce((v,p)=>v+(p.y-fit.slope*p.x-fit.intercept)**2,0)/points.length)};
  note('result','由 U 对频率的斜率与截距联合得到 h ≈ '+h.toExponential(4)+' J·s，φ ≈ '+phi.toFixed(4)+' eV。',true,6);
  yield {action:'answer',h:Number(h.toPrecision(8)),phi:Number(phi.toFixed(6))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
