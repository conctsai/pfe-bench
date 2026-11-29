import {referenceTools} from '../shared/bench-metrology.js';
import {G, sourceView, slitView, screenView, fringeView, consoleView} from './geometry.js';

export function createPolicy(state, renderer, view, read) {
 const {camera,summary,note,turnTo,front}=referenceTools(state,renderer,view);
 // Only native panel readings. Never inspect specimen, optical image arrays,
 // unrounded poses or a predicted fringe period. State is used for views only.
 const display=()=>{const r=read();return {power:r.power,wavelengthNm:r.wavelengthNm,
  distanceMM:r.distanceMM,slitOffsetMM:r.slitOffsetMM,screenYawDeg:r.screenYawDeg,foilYawDeg:r.foilYawDeg,
  probeMM:r.probeMM,counts:r.counts};};
 const set=(id,value,field,pitch)=>turnTo(id,value,()=>display()[field],pitch);
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  if(view().zoom<pose.zoom-.001)yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','杨氏双缝：保留初始屏偏角，以实测条纹位置及几何标定测量缝距',false);
  yield* photo('source','读取激光器的波长铭牌；勿直视出光口',sourceView(state));
  const wavelengthNm=display().wavelengthNm;
  yield front();
  if(!display().power)yield camera.hit('power','press');
  yield* photo('slit','读取 SLIT X 与固定 MASK AZIMUTH；光轴原点和试片法线基准分别标示',slitView(state));
  const {slitOffsetMM,foilYawDeg}=display();
  yield front();
  // Public, specimen-independent rail setting. This is still a single-L span.
  yield* set('distance',state.variant==='bench'?800:550,'distanceMM',G.distance.pitch);
  yield* photo('screen','倾斜屏的接触探头：X 是屏面切向坐标，L 和 YAW 位于仪表底行',screenView(state));
  const {distanceMM,screenYawDeg}=display();
  const calibrated={wavelengthNm,distanceMM,slitOffsetMM,screenYawDeg,foilYawDeg};
  summary.readings.push({kind:'geometry',...calibrated});
  yield front();
  yield* photo('calibration','控制盒铭牌与光路标定：已知波长、轴向 L、屏法线零位',consoleView(state));
  yield front();
  yield* photo('fringes','原尺寸条纹、接触取样头与毫米尺；屏偏转未被相机缩放改变',fringeView(state));
  yield front();
  yield* photo('scan','在 -6 至 +6 mm 内逐步转动 X SCAN，记录原生编码器和整数光强',screenView(state));
  yield* set('probe',-6,'probeMM',G.probe.pitch);
  const samples=[];
  for(let i=0;i<=150;i++) {
   const r=display();samples.push({x:r.probeMM,I:r.counts});
   if(i<150)yield camera.hit('probe','turn',.08/G.probe.pitch);
  }
  const peaks=[];
  for(let i=1;i<samples.length-1;i++) {
   const a=samples[i-1],b=samples[i],c=samples[i+1];
   if(b.I>80 && b.I>a.I && b.I>=c.I) {
    const dx=.5*(a.I-c.I)/(a.I-2*b.I+c.I)*(c.x-a.x)/2;
    peaks.push(b.x+dx);
   }
  }
  if(peaks.length<4)throw Error('Insufficient resolved fringes in native photometer readings');
  const first=Math.round(peaks[0]*100)/100,last=Math.round(peaks.at(-1)*100)/100;
  yield* set('probe',first,'probeMM',G.probe.pitch);
  const left=display();
  yield* photo('left','左端亮纹：X = '+left.probeMM.toFixed(2)+' mm，I = '+left.counts,screenView(state));
  yield* set('probe',last,'probeMM',G.probe.pitch);
  const right=display(), intervals=peaks.length-1;
  yield* photo('right','右端亮纹：X = '+right.probeMM.toFixed(2)+' mm，I = '+right.counts+'；共 '+intervals+' 个亮纹间隔',screenView(state));
  // Arithmetic only from visible calibration and encoder readings. The
  // tangent component of (outgoing - incoming) wavevector is evaluated in
  // the MATERIAL foil plane, not assumed to be along bench X. Its constant
  // incident term cancels in the measured interval difference.
  const psi=screenYawDeg*Math.PI/180,chi=foilYawDeg*Math.PI/180;
  const tau=u=>{
   const x=u*Math.cos(psi)-slitOffsetMM,q=distanceMM+u*Math.sin(psi);
   return (x*Math.cos(chi)+q*Math.sin(chi))/Math.hypot(x,q)-Math.sin(chi);
  };
  const angularSpan=tau(right.probeMM)-tau(left.probeMM);
  const spacing=intervals*wavelengthNm*1e-6/angularSpan;
  summary.readings.push({kind:'scan',samples},{kind:'endpoints',left,right,intervals,angularSpan});
  note('result','屏面原始读数已记录；保持该屏距，依据已标定几何提交测量结果',true,6);
  yield {action:'answer',spacing};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
