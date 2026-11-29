import {referenceTools} from '../shared/bench-metrology.js';
import {G,form,gaugeSeat,meterView,ringView,plateView,gaugeView,gaugePlateView,carrierView} from './geometry.js';
import {thinWirePair} from './optical-reading.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const r=readDisplay();
  if(r.overload||!Number.isFinite(r.forceMN))throw Error('测力计超量程');
  return {forceMN:r.forceMN,stageMm:r.stageMm,gaugeMm:r.gaugeMm,carrierState:r.carrierState,gaugeHigh:r.gaugeHigh};
 };
 const setStage=d=>turnTo('stage',d,()=>read().stageMm,G.stagePitch);
 const round=x=>Math.round(x*1000)/1000;
 function* setGauge(x) {
  x=round(x);
  const fine=Math.abs(x-read().gaugeMm)<.9;
  yield* turnTo(fine?'gaugeFine':'gaugeCoarse',x,()=>read().gaugeMm,fine?G.gauge.finePitch:G.gauge.coarsePitch);
 }
 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 const move=(right,down,lift)=>({action:'move',right,down,lift,frame:'world'});
 function* carry(to) {
  const from=to==='gauge'?'force':'gauge';
  yield front();
  yield* photo(to==='gauge'?'取下干环':'取回载架','C1 载架以顶部握片搬运；细环不受夹持压力。',carrierView(state,from));
  yield camera.hit('carrier','pick');yield move(0,0,4);yield move(0,-24,0);
  yield front();
  // This handling pitch is engraved on the gauge certificate. It is NOT a ring dimension.
  let remaining=(to==='gauge'?-1:1)*(form(state).ring[0]-gaugeSeat(state)[0]);
  while(Math.abs(remaining)>1e-6) {
   const step=Math.max(-250,Math.min(250,remaining));yield move(step,0,0);remaining-=step;
  }
  yield move(0,24,0);yield {action:'release'};
  if(read().carrierState!==(to==='gauge'?'OPTICAL SEAT':'FORCE SEAT'))throw Error('载架尚未落座');
  yield front();
  yield* photo(to==='gauge'?'干环在座':'原环复装',to==='gauge'?
   '同一细环位于干式光学座；下方物镜与丝保持间隙。':'C1 已回到测力叉座；环、悬丝和原液槽再次对准。',carrierView(state,to));
 }
 function* findWire(start) {
  if(read().gaugeHigh)yield camera.hit('objective','press');
  for(let q=start;q<=G.gauge.max;q+=6) {
   yield* setGauge(q);
   const image=renderer.opticalPixels(),edges=thinWirePair(image,G.gauge.lowField);
   if(!edges)continue;
   const centre=read().gaugeMm+((edges[0]+edges[1])/2-image.width/2)*G.gauge.lowField/image.width;
   yield* setGauge(centre);yield camera.hit('objective','press');
   if(!thinWirePair(renderer.opticalPixels(),G.gauge.highField))throw Error('高倍率视场未覆盖环丝');
   return;
  }
  throw Error('未从光学视场找到细环轮廓');
 }
 function* edge(index,name,caption) {
  // Pixel locations are from the actual LCD optical image, not analytic hidden edges.
  const image=renderer.opticalPixels(),pair=thinWirePair(image,G.gauge.highField);
  if(!pair)throw Error('缺少可读的丝边缘');
  yield* setGauge(read().gaugeMm+(pair[index]-image.width/2)*G.gauge.highField/image.width);
  const x=read().gaugeMm;
  summary.readings.push({kind:name,Xmm:x});
  yield* photo(name,`${caption}；编码器 X = ${x.toFixed(3)} mm。`,gaugeView(state));
  return x;
 }
 function* actions() {
  note('总览','圆环拉脱仪与非接触光学量具；C1 是本次唯一的圆环载架。',false);
  yield* photo('刚度铭牌','测力刚度、密度、润湿条件和位移基准均为公开标定常数。',plateView(state));
  yield front();yield* setStage(9);yield wait(1.6);
  // A public overhead look clears the foreground enclosure before focusing the base plate.
  yield {action:'look',horizontal:-10,vertical:46};
  yield* photo('光学标定','量具标明行程、编码器分辨率、两档视场和载架座间距。',gaugePlateView(state));
  yield* carry('gauge');
  yield front();yield* photo('量具视场','手动测量显微镜：左侧为原生投影与分划，右侧仅显示编码器位置。',gaugeView(state));
  yield* findWire(0);
  const lo=yield* edge(0,'左外缘','分划对应左侧环丝的外边缘');
  const li=yield* edge(1,'左内缘','分划对应左侧环丝的内边缘');
  yield* findWire(li+6);
  const ri=yield* edge(0,'右内缘','分划对应右侧环丝的内边缘');
  const ro=yield* edge(1,'右外缘','分划对应右侧环丝的外边缘');
  const Dout=ro-lo,Din=ri-li,Rmm=(Dout+Din)/4,amm=(Dout-Din)/4;
  summary.readings.push({kind:'干环几何',DoutMm:Dout,DinMm:Din,meanRadiusMm:Rmm,wireDiameterMm:2*amm});
  yield* carry('force');yield wait(1.6);
  yield front();yield camera.hit('tare','press');yield camera.hit('clear','press');
  yield* photo('去皮','原环在空气中重新落座，干环去皮后力显示为 0.00 mN。');
  yield front();yield* setStage(-1.2);yield wait(1.4);yield camera.hit('clear','press');
  summary.readings.push({kind:'浸没',...read()});
  yield* photo('浸润','液槽已升高；原环完整浸润。',ringView(state));yield front();
  let peakShot=false,risingShot=false,released=false,peakMN=-Infinity,peakStageMm=null;
  for(let i=0;i<57;i++) {
   const d=Number((-.6+i*.15).toFixed(2));yield* setStage(d);yield wait(1.4);
   const r=read();if(r.forceMN>peakMN){peakMN=r.forceMN;peakStageMm=r.stageMm;}
   summary.readings.push({kind:'扫描',stageMm:r.stageMm,forceMN:r.forceMN});
   if(!risingShot&&r.forceMN>8) {
    risingShot=true;yield* photo('上升支路','逐点下降后等待，逐点读取原始力和位置。');yield front();
   }
   if(!peakShot&&peakMN>8&&r.forceMN<peakMN-.12&&r.forceMN>peakMN*.5) {
    peakShot=true;yield* photo('峰区','已越过力峰，两侧弯月面仍连接液槽。',ringView(state));yield front();
   }
   if(peakMN>8&&Math.abs(r.forceMN)<.12&&d>peakStageMm+.15) {
    released=true;yield* photo('断膜','稳定液桥消失；原环与液面脱离。',ringView(state));yield front();break;
   }
  }
  if(!released)throw Error('未从实测力的回零确认断膜');
  const measured={...read(),peakMN,peakStageMm};summary.readings.push({kind:'采样最大值',...measured});
  yield* photo('读数',`采样最大值 ${measured.peakMN.toFixed(2)} mN，其液槽位置 ${measured.peakStageMm.toFixed(2)} mm；实时力已回零。`);
  // All numeric reduction inputs are measured native digits/pixels or engraved calibration.
  const R=Rmm/1000,a=amm/1000,k=form(state).stiffness;
  const h=(measured.peakStageMm-measured.peakMN/k)/1000;
  const gamma=Number((measured.peakMN/(4*Math.PI*R)-1000*G.density*G.gravity*(a*h-Math.PI*a*a/4)).toFixed(1));
  note('结果','依据干环几何、实测力峰和标定刚度作薄环压力修正，提交 gamma（mN/m）。',true,5.5);
  yield {action:'answer',gamma};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
