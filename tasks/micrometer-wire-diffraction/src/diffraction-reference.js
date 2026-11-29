import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G,detectorView,measuringView,calibrationView,opticsView,specimenView} from './diffraction-geometry.js';

export function vertexFromADU(x,step,values){
 const [a,b,c]=values,den=a-2*b+c;
 const delta=den>0?Math.max(-1,Math.min(1,.5*(a-c)/den))*step:0;
 return nearest(x+delta,G.cursorResolution);
}
function bracketVertex([left,middle,right]){
 const h0=middle.x-left.x,h1=right.x-middle.x;
 const v0=(middle.adu-left.adu)/h0,v1=(right.adu-middle.adu)/h1;
 const a=(v1-v0)/(h0+h1),b=v0+a*h0;
 return a>0?Math.max(left.x,Math.min(right.x,middle.x-b/(2*a))):middle.x;
}

// Only visibility-checked printed numbers enter this policy. No profile, image
// array, field query, specimen dimension or private target is available via read.
export function createDiffractionPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const target=(id,x)=>turnTo(id,x,()=>{
  const key=id==='focus'?'focusCommandMm':id==='wire'?'wireCommandMm':id==='cursorA'?'A':'B';
  const r=read([key]);return key==='A'||key==='B'?r[key].x:r[key];
 },id==='focus'?G.focusPitch:id==='wire'?G.wirePitch:G.cursorPitch);
 function* photo(name,caption,pose=detectorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* probe(x,kind='outer-search'){
  yield* target('cursorB',nearest(x,G.cursorResolution));const q=read(['B']);
  summary.readings.push({kind,B:q.B.x,ADU_B:q.B.adu,frameTime:q.frameTime});return q.B;
 }
 function* gain(value){while(read(['gain']).gain!==value)yield camera.hit('gain','press');}
 note('overview','细丝衍射装置：准直高斯光源、横移夹具、傅里叶透镜、轴向相机平台和原始信号显示器。',false);
 function* actions(){
  yield* photo('control-scales','激光铭牌和位移控制器：光束半径、实际位置、SET 指令及每圈行程。',calibrationView());
  const controls=read(['wireMm','beamRadiusMm','wavelengthNm']);yield front();
  const wireShot={...specimenView(),target:[G.wireX,G.axisY+controls.wireMm,G.axisZ]};
  yield* photo('wire-mount','竖直细丝固定在上下夹头内；横移平台与透镜之间留有光路间隙。',wireShot);
  yield front();yield* photo('initial-camera','初始相机屏幕：校准数据、ND 滤光片规格、原始游标数值和激光状态。');
  const cal=read(['power','focalMm','wavelengthNm','pixelMm','wireLensMm','darkADU']);yield front();
  yield* photo('position-commands','位置控制器分别显示 SET 指令与实际编码器位置。',calibrationView());
  if(!cal.power)yield camera.hit('laser','press'); // warm-up occurs during real carriage travel
  yield* target('focus',cal.focalMm);yield* target('wire',G.wireMin);yield wait(.2);yield front();
  yield* photo('carriage-motion','轴向相机平台、探测面和缆线；准直示意光线在碰到不透明细丝时终止。',opticsView());
  yield wait(2);yield wait(1);yield front();
  yield* photo('blank-plane','细丝处于横移端点；相机显示未遮挡光束、沿阵列 s 坐标和原始 ADU。',measuringView());
  for(let i=0;Math.abs(read(['focusMm']).focusMm-cal.focalMm)>.001||Math.abs(read(['wireMm']).wireMm-G.wireMin)>.001;i++){
   if(i===12)throw Error('Visible carriage encoder did not settle');yield wait(1);
  }
  while(read(['spanMm']).spanMm!==G.spans[0])yield camera.hit('span','press');
  yield* gain(1);
  const blank=[];
  for(const magnitude of [.2100,.2300]){
   yield* target('cursorA',-magnitude);yield* target('cursorB',magnitude);
   const r=read(['A','B']);
   if([r.A.adu,r.B.adu].some(v=>v<=cal.darkADU||v>=65535))throw Error('Blank probes require unsaturated native signals');
   blank.push({s:magnitude,minus:r.A.adu-cal.darkADU,plus:r.B.adu-cal.darkADU});
   summary.readings.push({kind:'blank-probe',A:r.A.x,B:r.B.x,ADU_A:r.A.adu,ADU_B:r.B.adu,frameTime:r.frameTime});
  }
  const pixel=cal.pixelMm,lambdaF=cal.wavelengthNm*1e-6*cal.focalMm,w=controls.beamRadiusMm;
  const w0=lambdaF/(Math.PI*w),delta=blank[1].s**2-blank[0].s**2;
  const observedK=Math.log(blank[0].minus*blank[0].plus/(blank[1].minus*blank[1].plus))/(2*delta);
  const K=observedK+pixel*pixel*observedK*observedK/6; // known pixel-area correction
  const cosine=Math.sqrt(K*w0*w0/2);
  if(!(cosine>0&&cosine<1))throw Error('Blank profile did not identify a physical array projection');
  const asymmetry=blank.reduce((n,p)=>n+Math.log(p.plus/p.minus),0);
  const sine=Math.sign(asymmetry)*Math.sqrt(1-cosine*cosine),Dmat=1-cal.wireLensMm/cal.focalMm;
  summary.readings.push({kind:'blank-calibration',cosine,sine,observedK});
  yield* photo('blank-calibration','未遮挡高斯光束的两侧翼部游标；原始 ADU 和阵列坐标可直接读出。');
  yield front();yield* photo('return-wire','横移编码器及 SET 指令；同一根细丝仍固定在原夹具内。',calibrationView());
  yield* target('wire',0);yield wait(2);yield wait(1);yield front();
  yield* photo('focal-plane-live','细丝重新进入光束；显示器横坐标是沿实际阵列的 s，而非另一坐标方向的投影。',measuringView());
  if(Math.abs(read(['wireMm']).wireMm)>.001)throw Error('Wire has not settled in the beam');
  while(read(['spanMm']).spanMm!==G.spans.at(-1))yield camera.hit('span','press');
  const optical=s=>s*cosine*cal.focalMm/(cal.focalMm+Dmat*s*sine);
  const native=t=>t*cal.focalMm/(cosine*cal.focalMm-Dmat*t*sine);
  const scanStep=8*pixel;
  const threshold=native(18*lambdaF/(Math.PI*w));
  const start=Math.floor(threshold/scanStep)*scanStep;
  function* bracketAfter(x){
   yield* gain(1);let p=yield* probe(x),left=null;
   for(let i=0;i<1000;i++){
    const next=nearest(p.x+scanStep,G.cursorResolution);
    if(next>=G.spans.at(-1)-2*pixel)throw Error('No resolved outer minimum within the camera');
    const q=yield* probe(next);
    if(q.adu<p.adu)left=p;
    else if(left!==null&&q.adu>p.adu)return [left,p,q];
    p=q;
   }
   throw Error('Native outer scan did not find a minimum');
  }
  function* refine(bracket){
   // Coarse location uses only the three ADUs already observed while scanning.
   yield* gain(16);let centre=nearest(bracketVertex(bracket),pixel),samples;
   for(let i=0;i<4;i++){
    samples=[];
    for(const k of [-1,0,1])samples.push((yield* probe(centre+k*pixel,'outer-fine')).adu);
    if(samples[1]<=samples[0]&&samples[1]<=samples[2])break;
    if(i===3)throw Error('Native pixel minimum was not bracketed');
    centre+=samples[0]<samples[2]?-pixel:pixel;
   }
   yield* target('cursorB',vertexFromADU(centre,pixel,samples));return read(['B']).B.x;
  }
  let first=yield* refine(yield* bracketAfter(start));
  if(first<threshold)first=yield* refine(yield* bracketAfter(first+6*pixel));
  const second=yield* refine(yield* bracketAfter(first+6*pixel));
  const period=second-first,periodOptical=optical(second)-optical(first);
  if(!(period>4*pixel&&periodOptical>0))throw Error('Adjacent native minima were not independently resolved');
  summary.readings.push({kind:'outer-adjacent',first,second,period,periodOptical});
  // Propagate the measured optical interval, not a uniform s interval on the
  // sloping face. The actual endpoint is still independently probed below.
  let intervals=Math.min(10,1+Math.floor(5.6/period),Math.floor((.88*G.spans.at(-1)-first)/period));
  let end=native(optical(first)+intervals*periodOptical);
  while(intervals>2&&(end>.90*G.spans.at(-1)||end-second>5.8)){
   intervals--;end=native(optical(first)+intervals*periodOptical);
  }
  if(intervals<2)throw Error('Too little usable detector range for a separated interval');
  const span=G.spans.find(s=>s>end+.3*period)??G.spans.at(-1);
  while(read(['spanMm']).spanMm!==span)yield camera.hit('span','press');
  note('outer-window','当前量程包含同侧的外部暗纹；显示的刻度、游标和 ADU 都是原始读数。',false);
  // The first endpoint already has an independent native-pixel refinement.
  yield* target('cursorA',first);
  const centre=nearest(end,pixel),step=3*pixel,samples=[];
  for(const offset of [-1,0,1]){
   yield* target('cursorB',nearest(centre+offset*step,G.cursorResolution));
   const q=read(['A','B']);samples.push(q.B.adu);
   summary.readings.push({kind:'native-cursor-probe',offsetSteps:offset,A:q.A.x,B:q.B.x,
    ADU_A:q.A.adu,ADU_B:q.B.adu,frameTime:q.frameTime});
  }
  yield* target('cursorB',vertexFromADU(centre,step,samples));const q=read(['A','B']);
  summary.readings.push({kind:'outer-interval',A:q.A.x,B:q.B.x,intervals,ADU_A:q.A.adu,ADU_B:q.B.adu,
   wavelengthNm:cal.wavelengthNm,focalMm:cal.focalMm,beamRadiusMm:w,wireLensMm:cal.wireLensMm,cosine,sine});
  yield* photo('outer-fringes','同侧外部暗纹的游标：A = '+q.A.x.toFixed(4)+' mm，B = '+q.B.x.toFixed(4)+' mm。两处原始 ADU 同时显示。');
  const coefficient=lambdaF**2/(2*Math.PI**2*w*w);
  const corrected=s=>{const y=optical(s);return y-coefficient/y;};
  const slope=(corrected(q.B.x)-corrected(q.A.x))/intervals;
  const D=Number((lambdaF/slope).toFixed(4));
  summary.readings.push({slopeMmPerFringe:slope,
   rawD:lambdaF*intervals/(optical(q.B.x)-optical(q.A.x)),
   unprojectedD:lambdaF*intervals/(q.B.x-q.A.x),D});
  note('result','最后的游标位置与相机标定仍留在显示器上；光学模型及计算见人类操作指南。',true,6);
  yield {action:'answer',D};
 }
 const sequence=actions();return {next(){return sequence.next().value??null;}};
}
