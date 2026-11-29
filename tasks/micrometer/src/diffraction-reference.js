import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G,detectorView,opticsView,specimenView} from './diffraction-geometry.js';

// Operate only on the same finite, quantised camera pixels and encoder values
// drawn on the monitor. No specimen dimensions or world-private field queries.
export function observedMinima(r){
 const p=r.profile,step=r.plotStepMm;
 const guard=4*r.wavelengthNm*1e-6*r.focalMm/(Math.PI*r.beamRadiusMm)+2*step;
 const smooth=p.map((v,i)=>(p[Math.max(0,i-1)].adu+v.adu+p[Math.min(p.length-1,i+1)].adu)/3);
 const positive=[],negative=[];
 for(let i=2;i<p.length-2;i++){
  if(Math.abs(p[i].x)<guard||smooth[i]>smooth[i-1]||smooth[i]>=smooth[i+1])continue;
  // A finite-ADC trough can have a flat bottom. Require a falling edge before
// the whole plateau, not a staircase on a rising shoulder, and read its centre.
  let first=i;while(first>1&&smooth[first-1]===smooth[i])first--;
  if(smooth[first-1]<=smooth[i])continue;
  const a=p[i-1].adu,b=p[i].adu,c=p[i+1].adu,den=a-2*b+c;
  const correction=den>0?Math.max(-.5,Math.min(.5,.5*(a-c)/den))*step:0;
  const x=first<i?(p[first].x+p[i].x)/2:p[i].x+correction;
  if(Math.abs(x)<guard)continue;
  (x>0?positive:negative).push(x);
 }
 positive.sort((a,b)=>a-b);negative.sort((a,b)=>b-a);
 return {positive,negative};
}

export function createDiffractionPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const target=(id,x)=>turnTo(id,x,()=>{
  const r=read();return id==='focus'?r.focusCommandMm:id==='wire'?r.wireCommandMm:r[id==='cursorA'?'A':'B'].x;
 },id==='focus'?G.focusPitch:id==='wire'?G.wirePitch:G.cursorPitch);
 function* photo(name,caption,pose=detectorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 note('overview','细丝非接触测径：扩束激光、细丝、傅里叶透镜与焦平面相机；暗纹不是几何阴影。',false);
 function* actions(){
  yield* photo('wire-mount','细丝竖直夹持，光轴穿过中段；机械刻度没有给出丝径。',specimenView());
  yield front();
  if(!read().power)yield camera.hit('laser','press');
  yield wait(.8);
  yield* photo('uncalibrated-plane','初始探测面不在后焦面，衍射图样随传播距离改变。先读波长、焦距和位置标尺。');
  yield front();
  yield* target('focus',read().focalMm);
  yield* target('wire',0);
  yield wait(.20);
  yield* photo('carriage-motion','电动探测器按真实时间移动；SET 是指令，L 才是实际透镜—探测面距离。',opticsView());
  yield wait(1.8);yield wait(.6);
  yield front();
  yield* photo('calibrated-plane','λ = 632.8 nm，后焦距 f = 500.00 mm，像素宽 2.50 µm。中心直通光可能饱和，不把它两侧的窄凹口编号。');
  let r=read(),minima=observedMinima(r),attempts=0;
  while(Math.min(minima.positive.length,minima.negative.length)<5){
   if(attempts++>5)throw Error('Too few resolved orders in the observed camera image');
   yield front();yield camera.hit('span','press');
   r=read();minima=observedMinima(r);
  }
  const pairs=[];
  for(const order of [2,3,4,5]){
   // Fit local pixel samples for placement, then read the moved real cursors.
   // The first broad-lobe minimum is order 1; exclude it from the final fit to
// reduce the finite-Gaussian illumination correction, without changing score.
   yield front();
   yield* target('cursorA',nearest(minima.negative[order-1],G.cursorResolution));
   yield* target('cursorB',nearest(minima.positive[order-1],G.cursorResolution));
   r=read();
   const pair={order,A:r.A.x,B:r.B.x,ADU_A:r.A.adu,ADU_B:r.B.adu,focalMm:r.focusMm,wavelengthNm:r.wavelengthNm};
   pairs.push(pair);summary.readings.push(pair);
   yield* photo('signed-order-'+order,'第 ±'+order+' 级暗纹：A = '+r.A.x.toFixed(4)+' mm，B = '+r.B.x.toFixed(4)+' mm。读两侧位置以消去中心偏置。');
   yield wait(.35);
  }
  const numerator=pairs.reduce((v,p)=>v+p.order*(p.B-p.A),0);
  const denominator=pairs.reduce((v,p)=>v+2*p.order*p.order,0);
  const slope=numerator/denominator;
  const D=Number((r.wavelengthNm*1e-6*r.focalMm/slope).toFixed(4));
  summary.readings.push({slopeMmPerOrder:slope,D});
  note('result','对多个带符号级次拟合 y = y₀ + s m；s = '+slope.toFixed(5)+' mm/级。傅里叶后焦面中 D = λf/s，得 D = '+D.toFixed(4)+' mm。',true,6);
  yield {action:'answer',D};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
